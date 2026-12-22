-- 20261222020000_club_status_sanctions_venue_toggle.sql
-- Run this in Supabase Dashboard -> SQL Editor

-- 1) Add booking_enabled toggle column to public.venues
ALTER TABLE public.venues
  ADD COLUMN IF NOT EXISTS booking_enabled boolean NOT NULL DEFAULT true;

-- 2) Add permission_pdf_path column to public.bookings (auto-attached Docify letter)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS permission_pdf_path text;

-- 3) Create public.sanctions table for saving sanction drafts & history
CREATE TABLE IF NOT EXISTS public.sanctions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  organization_id uuid REFERENCES public.organizations(id) ON DELETE CASCADE,
  booking_id uuid REFERENCES public.bookings(id) ON DELETE SET NULL,
  booking_group_id uuid,
  club_name text NOT NULL DEFAULT '',
  event_name text NOT NULL DEFAULT '',
  event_date text NOT NULL DEFAULT '',
  venues text NOT NULL DEFAULT '',
  time_text text NOT NULL DEFAULT '',
  event_description text NOT NULL DEFAULT '',
  details_signed text NOT NULL DEFAULT 'NO' CHECK (details_signed IN ('YES', 'NO')),
  expenditure_items jsonb NOT NULL DEFAULT '[]'::jsonb,
  total_amount numeric(12, 2) NOT NULL DEFAULT 0,
  fund_source text NOT NULL DEFAULT '',
  advance_amount text NOT NULL DEFAULT '',
  recipient_name text NOT NULL DEFAULT '',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'saved')),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.sanctions TO authenticated;
GRANT ALL ON public.sanctions TO service_role;
ALTER TABLE public.sanctions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "sanctions readable by owner or admin" ON public.sanctions;
CREATE POLICY "sanctions readable by owner or admin" ON public.sanctions
  FOR SELECT TO authenticated
  USING (
    organization_id = public.current_org_id()
    OR public.has_role(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "sanctions insertable by owner or admin" ON public.sanctions;
CREATE POLICY "sanctions insertable by owner or admin" ON public.sanctions
  FOR INSERT TO authenticated
  WITH CHECK (
    organization_id = public.current_org_id()
    OR public.has_role(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "sanctions updatable by owner or admin" ON public.sanctions;
CREATE POLICY "sanctions updatable by owner or admin" ON public.sanctions
  FOR UPDATE TO authenticated
  USING (
    organization_id = public.current_org_id()
    OR public.has_role(auth.uid(), 'admin')
  )
  WITH CHECK (
    organization_id = public.current_org_id()
    OR public.has_role(auth.uid(), 'admin')
  );

DROP POLICY IF EXISTS "sanctions deletable by owner or admin" ON public.sanctions;
CREATE POLICY "sanctions deletable by owner or admin" ON public.sanctions
  FOR DELETE TO authenticated
  USING (
    organization_id = public.current_org_id()
    OR public.has_role(auth.uid(), 'admin')
  );

DROP TRIGGER IF EXISTS sanctions_updated_at ON public.sanctions;
CREATE TRIGGER sanctions_updated_at
  BEFORE UPDATE ON public.sanctions
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4) Admin RPC to toggle booking on/off for a specific venue
CREATE OR REPLACE FUNCTION public.set_venue_booking_enabled(
  _venue_id uuid,
  _enabled boolean
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only administrators can enable or disable venue bookings';
  END IF;

  UPDATE public.venues
  SET booking_enabled = _enabled
  WHERE id = _venue_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Venue not found';
  END IF;

  RETURN jsonb_build_object('ok', true, 'venue_id', _venue_id, 'booking_enabled', _enabled);
END;
$$;

-- 5) RPC to attach a generated Docify permission PDF path to a booking (and its multi-day siblings)
CREATE OR REPLACE FUNCTION public.attach_permission_pdf(
  _booking_id uuid,
  _pdf_path text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bookings%ROWTYPE;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF NOT (b.organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not allowed to attach permission PDF to this booking';
  END IF;

  IF b.booking_group_id IS NOT NULL THEN
    UPDATE public.bookings
    SET permission_pdf_path = _pdf_path
    WHERE booking_group_id = b.booking_group_id;
  ELSE
    UPDATE public.bookings
    SET permission_pdf_path = _pdf_path
    WHERE id = _booking_id;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 6) Update create_booking: enforce past-date block & venue booking_enabled toggle (non-admins)
CREATE OR REPLACE FUNCTION public.create_booking(
  _organization_id uuid,
  _purpose text,
  _date date,
  _start time,
  _end time,
  _venue_ids uuid[],
  _booking_group_id uuid DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  conflicts jsonb;
  new_id uuid;
  blocking record;
  org_rec public.organizations%ROWTYPE;
  disabled_codes text;
  is_adm boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  is_adm := public.has_role(auth.uid(), 'admin');
  IF NOT (_organization_id = public.current_org_id() OR is_adm) THEN
    RAISE EXCEPTION 'You can only create bookings for your own organization';
  END IF;
  IF _end <= _start THEN RAISE EXCEPTION 'End time must be after start time'; END IF;
  IF _venue_ids IS NULL OR array_length(_venue_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one venue';
  END IF;
  IF NOT public.org_can_book(_organization_id, _venue_ids) THEN
    RAISE EXCEPTION 'This organization is not allowed to book one of the selected rooms';
  END IF;

  IF NOT is_adm THEN
    -- Block past-date bookings for clubs
    IF _date < CURRENT_DATE THEN
      RAISE EXCEPTION 'Cannot book a venue for a past date. For any changes contact Admin - Ansh (7259490848).';
    END IF;

    -- Block disabled venues for clubs
    SELECT string_agg(v.code, ', ' ORDER BY v.code) INTO disabled_codes
    FROM public.venues v
    WHERE v.id = ANY(_venue_ids)
      AND NOT coalesce(v.booking_enabled, true);

    IF disabled_codes IS NOT NULL THEN
      RAISE EXCEPTION 'Booking is currently disabled by Admin for: %. For any changes contact Admin - Ansh (7259490848).', disabled_codes;
    END IF;

    -- Check blacklist
    SELECT * INTO org_rec FROM public.organizations WHERE id = _organization_id;
    IF org_rec.is_blacklisted THEN
      RETURN jsonb_build_object(
        'ok', false,
        'blocked', true,
        'blocking_status', 'blacklisted',
        'blocking_reason', 'Your organization is currently blacklisted from booking venues.'
          || CASE WHEN org_rec.blacklist_reason IS NOT NULL AND btrim(org_rec.blacklist_reason) <> ''
               THEN ' Reason: ' || org_rec.blacklist_reason || '.'
               ELSE ''
             END
          || ' For any changes contact Admin - Ansh (7259490848).'
      );
    END IF;

    -- Enforce sequential report gate
    SELECT * INTO blocking
    FROM public.get_blocking_booking(_organization_id, _booking_group_id);

    IF blocking.booking_id IS NOT NULL THEN
      RETURN jsonb_build_object(
        'ok', false,
        'blocked', true,
        'blocking_booking_id', blocking.booking_id,
        'blocking_event', blocking.event_name,
        'blocking_status', coalesce(blocking.report_status, 'missing'),
        'blocking_reason', CASE
          WHEN blocking.report_status = 'pending' THEN
            'Your previous report/cancellation for "' || blocking.event_name || '" is awaiting admin approval. For any changes contact Admin - Ansh (7259490848).'
          WHEN blocking.report_status = 'rejected' THEN
            'Your report for "' || blocking.event_name || '" was rejected by the admin. Please edit and resubmit it to unlock bookings. For any changes contact Admin - Ansh (7259490848).'
          ELSE
            'You must submit the post-event report (or mark "event cancelled") for "' || blocking.event_name || '" and get admin approval before booking another venue. For any changes contact Admin - Ansh (7259490848).'
        END
      );
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) INTO conflicts
  FROM public.find_conflicts(_venue_ids, _date, _start, _end, NULL) c;
  IF jsonb_array_length(conflicts) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'conflicts', conflicts);
  END IF;

  INSERT INTO public.bookings (organization_id, purpose, date, start_time, end_time, booking_group_id, requires_report)
  VALUES (_organization_id, _purpose, _date, _start, _end, _booking_group_id, true)
  RETURNING id INTO new_id;

  INSERT INTO public.booking_venues (booking_id, venue_id)
  SELECT new_id, unnest(_venue_ids);

  RETURN jsonb_build_object('ok', true, 'booking_id', new_id);
END;
$$;

-- 7) Update update_booking: enforce past-date & disabled venues for non-admins
CREATE OR REPLACE FUNCTION public.update_booking(
  _booking_id uuid,
  _purpose text,
  _date date,
  _start time,
  _end time,
  _venue_ids uuid[]
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  conflicts jsonb;
  owner_org uuid;
  disabled_codes text;
  is_adm boolean;
BEGIN
  SELECT organization_id INTO owner_org FROM public.bookings WHERE id = _booking_id;
  IF owner_org IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  is_adm := public.has_role(auth.uid(), 'admin');
  IF NOT (owner_org = public.current_org_id() OR is_adm) THEN
    RAISE EXCEPTION 'Not allowed to edit this booking';
  END IF;
  IF _end <= _start THEN RAISE EXCEPTION 'End time must be after start time'; END IF;
  IF NOT public.org_can_book(owner_org, _venue_ids) THEN
    RAISE EXCEPTION 'This organization is not allowed to book one of the selected rooms';
  END IF;

  IF NOT is_adm THEN
    IF _date < CURRENT_DATE THEN
      RAISE EXCEPTION 'Cannot move a booking to a past date. For any changes contact Admin - Ansh (7259490848).';
    END IF;

    SELECT string_agg(v.code, ', ' ORDER BY v.code) INTO disabled_codes
    FROM public.venues v
    WHERE v.id = ANY(_venue_ids)
      AND NOT coalesce(v.booking_enabled, true);

    IF disabled_codes IS NOT NULL THEN
      RAISE EXCEPTION 'Booking is currently disabled by Admin for: %. For any changes contact Admin - Ansh (7259490848).', disabled_codes;
    END IF;
  END IF;

  SELECT coalesce(jsonb_agg(to_jsonb(c)), '[]'::jsonb) INTO conflicts
  FROM public.find_conflicts(_venue_ids, _date, _start, _end, _booking_id) c;
  IF jsonb_array_length(conflicts) > 0 THEN
    RETURN jsonb_build_object('ok', false, 'conflicts', conflicts);
  END IF;

  UPDATE public.bookings SET purpose = _purpose, date = _date, start_time = _start, end_time = _end
  WHERE id = _booking_id;
  DELETE FROM public.booking_venues WHERE booking_id = _booking_id;
  INSERT INTO public.booking_venues (booking_id, venue_id) SELECT _booking_id, unnest(_venue_ids);
  RETURN jsonb_build_object('ok', true, 'booking_id', _booking_id);
END;
$$;

-- 8) Grants
REVOKE ALL ON FUNCTION public.set_venue_booking_enabled(uuid, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.attach_permission_pdf(uuid, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.set_venue_booking_enabled(uuid, boolean) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.attach_permission_pdf(uuid, text) TO authenticated, service_role;

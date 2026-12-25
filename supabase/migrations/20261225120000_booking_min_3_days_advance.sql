-- Minimum 3-day advance notice for room/venue bookings.
-- Example: if today is the 1st, the earliest bookable date is the 4th.
--
-- Run this in Supabase Dashboard -> SQL Editor (or `supabase db push`).
-- It updates create_booking and update_booking based on the versions in
-- 20261222020000_club_status_sanctions_venue_toggle.sql.

-- 1) create_booking: reject any new booking whose date is less than 3 days away.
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
  min_date date;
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

  -- New rule: minimum 3 days' advance notice (applies to all users).
  min_date := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date + 3;
  IF _date < min_date THEN
    RAISE EXCEPTION 'Rooms must be booked at least 3 days in advance. Earliest bookable date is %. For any changes contact Admin - Ansh (7259490848).', to_char(min_date, 'DD Mon YYYY');
  END IF;

  IF NOT is_adm THEN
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

-- 2) update_booking: changing a booking's date must also respect the 3-day rule.
--    Keeping the existing date is allowed so that existing bookings can still be
--    edited (e.g. purpose/time/venue) even when the event is within 3 days.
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
  old_date date;
  disabled_codes text;
  is_adm boolean;
  min_date date;
BEGIN
  SELECT organization_id, date INTO owner_org, old_date
  FROM public.bookings
  WHERE id = _booking_id;
  IF owner_org IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  is_adm := public.has_role(auth.uid(), 'admin');
  IF NOT (owner_org = public.current_org_id() OR is_adm) THEN
    RAISE EXCEPTION 'Not allowed to edit this booking';
  END IF;
  IF _end <= _start THEN RAISE EXCEPTION 'End time must be after start time'; END IF;
  IF NOT public.org_can_book(owner_org, _venue_ids) THEN
    RAISE EXCEPTION 'This organization is not allowed to book one of the selected rooms';
  END IF;

  -- New rule: a date change must be at least 3 days away.
  min_date := (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date + 3;
  IF _date IS DISTINCT FROM old_date AND _date < min_date THEN
    RAISE EXCEPTION 'Rooms must be booked at least 3 days in advance. Earliest bookable date is %. For any changes contact Admin - Ansh (7259490848).', to_char(min_date, 'DD Mon YYYY');
  END IF;

  IF NOT is_adm THEN
    IF _date < (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date THEN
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

-- 3) Grants
REVOKE ALL ON FUNCTION public.create_booking(uuid, text, date, time, time, uuid[], uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_booking(uuid, text, date, time, time, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, text, date, time, time, uuid[], uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_booking(uuid, text, date, time, time, uuid[]) TO authenticated, service_role;

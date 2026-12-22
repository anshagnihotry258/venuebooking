-- 20261222010000_checkmarks_blacklist_and_permissions.sql
-- Run this in Supabase Dashboard -> SQL Editor

-- 1) Add blacklist columns to public.organizations
ALTER TABLE public.organizations
  ADD COLUMN IF NOT EXISTS is_blacklisted boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS blacklist_reason text,
  ADD COLUMN IF NOT EXISTS blacklisted_at timestamptz;

-- 2) Admin RPC to blacklist / unblacklist a club
CREATE OR REPLACE FUNCTION public.set_org_blacklist(
  _organization_id uuid,
  _blacklisted boolean,
  _reason text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  clean_reason text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only administrators can blacklist or unblacklist organizations';
  END IF;

  clean_reason := CASE
    WHEN _blacklisted THEN nullif(btrim(coalesce(_reason, '')), '')
    ELSE NULL
  END;

  UPDATE public.organizations
  SET
    is_blacklisted = _blacklisted,
    blacklist_reason = clean_reason,
    blacklisted_at = CASE WHEN _blacklisted THEN now() ELSE NULL END
  WHERE id = _organization_id;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Organization not found';
  END IF;

  RETURN jsonb_build_object(
    'ok', true,
    'organization_id', _organization_id,
    'is_blacklisted', _blacklisted
  );
END;
$$;

-- 3) Secure RPC for setting booking completion flags:
--    - Clubs (owners) can ONLY toggle event_done.
--    - Clubs CANNOT change permission_signed (admin-only!).
--    - Admins can toggle both event_done and permission_signed.
CREATE OR REPLACE FUNCTION public.set_booking_flags(
  _booking_id uuid,
  _event_done boolean DEFAULT NULL,
  _permission_signed boolean DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bookings%ROWTYPE;
  is_adm boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  is_adm := public.has_role(auth.uid(), 'admin');
  IF NOT (b.organization_id = public.current_org_id() OR is_adm) THEN
    RAISE EXCEPTION 'Not allowed to update this booking';
  END IF;

  IF NOT is_adm AND _permission_signed IS NOT NULL THEN
    RAISE EXCEPTION 'Only the Admin can update the Permission Signed status. For any changes contact Admin - Ansh (7259490848).';
  END IF;

  IF b.booking_group_id IS NOT NULL THEN
    UPDATE public.bookings
    SET
      event_done = coalesce(_event_done, event_done),
      permission_signed = CASE WHEN is_adm THEN coalesce(_permission_signed, permission_signed) ELSE permission_signed END
    WHERE booking_group_id = b.booking_group_id;
  ELSE
    UPDATE public.bookings
    SET
      event_done = coalesce(_event_done, event_done),
      permission_signed = CASE WHEN is_adm THEN coalesce(_permission_signed, permission_signed) ELSE permission_signed END
    WHERE id = _booking_id;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 4) Trigger preventing non-admins from directly modifying permission_signed via REST API
CREATE OR REPLACE FUNCTION public.guard_permission_signed()
RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.permission_signed IS DISTINCT FROM OLD.permission_signed THEN
    IF auth.uid() IS NOT NULL AND NOT public.has_role(auth.uid(), 'admin') THEN
      RAISE EXCEPTION 'Only the Admin can change Permission Signed status. For any changes contact Admin - Ansh (7259490848).';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS bookings_guard_permission_signed ON public.bookings;
CREATE TRIGGER bookings_guard_permission_signed
  BEFORE UPDATE ON public.bookings
  FOR EACH ROW EXECUTE FUNCTION public.guard_permission_signed();

-- 5) Update create_booking to enforce blacklist check BEFORE allowing new bookings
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

  -- Check blacklist for non-admin organization accounts
  IF NOT is_adm THEN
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

    -- Enforce sequential booking gate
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

-- 6) Update submit_event_report: REQUIRE BOTH event_done AND permission_signed checkmarks
--    (checked across the entire booking_group_id if multi-day)
CREATE OR REPLACE FUNCTION public.submit_event_report(
  _booking_id uuid,
  _description text,
  _pocs text,
  _pdf_path text,
  _image_paths text[],
  _sanction_photo_path text DEFAULT NULL,
  _video_link text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bookings%ROWTYPE;
  org public.organizations%ROWTYPE;
  word_count integer;
  report_id uuid;
  clean_video text;
  all_event_done boolean;
  all_perm_signed boolean;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF NOT (b.organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not allowed to submit a report for this booking';
  END IF;

  IF b.booking_group_id IS NOT NULL THEN
    SELECT bool_and(event_done), bool_and(permission_signed)
    INTO all_event_done, all_perm_signed
    FROM public.bookings
    WHERE booking_group_id = b.booking_group_id;
  ELSE
    all_event_done := b.event_done;
    all_perm_signed := b.permission_signed;
  END IF;

  IF NOT coalesce(all_event_done, false) THEN
    RAISE EXCEPTION 'Please check "Event done" before submitting the report.';
  END IF;

  IF NOT coalesce(all_perm_signed, false) THEN
    RAISE EXCEPTION 'The Admin must check "Permission signed" before you can submit the report. For any changes contact Admin - Ansh (7259490848).';
  END IF;

  SELECT * INTO org FROM public.organizations WHERE id = b.organization_id;

  word_count := public.count_words(_description);
  IF word_count < 100 THEN
    RAISE EXCEPTION 'Description must be at least 100 words (currently % words)', word_count;
  END IF;

  IF _pocs IS NULL OR btrim(_pocs) = '' THEN
    RAISE EXCEPTION 'Points of Contact (POCs) are required';
  END IF;

  IF _pdf_path IS NULL OR btrim(_pdf_path) = '' THEN
    RAISE EXCEPTION 'Uploading the event report PDF is mandatory';
  END IF;

  IF _image_paths IS NULL OR array_length(_image_paths, 1) IS NULL OR array_length(_image_paths, 1) < 1 THEN
    RAISE EXCEPTION 'At least one event image is mandatory';
  END IF;

  clean_video := nullif(btrim(coalesce(_video_link, '')), '');

  IF b.booking_group_id IS NOT NULL THEN
    DELETE FROM public.event_reports
    WHERE booking_group_id = b.booking_group_id AND booking_id <> _booking_id;
  END IF;

  INSERT INTO public.event_reports (
    booking_id,
    booking_group_id,
    organization_id,
    club_name,
    event_name,
    submission_type,
    description,
    pocs,
    pdf_path,
    image_paths,
    sanction_photo_path,
    video_link,
    cancellation_phrase,
    status,
    admin_notes,
    reviewed_by,
    reviewed_at
  )
  VALUES (
    b.id,
    b.booking_group_id,
    b.organization_id,
    org.name,
    b.purpose,
    'report',
    btrim(_description),
    btrim(_pocs),
    btrim(_pdf_path),
    _image_paths,
    nullif(btrim(coalesce(_sanction_photo_path, '')), ''),
    clean_video,
    NULL,
    'pending',
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    booking_group_id = EXCLUDED.booking_group_id,
    club_name = EXCLUDED.club_name,
    event_name = EXCLUDED.event_name,
    submission_type = 'report',
    description = EXCLUDED.description,
    pocs = EXCLUDED.pocs,
    pdf_path = EXCLUDED.pdf_path,
    image_paths = EXCLUDED.image_paths,
    sanction_photo_path = EXCLUDED.sanction_photo_path,
    video_link = EXCLUDED.video_link,
    cancellation_phrase = NULL,
    status = 'pending',
    admin_notes = NULL,
    reviewed_by = NULL,
    reviewed_at = NULL,
    updated_at = now()
  RETURNING id INTO report_id;

  RETURN jsonb_build_object('ok', true, 'report_id', report_id);
END;
$$;

-- 7) Grants
REVOKE ALL ON FUNCTION public.set_org_blacklist(uuid, boolean, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.set_booking_flags(uuid, boolean, boolean) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.guard_permission_signed() FROM PUBLIC, anon, authenticated;

GRANT EXECUTE ON FUNCTION public.set_org_blacklist(uuid, boolean, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.set_booking_flags(uuid, boolean, boolean) TO authenticated, service_role;

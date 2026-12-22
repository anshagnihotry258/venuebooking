-- Event Reports, Cancellation Verification, Booking Gate & Storage Bucket
-- Run this in Supabase Dashboard -> SQL Editor

-- 1) Ensure booking_group_id exists and purpose is free text (safe if already applied)
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS booking_group_id uuid;

-- Only alter purpose type if it's still an enum
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_schema = 'public'
      AND table_name = 'bookings'
      AND column_name = 'purpose'
      AND data_type = 'USER-DEFINED'
  ) THEN
    ALTER TABLE public.bookings ALTER COLUMN purpose TYPE text USING purpose::text;
  END IF;
END $$;

-- 2) Mark existing historical/seed bookings as NOT requiring a report ("from now on")
--    Every new booking created after this migration defaults to requires_report = true.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS requires_report boolean NOT NULL DEFAULT false;

ALTER TABLE public.bookings
  ALTER COLUMN requires_report SET DEFAULT true;

-- 3) Create event_reports table (covers both Event Reports and Event Cancellations)
CREATE TABLE IF NOT EXISTS public.event_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id uuid NOT NULL UNIQUE REFERENCES public.bookings(id) ON DELETE CASCADE,
  booking_group_id uuid,
  organization_id uuid NOT NULL REFERENCES public.organizations(id) ON DELETE CASCADE,
  club_name text NOT NULL,
  event_name text NOT NULL,
  submission_type text NOT NULL DEFAULT 'report' CHECK (submission_type IN ('report', 'cancellation')),
  description text NOT NULL DEFAULT '',
  pocs text NOT NULL DEFAULT '',
  pdf_path text,
  image_paths text[] NOT NULL DEFAULT '{}',
  sanction_photo_path text,
  video_link text,
  cancellation_phrase text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  admin_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.event_reports TO authenticated;
GRANT ALL ON public.event_reports TO service_role;
ALTER TABLE public.event_reports ENABLE ROW LEVEL SECURITY;

-- Policies for event_reports
DROP POLICY IF EXISTS "event reports readable by owner or admin" ON public.event_reports;
CREATE POLICY "event reports readable by owner or admin" ON public.event_reports
  FOR SELECT TO authenticated
  USING (organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "event reports insertable by owner or admin" ON public.event_reports;
CREATE POLICY "event reports insertable by owner or admin" ON public.event_reports
  FOR INSERT TO authenticated
  WITH CHECK (organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "event reports updatable by owner or admin" ON public.event_reports;
CREATE POLICY "event reports updatable by owner or admin" ON public.event_reports
  FOR UPDATE TO authenticated
  USING (organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin'))
  WITH CHECK (organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin'));

DROP POLICY IF EXISTS "event reports deletable by admin" ON public.event_reports;
CREATE POLICY "event reports deletable by admin" ON public.event_reports
  FOR DELETE TO authenticated
  USING (public.has_role(auth.uid(), 'admin'));

DROP TRIGGER IF EXISTS event_reports_updated_at ON public.event_reports;
CREATE TRIGGER event_reports_updated_at
  BEFORE UPDATE ON public.event_reports
  FOR EACH ROW EXECUTE FUNCTION public.set_updated_at();

-- 4) Word-count helper (counts whitespace-separated words, not characters)
CREATE OR REPLACE FUNCTION public.count_words(_text text)
RETURNS integer
LANGUAGE sql IMMUTABLE AS $$
  SELECT CASE
    WHEN _text IS NULL OR btrim(_text) = '' THEN 0
    ELSE coalesce(array_length(regexp_split_to_array(btrim(_text), '\s+'), 1), 0)
  END;
$$;

-- 5) Check if an organization has a booking blocking new bookings
--    A booking with requires_report = true blocks until an approved report or
--    approved cancellation exists for that booking (or its booking_group_id).
CREATE OR REPLACE FUNCTION public.get_blocking_booking(
  _organization_id uuid,
  _ignore_group_id uuid DEFAULT NULL
)
RETURNS TABLE (
  booking_id uuid,
  booking_group_id uuid,
  event_name text,
  booking_date date,
  report_id uuid,
  report_status text,
  submission_type text,
  admin_notes text
)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT
    b.id AS booking_id,
    b.booking_group_id,
    b.purpose AS event_name,
    b.date AS booking_date,
    er.id AS report_id,
    er.status AS report_status,
    er.submission_type,
    er.admin_notes
  FROM public.bookings b
  LEFT JOIN LATERAL (
    SELECT r.*
    FROM public.event_reports r
    WHERE r.booking_id = b.id
       OR (b.booking_group_id IS NOT NULL AND r.booking_group_id = b.booking_group_id)
    ORDER BY r.updated_at DESC
    LIMIT 1
  ) er ON true
  WHERE b.organization_id = _organization_id
    AND b.requires_report = true
    AND (_ignore_group_id IS NULL OR b.booking_group_id IS DISTINCT FROM _ignore_group_id)
    AND coalesce(er.status, 'missing') <> 'approved'
  ORDER BY b.date ASC, b.created_at ASC
  LIMIT 1;
$$;

-- 6) Update create_booking to enforce the strict report/approval gate for org users
DROP FUNCTION IF EXISTS public.create_booking(uuid, public.booking_purpose, date, time, time, uuid[]);
DROP FUNCTION IF EXISTS public.create_booking(uuid, text, date, time, time, uuid[]);
DROP FUNCTION IF EXISTS public.create_booking(uuid, text, date, time, time, uuid[], uuid);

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
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT (_organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'You can only create bookings for your own organization';
  END IF;
  IF _end <= _start THEN RAISE EXCEPTION 'End time must be after start time'; END IF;
  IF _venue_ids IS NULL OR array_length(_venue_ids, 1) IS NULL THEN
    RAISE EXCEPTION 'Select at least one venue';
  END IF;
  IF NOT public.org_can_book(_organization_id, _venue_ids) THEN
    RAISE EXCEPTION 'This organization is not allowed to book one of the selected rooms';
  END IF;

  -- Enforce sequential booking gate for non-admin organization accounts
  IF NOT public.has_role(auth.uid(), 'admin') THEN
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
            'Your previous report/cancellation for "' || blocking.event_name || '" is awaiting admin approval. You can book a new venue after it is approved.'
          WHEN blocking.report_status = 'rejected' THEN
            'Your report for "' || blocking.event_name || '" was rejected by the admin. Please edit and resubmit it to unlock bookings.'
          ELSE
            'You must submit the post-event report (or mark "event cancelled") for "' || blocking.event_name || '" and get admin approval before booking another venue.'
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

-- 7) Ensure update_booking accepts text purpose
DROP FUNCTION IF EXISTS public.update_booking(uuid, public.booking_purpose, date, time, time, uuid[]);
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
DECLARE conflicts jsonb; owner_org uuid;
BEGIN
  SELECT organization_id INTO owner_org FROM public.bookings WHERE id = _booking_id;
  IF owner_org IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  IF NOT (owner_org = public.current_org_id() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not allowed to edit this booking';
  END IF;
  IF _end <= _start THEN RAISE EXCEPTION 'End time must be after start time'; END IF;
  IF NOT public.org_can_book(owner_org, _venue_ids) THEN
    RAISE EXCEPTION 'This organization is not allowed to book one of the selected rooms';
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

-- 8) Update cancel_booking:
--    - Admin cancelling directly clears the report requirement so the club isn't stuck.
--    - Org cancelling a requires_report booking must use submit_event_cancellation with "event cancelled".
CREATE OR REPLACE FUNCTION public.cancel_booking(_booking_id uuid)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE b public.bookings%ROWTYPE; is_adm boolean;
BEGIN
  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;
  is_adm := public.has_role(auth.uid(), 'admin');
  IF NOT (b.organization_id = public.current_org_id() OR is_adm) THEN
    RAISE EXCEPTION 'Not allowed to cancel this booking';
  END IF;

  IF NOT is_adm AND b.requires_report THEN
    RAISE EXCEPTION 'Please use the "Event Cancelled" button and type "event cancelled" to submit for admin verification.';
  END IF;

  IF is_adm THEN
    UPDATE public.bookings SET status = 'cancelled', requires_report = false WHERE id = _booking_id;
  ELSE
    UPDATE public.bookings SET status = 'cancelled' WHERE id = _booking_id;
  END IF;

  RETURN jsonb_build_object('ok', true);
END;
$$;

-- 9) RPC: Submit or resubmit post-event report (mandatory >=100 words, PDF, images, POCs)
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
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF NOT (b.organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not allowed to submit a report for this booking';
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

  -- Remove any existing report row for the same booking_group_id linked to another day row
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

-- 10) RPC: Submit Event Cancelled confirmation ("event cancelled") for admin check
CREATE OR REPLACE FUNCTION public.submit_event_cancellation(
  _booking_id uuid,
  _phrase text
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  b public.bookings%ROWTYPE;
  org public.organizations%ROWTYPE;
  report_id uuid;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;

  SELECT * INTO b FROM public.bookings WHERE id = _booking_id;
  IF b.id IS NULL THEN RAISE EXCEPTION 'Booking not found'; END IF;

  IF NOT (b.organization_id = public.current_org_id() OR public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Not allowed to cancel this booking';
  END IF;

  IF lower(btrim(coalesce(_phrase, ''))) <> 'event cancelled' THEN
    RAISE EXCEPTION 'Please type the exact phrase "event cancelled" to confirm';
  END IF;

  SELECT * INTO org FROM public.organizations WHERE id = b.organization_id;

  -- Immediately free the venue(s) for this booking (and series if grouped)
  IF b.booking_group_id IS NOT NULL THEN
    UPDATE public.bookings SET status = 'cancelled' WHERE booking_group_id = b.booking_group_id;
    DELETE FROM public.event_reports
    WHERE booking_group_id = b.booking_group_id AND booking_id <> _booking_id;
  ELSE
    UPDATE public.bookings SET status = 'cancelled' WHERE id = _booking_id;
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
    'cancellation',
    'Event cancelled by organization. Awaiting admin verification.',
    '',
    'event cancelled',
    'pending',
    NULL,
    NULL,
    NULL
  )
  ON CONFLICT (booking_id) DO UPDATE SET
    booking_group_id = EXCLUDED.booking_group_id,
    club_name = EXCLUDED.club_name,
    event_name = EXCLUDED.event_name,
    submission_type = 'cancellation',
    cancellation_phrase = 'event cancelled',
    status = 'pending',
    admin_notes = NULL,
    reviewed_by = NULL,
    reviewed_at = NULL,
    updated_at = now()
  RETURNING id INTO report_id;

  RETURN jsonb_build_object('ok', true, 'report_id', report_id);
END;
$$;

-- 11) RPC: Admin review (approve / reject) event report or cancellation
CREATE OR REPLACE FUNCTION public.review_event_report(
  _report_id uuid,
  _decision text,
  _admin_notes text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  r public.event_reports%ROWTYPE;
  clean_notes text;
BEGIN
  IF auth.uid() IS NULL THEN RAISE EXCEPTION 'Not authenticated'; END IF;
  IF NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Only administrators can review reports';
  END IF;
  IF _decision NOT IN ('approved', 'rejected') THEN
    RAISE EXCEPTION 'Invalid decision';
  END IF;

  clean_notes := nullif(btrim(coalesce(_admin_notes, '')), '');
  IF _decision = 'rejected' AND clean_notes IS NULL THEN
    RAISE EXCEPTION 'Please provide a reason when rejecting a report';
  END IF;

  SELECT * INTO r FROM public.event_reports WHERE id = _report_id;
  IF r.id IS NULL THEN RAISE EXCEPTION 'Report not found'; END IF;

  UPDATE public.event_reports
  SET
    status = _decision,
    admin_notes = clean_notes,
    reviewed_by = auth.uid(),
    reviewed_at = now(),
    updated_at = now()
  WHERE id = _report_id;

  IF _decision = 'approved' AND r.submission_type = 'report' THEN
    IF r.booking_group_id IS NOT NULL THEN
      UPDATE public.bookings SET event_done = true WHERE booking_group_id = r.booking_group_id;
    ELSE
      UPDATE public.bookings SET event_done = true WHERE id = r.booking_id;
    END IF;
  END IF;

  RETURN jsonb_build_object('ok', true, 'status', _decision);
END;
$$;

-- 12) Function grants
REVOKE ALL ON FUNCTION public.count_words(text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.get_blocking_booking(uuid, uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.create_booking(uuid, text, date, time, time, uuid[], uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.update_booking(uuid, text, date, time, time, uuid[]) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.cancel_booking(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_event_report(uuid, text, text, text, text[], text, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.submit_event_cancellation(uuid, text) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.review_event_report(uuid, text, text) FROM PUBLIC, anon;

GRANT EXECUTE ON FUNCTION public.count_words(text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.get_blocking_booking(uuid, uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.create_booking(uuid, text, date, time, time, uuid[], uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.update_booking(uuid, text, date, time, time, uuid[]) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.cancel_booking(uuid) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_event_report(uuid, text, text, text, text[], text, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.submit_event_cancellation(uuid, text) TO authenticated, service_role;
GRANT EXECUTE ON FUNCTION public.review_event_report(uuid, text, text) TO authenticated, service_role;

-- 13) Private Supabase Storage bucket for report PDFs, event images & sanction photos
INSERT INTO storage.buckets (id, name, public)
VALUES ('event-reports', 'event-reports', false)
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS "event reports files readable by owner or admin" ON storage.objects;
CREATE POLICY "event reports files readable by owner or admin" ON storage.objects
  FOR SELECT TO authenticated
  USING (
    bucket_id = 'event-reports'
    AND (
      (storage.foldername(name))[1] = public.current_org_id()::text
      OR public.has_role(auth.uid(), 'admin')
    )
  );

DROP POLICY IF EXISTS "event reports files insertable by owner or admin" ON storage.objects;
CREATE POLICY "event reports files insertable by owner or admin" ON storage.objects
  FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'event-reports'
    AND (
      (storage.foldername(name))[1] = public.current_org_id()::text
      OR public.has_role(auth.uid(), 'admin')
    )
  );

DROP POLICY IF EXISTS "event reports files updatable by owner or admin" ON storage.objects;
CREATE POLICY "event reports files updatable by owner or admin" ON storage.objects
  FOR UPDATE TO authenticated
  USING (
    bucket_id = 'event-reports'
    AND (
      (storage.foldername(name))[1] = public.current_org_id()::text
      OR public.has_role(auth.uid(), 'admin')
    )
  );

DROP POLICY IF EXISTS "event reports files deletable by owner or admin" ON storage.objects;
CREATE POLICY "event reports files deletable by owner or admin" ON storage.objects
  FOR DELETE TO authenticated
  USING (
    bucket_id = 'event-reports'
    AND (
      (storage.foldername(name))[1] = public.current_org_id()::text
      OR public.has_role(auth.uid(), 'admin')
    )
  );

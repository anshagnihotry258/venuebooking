-- Post-event report: exact student count + minimum 4 event images
-- Run this in Supabase Dashboard -> SQL Editor

ALTER TABLE public.event_reports
  ADD COLUMN IF NOT EXISTS student_count integer;

-- Replace the previous 7-arg RPC with the 8-arg version so every submission
-- enforces the exact student headcount and at least 4 images.
DROP FUNCTION IF EXISTS public.submit_event_report(uuid, text, text, text, text[], text, text);
DROP FUNCTION IF EXISTS public.submit_event_report(uuid, text, text, text, text[], text, text, integer);

CREATE OR REPLACE FUNCTION public.submit_event_report(
  _booking_id uuid,
  _description text,
  _pocs text,
  _pdf_path text,
  _image_paths text[],
  _sanction_photo_path text DEFAULT NULL,
  _video_link text DEFAULT NULL,
  _student_count integer DEFAULT NULL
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

  IF _student_count IS NULL OR _student_count < 1 THEN
    RAISE EXCEPTION 'Enter the exact number of students who attended';
  END IF;

  IF _pdf_path IS NULL OR btrim(_pdf_path) = '' THEN
    RAISE EXCEPTION 'Uploading the event report PDF is mandatory';
  END IF;

  IF _image_paths IS NULL OR array_length(_image_paths, 1) IS NULL OR array_length(_image_paths, 1) < 4 THEN
    RAISE EXCEPTION 'At least 4 event images are mandatory';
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
    student_count,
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
    _student_count,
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
    student_count = EXCLUDED.student_count,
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

REVOKE ALL ON FUNCTION public.submit_event_report(uuid, text, text, text, text[], text, text, integer) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.submit_event_report(uuid, text, text, text, text[], text, text, integer) TO authenticated, service_role;

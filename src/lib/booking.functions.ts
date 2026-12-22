import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export type Conflict = {
  venue_code: string;
  org_abbr: string;
  start_time: string;
  end_time: string;
};

export type BookingResult = {
  ok: boolean;
  conflicts?: Conflict[];
  booking_id?: string;
  blocked?: boolean;
  blocking_booking_id?: string;
  blocking_event?: string;
  blocking_status?: string;
  blocking_reason?: string;
};

type CreateInput = {
  organizationId: string;
  purpose: string;
  date: string;
  start: string;
  end: string;
  venueIds: string[];
  bookingGroupId?: string | null;
};

type UpdateInput = CreateInput & { bookingId: string };

export const checkBookingConflictsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      date: string;
      start: string;
      end: string;
      venueIds: string[];
    }) => input,
  )
  .handler(async ({ data, context }): Promise<BookingResult> => {
    const { data: conflicts, error } = await context.supabase.rpc("find_conflicts", {
      _venue_ids: data.venueIds,
      _date: data.date,
      _start: data.start,
      _end: data.end,
    });
    if (error) throw new Error(error.message);
    return {
      ok: !conflicts || conflicts.length === 0,
      conflicts: (conflicts ?? []) as Conflict[],
    };
  });

export const createBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: CreateInput) => input)
  .handler(async ({ data, context }): Promise<BookingResult> => {
    const { data: result, error } = await context.supabase.rpc("create_booking", {
      _organization_id: data.organizationId,
      _purpose: data.purpose,
      _date: data.date,
      _start: data.start,
      _end: data.end,
      _venue_ids: data.venueIds,
      _booking_group_id: data.bookingGroupId ?? null,
    });

    if (error) throw new Error(error.message);
    return result as unknown as BookingResult;
  });

export const updateBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: UpdateInput) => input)
  .handler(async ({ data, context }): Promise<BookingResult> => {
    const { data: result, error } = await context.supabase.rpc("update_booking", {
      _booking_id: data.bookingId,
      _purpose: data.purpose,
      _date: data.date,
      _start: data.start,
      _end: data.end,
      _venue_ids: data.venueIds,
    });

    if (error) throw new Error(error.message);
    return result as unknown as BookingResult;
  });

export const cancelBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookingId: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("cancel_booking", {
      _booking_id: data.bookingId,
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const restoreBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookingId: string }) => input)
  .handler(async ({ data, context }): Promise<BookingResult> => {
    const { data: result, error } = await context.supabase.rpc("restore_booking", {
      _booking_id: data.bookingId,
    });

    if (error) throw new Error(error.message);
    return result as unknown as BookingResult;
  });

export const deleteBookingFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookingId: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("delete_booking", {
      _booking_id: data.bookingId,
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setBookingFlagsFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      bookingId: string;
      eventDone?: boolean;
      permissionSigned?: boolean;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_booking_flags", {
      _booking_id: data.bookingId,
      _event_done: typeof data.eventDone === "boolean" ? data.eventDone : null,
      _permission_signed:
        typeof data.permissionSigned === "boolean" ? data.permissionSigned : null,
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const setOrgBlacklistFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      organizationId: string;
      blacklisted: boolean;
      reason?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_org_blacklist", {
      _organization_id: data.organizationId,
      _blacklisted: data.blacklisted,
      _reason: data.reason ?? null,
    });

    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const submitEventReportFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      bookingId: string;
      description: string;
      pocs: string;
      pdfPath: string;
      imagePaths: string[];
      sanctionPhotoPath?: string | null;
      videoLink?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("submit_event_report", {
      _booking_id: data.bookingId,
      _description: data.description,
      _pocs: data.pocs,
      _pdf_path: data.pdfPath,
      _image_paths: data.imagePaths,
      _sanction_photo_path: data.sanctionPhotoPath ?? null,
      _video_link: data.videoLink ?? null,
    });

    if (error) throw new Error(error.message);
    return result as unknown as { ok: boolean; report_id: string };
  });

export const submitEventCancellationFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookingId: string; phrase: string }) => input)
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("submit_event_cancellation", {
      _booking_id: data.bookingId,
      _phrase: data.phrase,
    });

    if (error) throw new Error(error.message);
    return result as unknown as { ok: boolean; report_id: string };
  });

export const reviewEventReportFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      reportId: string;
      decision: "approved" | "rejected";
      adminNotes?: string | null;
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const { data: result, error } = await context.supabase.rpc("review_event_report", {
      _report_id: data.reportId,
      _decision: data.decision,
      _admin_notes: data.adminNotes ?? null,
    });

    if (error) throw new Error(error.message);
    return result as unknown as { ok: boolean; status: string };
  });

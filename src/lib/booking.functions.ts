import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { bookingAdvanceMessage, earliestBookingDateISO } from "@/lib/campus";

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
    const earliest = earliestBookingDateISO();
    if (data.date < earliest) {
      throw new Error(bookingAdvanceMessage(earliest));
    }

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
    // Editing an existing booking may keep its original date (even if it is
    // now within the 3-day window); any new date must satisfy the lead time.
    const { data: existing, error: existingError } = await context.supabase
      .from("bookings")
      .select("date")
      .eq("id", data.bookingId)
      .maybeSingle();
    if (existingError) throw new Error(existingError.message);

    const earliest = earliestBookingDateISO();
    if (existing && data.date !== existing.date && data.date < earliest) {
      throw new Error(bookingAdvanceMessage(earliest));
    }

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
      studentCount: number;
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
      _student_count: data.studentCount,
    });

    if (error) {
      // Until the student_count migration is applied, keep the old 7-arg RPC working
      // by recording the exact student count in the report description.
      const missingSignature =
        error.code === "42883" ||
        error.code === "PGRST202" ||
        /Could not find the function|does not exist/i.test(error.message);
      if (!missingSignature) throw new Error(error.message);

      const fallback = await context.supabase.rpc("submit_event_report", {
        _booking_id: data.bookingId,
        _description: `${data.description.trim()}\n\nExact number of students: ${data.studentCount}`,
        _pocs: data.pocs,
        _pdf_path: data.pdfPath,
        _image_paths: data.imagePaths,
        _sanction_photo_path: data.sanctionPhotoPath ?? null,
        _video_link: data.videoLink ?? null,
      });
      if (fallback.error) throw new Error(fallback.error.message);
      return fallback.data as unknown as { ok: boolean; report_id: string };
    }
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

export const setVenueBookingEnabledFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { venueId: string; enabled: boolean }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("set_venue_booking_enabled", {
      _venue_id: data.venueId,
      _enabled: data.enabled,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const attachPermissionPdfFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { bookingId: string; pdfPath: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase.rpc("attach_permission_pdf", {
      _booking_id: data.bookingId,
      _pdf_path: data.pdfPath,
    });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const saveSanctionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator(
    (input: {
      id?: string | null;
      organizationId: string | null;
      bookingId?: string | null;
      bookingGroupId?: string | null;
      clubName: string;
      eventName: string;
      eventDate: string;
      venues: string;
      timeText: string;
      eventDescription: string;
      detailsSigned: "YES" | "NO";
      expenditureItems: {
        id: string;
        description: string;
        quantity: number;
        cost: number;
        justification: string;
      }[];
      totalAmount: number;
      fundSource: string;
      advanceAmount: string;
      recipientName: string;
      status: "draft" | "saved";
    }) => input,
  )
  .handler(async ({ data, context }) => {
    const payload = {
      organization_id: data.organizationId,
      booking_id: data.bookingId ?? null,
      booking_group_id: data.bookingGroupId ?? null,
      club_name: data.clubName,
      event_name: data.eventName,
      event_date: data.eventDate,
      venues: data.venues,
      time_text: data.timeText,
      event_description: data.eventDescription,
      details_signed: data.detailsSigned,
      expenditure_items: data.expenditureItems,
      total_amount: data.totalAmount,
      fund_source: data.fundSource,
      advance_amount: data.advanceAmount,
      recipient_name: data.recipientName,
      status: data.status,
    };

    if (data.id) {
      const { data: updated, error } = await context.supabase
        .from("sanctions")
        .update(payload)
        .eq("id", data.id)
        .select("id")
        .single();
      if (error) throw new Error(error.message);
      return { ok: true, id: updated.id };
    }

    const { data: inserted, error } = await context.supabase
      .from("sanctions")
      .insert(payload)
      .select("id")
      .single();
    if (error) throw new Error(error.message);
    return { ok: true, id: inserted.id };
  });

export const deleteSanctionFn = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((input: { sanctionId: string }) => input)
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("sanctions")
      .delete()
      .eq("id", data.sanctionId);
    if (error) throw new Error(error.message);
    return { ok: true };
  });

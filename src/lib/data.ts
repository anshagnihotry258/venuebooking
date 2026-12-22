import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { formatDate, formatRange, REPORT_BUCKET, type Purpose } from "@/lib/campus";

export type Venue = {
  id: string;
  code: string;
  label: string;
  sort_order: number;
  booking_enabled?: boolean;
};
export type Organization = {
  id: string;
  name: string;
  abbreviation: string;
  category: "club" | "society";
  is_blacklisted?: boolean;
  blacklist_reason?: string | null;
  blacklisted_at?: string | null;
};

export type BookingRow = {
  id: string;
  organization_id: string;
  booking_group_id: string | null;
  purpose: Purpose;
  date: string;
  start_time: string;
  end_time: string;
  status: "confirmed" | "cancelled";
  event_done: boolean;
  permission_signed: boolean;
  permission_pdf_path?: string | null;
  requires_report: boolean;
  organizations: { name: string; abbreviation: string; category: string } | null;
  booking_venues: { venues: { id: string; code: string } | null }[];
};

export type EventReportRow = {
  id: string;
  booking_id: string;
  booking_group_id: string | null;
  organization_id: string;
  club_name: string;
  event_name: string;
  submission_type: "report" | "cancellation";
  description: string;
  pocs: string;
  pdf_path: string | null;
  image_paths: string[];
  sanction_photo_path: string | null;
  video_link: string | null;
  cancellation_phrase: string | null;
  status: "pending" | "approved" | "rejected";
  admin_notes: string | null;
  reviewed_by: string | null;
  reviewed_at: string | null;
  created_at: string;
  updated_at: string;
  organizations?: { name: string; abbreviation: string; category: string } | null;
  bookings?: {
    date: string;
    start_time: string;
    end_time: string;
    status: "confirmed" | "cancelled";
    booking_venues: { venues: { id: string; code: string } | null }[];
  } | null;
};

export type SanctionRow = {
  id: string;
  organization_id: string | null;
  booking_id: string | null;
  booking_group_id: string | null;
  club_name: string;
  event_name: string;
  event_date: string;
  venues: string;
  time_text: string;
  event_description: string;
  details_signed: "YES" | "NO";
  expenditure_items: {
    id: string;
    description: string;
    quantity: number;
    cost: number;
    justification: string;
  }[];
  total_amount: number;
  fund_source: string;
  advance_amount: string;
  recipient_name: string;
  status: "draft" | "saved";
  created_at: string;
  updated_at: string;
  organizations?: { name: string; abbreviation: string; category: string } | null;
};

const BOOKING_SELECT =
  "id,organization_id,booking_group_id,purpose,date,start_time,end_time,status,event_done,permission_signed,permission_pdf_path,requires_report,organizations(name,abbreviation,category),booking_venues(venues(id,code))";

const BOOKING_SELECT_FALLBACK =
  "id,organization_id,booking_group_id,purpose,date,start_time,end_time,status,event_done,permission_signed,requires_report,organizations(name,abbreviation,category),booking_venues(venues(id,code))";

const REPORT_SELECT =
  "id,booking_id,booking_group_id,organization_id,club_name,event_name,submission_type,description,pocs,pdf_path,image_paths,sanction_photo_path,video_link,cancellation_phrase,status,admin_notes,reviewed_by,reviewed_at,created_at,updated_at,organizations(name,abbreviation,category),bookings(date,start_time,end_time,status,booking_venues(venues(id,code)))";

export function useVenues() {
  return useQuery({
    queryKey: ["venues"],
    queryFn: async (): Promise<Venue[]> => {
      const { data, error } = await supabase
        .from("venues")
        .select("id,code,label,sort_order,booking_enabled")
        .order("sort_order");
      if (!error) return (data ?? []) as Venue[];
      // Fallback if booking_enabled migration hasn't been run yet
      const fallback = await supabase
        .from("venues")
        .select("id,code,label,sort_order")
        .order("sort_order");
      if (fallback.error) throw fallback.error;
      return (fallback.data ?? []).map((v) => ({ ...v, booking_enabled: true }));
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useOrganizations() {
  return useQuery({
    queryKey: ["organizations"],
    queryFn: async (): Promise<Organization[]> => {
      const { data, error } = await supabase
        .from("organizations")
        .select("id,name,abbreviation,category,is_blacklisted,blacklist_reason,blacklisted_at")
        .order("abbreviation");
      if (!error) return (data ?? []) as Organization[];
      // Fallback if blacklist columns migration hasn't been run in Supabase yet
      const fallback = await supabase
        .from("organizations")
        .select("id,name,abbreviation,category")
        .order("abbreviation");
      if (fallback.error) throw fallback.error;
      return (fallback.data ?? []) as Organization[];
    },
    staleTime: 5 * 60 * 1000,
  });
}

export function useBookings() {
  return useQuery({
    queryKey: ["bookings"],
    queryFn: async (): Promise<BookingRow[]> => {
      const { data, error } = await supabase
        .from("bookings")
        .select(BOOKING_SELECT)
        .order("date")
        .order("start_time");
      if (!error) return (data ?? []) as unknown as BookingRow[];
      // Fallback if permission_pdf_path migration hasn't been run yet
      const fallback = await supabase
        .from("bookings")
        .select(BOOKING_SELECT_FALLBACK)
        .order("date")
        .order("start_time");
      if (fallback.error) throw fallback.error;
      return (fallback.data ?? []) as unknown as BookingRow[];
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
}

export function useEventReports() {
  return useQuery({
    queryKey: ["event_reports"],
    queryFn: async (): Promise<EventReportRow[]> => {
      const { data, error } = await supabase
        .from("event_reports")
        .select(REPORT_SELECT)
        .order("updated_at", { ascending: false });
      if (error) throw error;
      return (data ?? []) as unknown as EventReportRow[];
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
}

export function useSanctions() {
  return useQuery({
    queryKey: ["sanctions"],
    queryFn: async (): Promise<SanctionRow[]> => {
      const { data, error } = await supabase
        .from("sanctions")
        .select(
          "id,organization_id,booking_id,booking_group_id,club_name,event_name,event_date,venues,time_text,event_description,details_signed,expenditure_items,total_amount,fund_source,advance_amount,recipient_name,status,created_at,updated_at,organizations(name,abbreviation,category)",
        )
        .order("updated_at", { ascending: false });
      if (error) {
        // Gracefully return empty if sanctions table migration hasn't been run yet
        return [];
      }
      return (data ?? []).map((row) => ({
        ...row,
        total_amount: Number(row.total_amount ?? 0),
        expenditure_items: Array.isArray(row.expenditure_items)
          ? (row.expenditure_items as SanctionRow["expenditure_items"])
          : [],
      })) as unknown as SanctionRow[];
    },
    staleTime: 0,
    refetchOnMount: "always",
    refetchOnWindowFocus: true,
  });
}

export function venueCodes(booking: BookingRow) {
  return booking.booking_venues
    .map((bv) => bv.venues?.code)
    .filter((c): c is string => Boolean(c))
    .sort();
}

export type BookingGroup = {
  key: string;
  primary: BookingRow;
  bookings: BookingRow[];
  isMultiDay: boolean;
  startDate: string;
  endDate: string;
  venueCodes: string[];
  overallStatus: "confirmed" | "cancelled";
  eventDone: boolean;
  permissionSigned: boolean;
  requiresReport: boolean;
  sameTiming: boolean;
};

/** Group bookings booked together (sharing a non-null booking_group_id) into a single event entry. */
export function groupBookings(list: BookingRow[]): BookingGroup[] {
  const map = new Map<string, BookingRow[]>();
  for (const booking of list) {
    const key = booking.booking_group_id ?? booking.id;
    const existing = map.get(key) ?? [];
    existing.push(booking);
    map.set(key, existing);
  }

  return [...map.entries()].map(([key, items]) => {
    const sorted = [...items].sort((a, b) =>
      `${a.date}${a.start_time}`.localeCompare(`${b.date}${b.start_time}`),
    );
    const primary = sorted[0]!;
    const last = sorted[sorted.length - 1]!;
    const uniqueVenues = [...new Set(sorted.flatMap((b) => venueCodes(b)))].sort();
    const firstRange = `${primary.start_time}-${primary.end_time}`;
    const sameTiming = sorted.every((b) => `${b.start_time}-${b.end_time}` === firstRange);
    const hasConfirmed = sorted.some((b) => b.status === "confirmed");

    return {
      key,
      primary,
      bookings: sorted,
      isMultiDay: sorted.length > 1,
      startDate: primary.date,
      endDate: last.date,
      venueCodes: uniqueVenues,
      overallStatus: hasConfirmed ? "confirmed" : "cancelled",
      eventDone: sorted.every((b) => b.event_done),
      permissionSigned: sorted.every((b) => b.permission_signed),
      requiresReport: sorted.some((b) => b.requires_report),
      sameTiming,
    };
  });
}

/** Returns all booking rows belonging to the same event group as `booking`. */
export function siblingBookings(booking: BookingRow, allBookings: BookingRow[]): BookingRow[] {
  if (!booking.booking_group_id) return [booking];
  const siblings = allBookings
    .filter((b) => b.booking_group_id === booking.booking_group_id)
    .sort((a, b) => `${a.date}${a.start_time}`.localeCompare(`${b.date}${b.start_time}`));
  return siblings.length > 0 ? siblings : [booking];
}

export function formatGroupDateLabel(group: Pick<BookingGroup, "isMultiDay" | "startDate" | "endDate" | "bookings">): string {
  if (!group.isMultiDay) return formatDate(group.startDate);
  return `${formatDate(group.startDate)} – ${formatDate(group.endDate)} (${group.bookings.length} days)`;
}

export function formatGroupTimeSummary(group: Pick<BookingGroup, "primary" | "sameTiming">): string {
  if (group.sameTiming) {
    return formatRange(group.primary.start_time, group.primary.end_time);
  }
  return "Different timings per day";
}

export function reportForBooking(
  booking: Pick<BookingRow, "id" | "booking_group_id">,
  reports: EventReportRow[],
): EventReportRow | undefined {
  return reports.find(
    (r) =>
      r.booking_id === booking.id ||
      (booking.booking_group_id !== null && r.booking_group_id === booking.booking_group_id),
  );
}

/** Find the first booking requiring a report/cancellation approval for an organization. */
export function findBlockingBooking(
  organizationId: string | null | undefined,
  bookings: BookingRow[],
  reports: EventReportRow[],
): { booking: BookingRow; report: EventReportRow | undefined } | null {
  if (!organizationId) return null;
  const candidates = bookings
    .filter((b) => b.organization_id === organizationId && b.requires_report)
    .sort((a, b) => a.date.localeCompare(b.date) || a.start_time.localeCompare(b.start_time));

  for (const booking of candidates) {
    const report = reportForBooking(booking, reports);
    if (!report || report.status !== "approved") {
      return { booking, report };
    }
  }
  return null;
}

/** Generate a short-lived signed URL for viewing/downloading a private report file. */
export async function getReportSignedUrl(path: string, expiresInSeconds = 3600): Promise<string> {
  const { data, error } = await supabase.storage
    .from(REPORT_BUCKET)
    .createSignedUrl(path, expiresInSeconds);
  if (error || !data?.signedUrl) {
    throw new Error(error?.message ?? "Could not generate file link.");
  }
  return data.signedUrl;
}

/** Upload a single file into the private event-reports bucket under <orgId>/<bookingId>/... */
export async function uploadReportFile(
  organizationId: string,
  bookingId: string,
  folder: "pdf" | "images" | "sanction" | "permissions",
  file: File | Blob,
  fileName = "file.pdf",
): Promise<string> {
  const rawName = file instanceof File ? file.name : fileName;
  const safeName = rawName.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${organizationId}/${bookingId}/${folder}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(REPORT_BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || (rawName.endsWith(".pdf") ? "application/pdf" : undefined),
  });
  if (error) throw new Error(error.message);
  return path;
}

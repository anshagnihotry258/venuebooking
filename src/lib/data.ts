import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { REPORT_BUCKET, type Purpose } from "@/lib/campus";

export type Venue = { id: string; code: string; label: string; sort_order: number };
export type Organization = {
  id: string;
  name: string;
  abbreviation: string;
  category: "club" | "society";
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

const BOOKING_SELECT =
  "id,organization_id,booking_group_id,purpose,date,start_time,end_time,status,event_done,permission_signed,requires_report,organizations(name,abbreviation,category),booking_venues(venues(id,code))";

const REPORT_SELECT =
  "id,booking_id,booking_group_id,organization_id,club_name,event_name,submission_type,description,pocs,pdf_path,image_paths,sanction_photo_path,video_link,cancellation_phrase,status,admin_notes,reviewed_by,reviewed_at,created_at,updated_at,organizations(name,abbreviation,category),bookings(date,start_time,end_time,status,booking_venues(venues(id,code)))";

export function useVenues() {
  return useQuery({
    queryKey: ["venues"],
    queryFn: async (): Promise<Venue[]> => {
      const { data, error } = await supabase
        .from("venues")
        .select("id,code,label,sort_order")
        .order("sort_order");
      if (error) throw error;
      return data ?? [];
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
        .select("id,name,abbreviation,category")
        .order("abbreviation");
      if (error) throw error;
      return (data ?? []) as Organization[];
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
      if (error) throw error;
      return (data ?? []) as unknown as BookingRow[];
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

export function venueCodes(booking: BookingRow) {
  return booking.booking_venues
    .map((bv) => bv.venues?.code)
    .filter((c): c is string => Boolean(c))
    .sort();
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
  folder: "pdf" | "images" | "sanction",
  file: File,
): Promise<string> {
  const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, "_");
  const path = `${organizationId}/${bookingId}/${folder}/${Date.now()}-${safeName}`;
  const { error } = await supabase.storage.from(REPORT_BUCKET).upload(path, file, {
    upsert: true,
    contentType: file.type || undefined,
  });
  if (error) throw new Error(error.message);
  return path;
}

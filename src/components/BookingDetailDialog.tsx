import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ExternalLink, FileSpreadsheet, FileText, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog";
import { StatusBadge, PurposeBadge } from "@/components/StatusBadge";
import { formatDate, formatRange } from "@/lib/campus";
import {
  getReportSignedUrl,
  siblingBookings,
  useBookings,
  venueCodes,
  type BookingRow,
} from "@/lib/data";

export function BookingDetailDialog({
  booking,
  onOpenChange,
}: {
  booking: BookingRow | null;
  onOpenChange: (open: boolean) => void;
}) {
  const { data: allBookings = [] } = useBookings();
  const [openingPdf, setOpeningPdf] = useState(false);
  const [permPdfUrl, setPermPdfUrl] = useState<string | null>(null);

  const group = booking ? siblingBookings(booking, allBookings) : [];
  const isMultiDay = group.length > 1;
  const allVenues = isMultiDay
    ? [...new Set(group.flatMap((b) => venueCodes(b)))].sort()
    : booking
      ? venueCodes(booking)
      : [];
  const firstDay = group[0];
  const lastDay = group[group.length - 1];
  const permPdfPath = group.find((d) => d.permission_pdf_path)?.permission_pdf_path ?? null;

  useEffect(() => {
    setPermPdfUrl(null);
  }, [booking?.id]);

  async function openPermissionPdf() {
    if (!permPdfPath) return;
    if (permPdfUrl) {
      window.open(permPdfUrl, "_blank", "noopener,noreferrer");
      return;
    }
    setOpeningPdf(true);
    try {
      const url = await getReportSignedUrl(permPdfPath);
      setPermPdfUrl(url);
      window.open(url, "_blank", "noopener,noreferrer");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not open permission PDF.",
      );
    } finally {
      setOpeningPdf(false);
    }
  }

  const sanctionDateLabel =
    isMultiDay && firstDay && lastDay
      ? `${formatDate(firstDay.date)} – ${formatDate(lastDay.date)}`
      : booking
        ? formatDate(booking.date)
        : "";

  const sanctionTimeLabel = isMultiDay
    ? group.map((d) => `${formatDate(d.date)}: ${formatRange(d.start_time, d.end_time)}`).join("; ")
    : booking
      ? formatRange(booking.start_time, booking.end_time)
      : "";

  return (
    <Dialog open={Boolean(booking)} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto">
        {booking ? (
          <>
            <DialogHeader className="pr-6">
              <DialogTitle className="text-lg leading-snug break-words">
                {booking.organizations?.abbreviation} — {booking.purpose}
              </DialogTitle>
              <DialogDescription>{booking.organizations?.name}</DialogDescription>
            </DialogHeader>
            <dl className="grid grid-cols-1 gap-x-4 gap-y-3 text-sm sm:grid-cols-3">
              <dt className="text-muted-foreground">{isMultiDay ? "Dates" : "Date"}</dt>
              <dd className="font-medium sm:col-span-2">
                {isMultiDay && firstDay && lastDay
                  ? `${formatDate(firstDay.date)} – ${formatDate(lastDay.date)} (${group.length} days)`
                  : formatDate(booking.date)}
              </dd>

              <dt className="text-muted-foreground">{isMultiDay ? "Schedule" : "Time"}</dt>
              <dd className="font-medium sm:col-span-2">
                {isMultiDay ? (
                  <ul className="space-y-1">
                    {group.map((day) => (
                      <li key={day.id} className="flex flex-wrap items-center gap-x-2">
                        <span>{formatDate(day.date)}:</span>
                        <span>{formatRange(day.start_time, day.end_time)}</span>
                        {day.status === "cancelled" ? (
                          <span className="text-xs text-destructive">(cancelled)</span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : (
                  formatRange(booking.start_time, booking.end_time)
                )}
              </dd>

              <dt className="text-muted-foreground">Venue(s)</dt>
              <dd className="font-medium break-words sm:col-span-2">
                {allVenues.join(", ")}
              </dd>

              <dt className="text-muted-foreground">Event / Purpose</dt>
              <dd className="whitespace-pre-wrap break-words font-medium sm:col-span-2">
                <span className="mr-2 inline-block align-middle">
                  <PurposeBadge purpose={booking.purpose} />
                </span>
                {booking.purpose.length > 35 ? (
                  <p className="mt-1.5 text-sm font-normal text-foreground">{booking.purpose}</p>
                ) : null}
              </dd>

              <dt className="text-muted-foreground">Status</dt>
              <dd className="sm:col-span-2">
                <StatusBadge
                  status={group.some((d) => d.status === "confirmed") ? "confirmed" : "cancelled"}
                />
              </dd>

              <dt className="text-muted-foreground">Event done</dt>
              <dd className="font-medium sm:col-span-2">
                {group.every((d) => d.event_done) ? "Yes" : "Not yet"}
              </dd>

              <dt className="text-muted-foreground">Permission</dt>
              <dd className="font-medium sm:col-span-2">
                {group.every((d) => d.permission_signed) ? "Signed & submitted" : "Pending"}
              </dd>

              <dt className="text-muted-foreground">Permission PDF</dt>
              <dd className="sm:col-span-2">
                {permPdfPath ? (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={openingPdf}
                    onClick={openPermissionPdf}
                  >
                    {openingPdf ? (
                      <Loader2 className="mr-1.5 size-3.5 animate-spin" />
                    ) : (
                      <FileText className="mr-1.5 size-3.5 text-primary" />
                    )}
                    Open Attached Letter PDF
                    <ExternalLink className="ml-1.5 size-3" />
                  </Button>
                ) : (
                  <span className="text-xs text-muted-foreground">Not attached</span>
                )}
              </dd>

              <dt className="text-muted-foreground">Report gate</dt>
              <dd className="font-medium sm:col-span-2">
                {group.some((d) => d.requires_report)
                  ? "Report or approved cancellation required before next booking"
                  : "Exempt (existing booking before report policy)"}
              </dd>
            </dl>

            <DialogFooter className="flex-wrap gap-2 pt-2">
              <Button variant="outline" asChild>
                <Link
                  to="/sanction"
                  search={{
                    bookingId: booking.id,
                    clubName: booking.organizations?.name,
                    eventName: booking.purpose,
                    eventDate: sanctionDateLabel,
                    venues: allVenues.join(", "),
                    time: sanctionTimeLabel,
                  }}
                  onClick={() => onOpenChange(false)}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" />
                  Create Sanction
                </Link>
              </Button>
              <Button onClick={() => onOpenChange(false)}>Close</Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { StatusBadge, PurposeBadge } from "@/components/StatusBadge";
import { formatDate, formatRange } from "@/lib/campus";
import { venueCodes, type BookingRow } from "@/lib/data";

export function BookingDetailDialog({
  booking,
  onOpenChange,
}: {
  booking: BookingRow | null;
  onOpenChange: (open: boolean) => void;
}) {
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
              <dt className="text-muted-foreground">Date</dt>
              <dd className="font-medium sm:col-span-2">{formatDate(booking.date)}</dd>

              <dt className="text-muted-foreground">Time</dt>
              <dd className="font-medium sm:col-span-2">
                {formatRange(booking.start_time, booking.end_time)}
              </dd>

              <dt className="text-muted-foreground">Venue(s)</dt>
              <dd className="font-medium break-words sm:col-span-2">
                {venueCodes(booking).join(", ")}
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
                <StatusBadge status={booking.status} />
              </dd>

              <dt className="text-muted-foreground">Event done</dt>
              <dd className="font-medium sm:col-span-2">
                {booking.event_done ? "Yes" : "Not yet"}
              </dd>

              <dt className="text-muted-foreground">Permission</dt>
              <dd className="font-medium sm:col-span-2">
                {booking.permission_signed ? "Signed & submitted" : "Pending"}
              </dd>

              <dt className="text-muted-foreground">Report gate</dt>
              <dd className="font-medium sm:col-span-2">
                {booking.requires_report
                  ? "Report or approved cancellation required before next booking"
                  : "Exempt (existing booking before report policy)"}
              </dd>
            </dl>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

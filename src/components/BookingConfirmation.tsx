import { Link } from "@tanstack/react-router";
import { CheckCircle2, FileSpreadsheet } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { formatDate, formatRange, type Purpose } from "@/lib/campus";
import { useSession } from "@/lib/session";

export type ConfirmedBooking = {
  reference: string;
  bookingId?: string;
  clubName?: string;
  purpose: Purpose;
  date: string;
  endDate?: string;
  days?: number;
  start: string;
  end: string;
  timings?: { date: string; start: string; end: string }[];
  venues: string;
  updated: boolean;
};

export function BookingConfirmation({
  booking,
  onClose,
}: {
  booking: ConfirmedBooking | null;
  onClose: () => void;
}) {
  const { data: session } = useSession();

  const dateLabel = booking
    ? booking.endDate && booking.endDate > booking.date
      ? `${formatDate(booking.date)} – ${formatDate(booking.endDate)}`
      : formatDate(booking.date)
    : "";

  const timeLabel = booking
    ? booking.timings?.length
      ? booking.timings
          .map((t) => `${formatDate(t.date)}: ${formatRange(t.start, t.end)}`)
          .join("; ")
      : formatRange(booking.start, booking.end)
    : "";

  return (
    <Dialog open={Boolean(booking)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="w-[95vw] max-w-md max-h-[90vh] overflow-y-auto">
        {booking ? (
          <>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2 text-lg">
                <CheckCircle2 className="size-5 text-primary" />
                {booking.updated ? "Booking updated" : "Booking confirmed"}
              </DialogTitle>
              <DialogDescription>
                The venue is now reserved for your organization. No other club or
                society can book it for this slot.
              </DialogDescription>
            </DialogHeader>

            <dl className="grid grid-cols-3 gap-x-4 gap-y-3 rounded-md border border-border bg-muted/40 p-4 text-sm">
              <dt className="text-muted-foreground">Reference</dt>
              <dd className="col-span-2 font-mono font-medium">
                #{booking.reference}
              </dd>

              <dt className="text-muted-foreground">Venue(s)</dt>
              <dd className="col-span-2 font-medium break-words">{booking.venues}</dd>

              <dt className="text-muted-foreground">
                {booking.endDate && booking.endDate > booking.date
                  ? "Dates"
                  : "Date"}
              </dt>
              <dd className="col-span-2 font-medium">
                {booking.endDate && booking.endDate > booking.date
                  ? `${formatDate(booking.date)} – ${formatDate(booking.endDate)} (${booking.days ?? 0} days)`
                  : formatDate(booking.date)}
              </dd>

              <dt className="text-muted-foreground">Time</dt>
              <dd className="col-span-2 font-medium">
                {booking.timings?.length
                  ? booking.timings.map((timing) => (
                      <div key={timing.date}>
                        {formatDate(timing.date)}: {formatRange(timing.start, timing.end)}
                      </div>
                    ))
                  : formatRange(booking.start, booking.end)}
              </dd>

              <dt className="text-muted-foreground">Purpose</dt>
              <dd className="col-span-2 font-medium break-words">{booking?.purpose}</dd>
            </dl>

            <DialogFooter className="flex-wrap gap-2 sm:justify-between">
              <Button variant="outline" onClick={onClose}>
                Book another
              </Button>
              <Button variant="secondary" asChild>
                <Link
                  to="/sanction"
                  search={{
                    bookingId: booking.bookingId,
                    clubName: booking.clubName ?? session?.organization?.name,
                    eventName: booking.purpose,
                    eventDate: dateLabel,
                    venues: booking.venues,
                    time: timeLabel,
                  }}
                  onClick={onClose}
                >
                  <FileSpreadsheet className="mr-1.5 size-4" />
                  Create Sanction
                </Link>
              </Button>
              <Button asChild>
                <Link
                  to={session?.isAdmin ? "/all-bookings" : "/my-bookings"}
                  onClick={onClose}
                >
                  {session?.isAdmin ? "Admin Console" : "View my bookings"}
                </Link>
              </Button>
            </DialogFooter>
          </>
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

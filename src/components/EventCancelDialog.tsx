import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { AlertTriangle, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { formatDate, formatRange } from "@/lib/campus";
import { siblingBookings, useBookings, venueCodes, type BookingRow } from "@/lib/data";
import { submitEventCancellationFn } from "@/lib/booking.functions";

const REQUIRED_PHRASE = "event cancelled";

export function EventCancelDialog({
  booking,
  open,
  onOpenChange,
  onSubmitted,
}: {
  booking: BookingRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: allBookings = [] } = useBookings();
  const submitCancel = useServerFn(submitEventCancellationFn);
  const [phrase, setPhrase] = useState("");
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) setPhrase("");
  }, [open]);

  if (!booking) return null;

  const groupedDays = siblingBookings(booking, allBookings);
  const isMultiDay = groupedDays.length > 1;
  const allVenues = isMultiDay
    ? [...new Set(groupedDays.flatMap((d) => venueCodes(d)))].sort()
    : venueCodes(booking);

  const phraseMatches = phrase.trim().toLowerCase() === REQUIRED_PHRASE;

  async function handleConfirm(event: React.FormEvent) {
    event.preventDefault();
    if (!booking || !phraseMatches) return;

    setSubmitting(true);
    try {
      await submitCancel({
        data: { bookingId: booking.id, phrase: phrase.trim() },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["bookings"] }),
        queryClient.invalidateQueries({ queryKey: ["event_reports"] }),
      ]);
      toast.success("Cancellation submitted for admin approval. The venue is now freed.");
      onSubmitted?.();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit cancellation.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-lg max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-6">
          <DialogTitle className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="size-5 shrink-0" />
            Event Cancelled Confirmation
          </DialogTitle>
          <DialogDescription>
            This will immediately free the booked venue(s) and send your cancellation to the Admin
            Panel for review. You will be able to book another venue once the admin approves it.
          </DialogDescription>
        </DialogHeader>

        <div className="rounded-md border border-border bg-muted/40 p-3 text-sm">
          <p className="font-semibold break-words">{booking.purpose}</p>
          {isMultiDay ? (
            <ul className="mt-1 space-y-0.5 text-xs text-muted-foreground">
              {groupedDays.map((day) => (
                <li key={day.id}>
                  {formatDate(day.date)} · {formatRange(day.start_time, day.end_time)}
                </li>
              ))}
              <li className="pt-0.5 font-medium text-foreground">Venues: {allVenues.join(", ")}</li>
            </ul>
          ) : (
            <p className="mt-1 text-xs text-muted-foreground">
              {formatDate(booking.date)} · {formatRange(booking.start_time, booking.end_time)} ·{" "}
              {allVenues.join(", ")}
            </p>
          )}
        </div>

        <form onSubmit={handleConfirm} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="cancel-phrase">
              Type <span className="font-mono font-semibold text-foreground">{REQUIRED_PHRASE}</span>{" "}
              to confirm
            </Label>
            <Input
              id="cancel-phrase"
              value={phrase}
              onChange={(e) => setPhrase(e.target.value)}
              placeholder="event cancelled"
              autoComplete="off"
              required
            />
          </div>

          <DialogFooter className="gap-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Keep Booking
            </Button>
            <Button type="submit" variant="destructive" disabled={!phraseMatches || submitting}>
              {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Submit Event Cancelled
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

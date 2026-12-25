import { useMemo, useState } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import { ArrowRight, CheckCircle2, XCircle } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  earliestBookingDateISO,
  formatDate,
  formatRange,
  MIN_BOOKING_ADVANCE_DAYS,
} from "@/lib/campus";
import { useBookings, useVenues, venueCodes, type BookingRow } from "@/lib/data";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_authenticated/availability")({
  head: () => ({
    meta: [
      { title: "Venue Availability — PEC Chandigarh" },
      {
        name: "description",
        content:
          "Check which lecture halls, tutorial rooms and the auditorium at Punjab Engineering College are free for a given date and time slot.",
      },
      { property: "og:title", content: "Venue Availability — PEC Chandigarh" },
      {
        property: "og:description",
        content: "Live free/busy view of every campus venue for any date and time slot.",
      },
    ],
  }),
  component: AvailabilityPage,
});

function overlaps(booking: BookingRow, start: string, end: string) {
  return start < booking.end_time.slice(0, 5) && end > booking.start_time.slice(0, 5);
}

function AvailabilityPage() {
  const navigate = useNavigate();
  const { data: session } = useSession();
  const { data: venues = [] } = useVenues();
  const { data: bookings = [], isLoading } = useBookings();

  const earliestBookable = earliestBookingDateISO();
  const [date, setDate] = useState(earliestBookable);
  const [start, setStart] = useState("10:00");
  const [end, setEnd] = useState("12:00");

  const validRange = end > start;
  const canBook = date >= earliestBookable;

  const rows = useMemo(() => {
    const dayBookings = bookings.filter(
      (b) => b.date === date && b.status === "confirmed",
    );
    return venues.map((venue) => {
      const clashes = dayBookings.filter(
        (b) => venueCodes(b).includes(venue.code) && overlaps(b, start, end),
      );
      const rest = dayBookings.filter(
        (b) => venueCodes(b).includes(venue.code) && !overlaps(b, start, end),
      );
      return { venue, clashes, rest };
    });
  }, [venues, bookings, date, start, end]);

  const freeCount = rows.filter((r) => r.clashes.length === 0).length;

  function bookVenue(venueId: string) {
    if (!canBook) return;
    navigate({
      to: "/book",
      search: {
        date,
        start,
        end,
        venueId,
      },
    });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Venue availability</h1>
        <p className="text-sm text-muted-foreground">
          Pick a date and a time slot to see every venue that is free right now. Click any{" "}
          <strong>Free</strong> venue to book it directly.
        </p>
      </div>

      <Card>
        <CardContent className="grid gap-4 pt-6 sm:grid-cols-3">
          <div className="space-y-2">
            <Label htmlFor="av-date">Date</Label>
            <Input
              id="av-date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Earliest bookable date: {formatDate(earliestBookable)}
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="av-start">From</Label>
            <Input
              id="av-start"
              type="time"
              step={60}
              value={start}
              onChange={(e) => setStart(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="av-end">To</Label>
            <Input
              id="av-end"
              type="time"
              step={60}
              value={end}
              onChange={(e) => setEnd(e.target.value)}
            />
          </div>
        </CardContent>
      </Card>

      {!validRange ? (
        <p className="text-sm text-destructive">End time must be after start time.</p>
      ) : (
        <>
          {!canBook ? (
            <p className="text-sm text-destructive">
              Rooms must be booked at least {MIN_BOOKING_ADVANCE_DAYS} days in
              advance. Choose {formatDate(earliestBookable)} or later to book.
            </p>
          ) : null}
          <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="text-base">
              {formatRange(start, end)} · {freeCount} of {rows.length} venues free
            </CardTitle>
          </CardHeader>
          <CardContent>
            {isLoading ? (
              <p className="text-sm text-muted-foreground">Loading schedule…</p>
            ) : (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {rows.map(({ venue, clashes, rest }) => {
                  const disabledByAdmin = venue.booking_enabled === false && !session?.isAdmin;
                  const free = clashes.length === 0 && !disabledByAdmin;
                  const bookable = free && canBook;
                  return (
                    <div
                      key={venue.id}
                      onClick={bookable ? () => bookVenue(venue.id) : undefined}
                      role={bookable ? "button" : undefined}
                      tabIndex={bookable ? 0 : undefined}
                      onKeyDown={
                        bookable
                          ? (e) => {
                              if (e.key === "Enter" || e.key === " ") {
                                e.preventDefault();
                                bookVenue(venue.id);
                              }
                            }
                          : undefined
                      }
                      className={cn(
                        "flex flex-col justify-between rounded-md border p-3 transition-colors",
                        disabledByAdmin
                          ? "border-border bg-muted/60 opacity-80"
                          : free
                            ? bookable
                              ? "cursor-pointer border-border bg-card hover:border-primary hover:bg-primary/5"
                              : "border-border bg-card"
                            : "border-destructive/40 bg-destructive/5",
                      )}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="text-sm font-semibold">{venue.code}</p>
                            <p className="text-xs text-muted-foreground">{venue.label}</p>
                          </div>
                          {disabledByAdmin ? (
                            <Badge variant="outline" className="gap-1 border-border text-muted-foreground">
                              <XCircle className="size-3" /> Closed
                            </Badge>
                          ) : free ? (
                            <Badge variant="secondary" className="gap-1">
                              <CheckCircle2 className="size-3" /> Free
                            </Badge>
                          ) : (
                            <Badge variant="destructive" className="gap-1">
                              <XCircle className="size-3" /> Booked
                            </Badge>
                          )}
                        </div>

                        {disabledByAdmin ? (
                          <p className="mt-2 text-xs text-muted-foreground">
                            Bookings currently turned off by Admin.
                          </p>
                        ) : clashes.length > 0 ? (
                          <ul className="mt-2 space-y-1 text-xs text-destructive">
                            {clashes.map((b) => (
                              <li key={b.id}>
                                {b.organizations?.abbreviation} ·{" "}
                                {formatRange(b.start_time, b.end_time)}
                              </li>
                            ))}
                          </ul>
                        ) : rest.length > 0 ? (
                          <ul className="mt-2 space-y-1 text-xs text-muted-foreground">
                            {rest.map((b) => (
                              <li key={b.id}>
                                Also booked {formatRange(b.start_time, b.end_time)} (
                                {b.organizations?.abbreviation})
                              </li>
                            ))}
                          </ul>
                        ) : (
                          <p className="mt-2 text-xs text-muted-foreground">
                            No bookings on this date.
                          </p>
                        )}
                      </div>

                      {free ? (
                        <div className="mt-3 pt-2 border-t border-border/60">
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={!canBook}
                            title={
                              !canBook
                                ? `Bookings require at least ${MIN_BOOKING_ADVANCE_DAYS} days' notice.`
                                : undefined
                            }
                            className="h-7 w-full text-xs"
                            onClick={(e) => {
                              e.stopPropagation();
                              bookVenue(venue.id);
                            }}
                          >
                            Book {venue.code}
                            <ArrowRight className="ml-1 size-3" />
                          </Button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
        </>
      )}
    </div>
  );
}

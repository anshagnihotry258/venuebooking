import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from "@/components/ui/button";
import { BookingDetailDialog } from "@/components/BookingDetailDialog";
import { PurposeBadge } from "@/components/StatusBadge";
import { formatDate, formatRange, todayISO } from "@/lib/campus";
import {
  formatGroupDateLabel,
  groupBookings,
  useBookings,
  venueCodes,
  type BookingRow,
} from "@/lib/data";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({
    meta: [
      { title: "Dashboard — Campus Venue Booking" },
      {
        name: "description",
        content:
          "Your organization's upcoming venue bookings, booking statistics and today's campus schedule.",
      },
      { property: "og:title", content: "Dashboard — Campus Venue Booking" },
      {
        property: "og:description",
        content: "Upcoming bookings, statistics and today's campus schedule.",
      },
    ],
  }),
  component: DashboardPage,
});

function StatCard({ label, value }: { label: string; value: string | number }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-xs tracking-wide text-muted-foreground uppercase">{label}</p>
        <p className="mt-1 text-2xl font-semibold text-foreground">{value}</p>
      </CardContent>
    </Card>
  );
}

function DashboardPage() {
  const { data: session } = useSession();
  const { data: bookings = [] } = useBookings();
  const [detail, setDetail] = useState<BookingRow | null>(null);
  const today = todayISO();
  const isAdmin = session?.isAdmin ?? false;

  const mine = useMemo(
    () =>
      bookings.filter(
        (b) => b.organization_id === session?.organization?.id && b.status === "confirmed",
      ),
    [bookings, session?.organization?.id],
  );

  const upcoming = useMemo(
    () =>
      groupBookings(mine)
        .filter((g) => g.endDate >= today)
        .sort((a, b) => a.startDate.localeCompare(b.startDate))
        .slice(0, 6),
    [mine, today],
  );

  const stats = useMemo(() => {
    const source = isAdmin
      ? bookings.filter((b) => b.status === "confirmed")
      : mine;
    const groupedSource = groupBookings(source);
    const now = new Date();
    const weekEnd = new Date(now);
    weekEnd.setDate(now.getDate() + 7);
    const weekEndISO = weekEnd.toISOString().slice(0, 10);
    const monthPrefix = today.slice(0, 7);
    const counts = new Map<string, number>();

    for (const g of groupedSource) {
      for (const code of g.venueCodes) {
        counts.set(code, (counts.get(code) ?? 0) + 1);
      }
    }

    const mostUsed = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];

    return {
      total: groupedSource.length,
      thisWeek: groupedSource.filter((g) => g.endDate >= today && g.startDate <= weekEndISO).length,
      thisMonth: groupedSource.filter(
        (g) => g.startDate.startsWith(monthPrefix) || g.endDate.startsWith(monthPrefix),
      ).length,
      mostUsed: mostUsed ? `${mostUsed[0]} (${mostUsed[1]})` : "—",
    };
  }, [bookings, isAdmin, mine, today]);

  const todaysCampus = useMemo(
    () => bookings.filter((b) => b.date === today && b.status === "confirmed"),
    [bookings, today],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          {isAdmin
            ? "Administrator dashboard"
            : `Welcome, ${session?.organization?.abbreviation ?? ""}`}
        </h1>
        <p className="text-sm text-muted-foreground">
          {isAdmin
            ? "Campus-wide visibility over every organization's bookings."
            : session?.organization?.name}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label={isAdmin ? "Confirmed bookings" : "Total bookings"}
          value={stats.total}
        />
        <StatCard label="Next 7 days" value={stats.thisWeek} />
        <StatCard label="This month" value={stats.thisMonth} />
        <StatCard label="Most-used venue" value={stats.mostUsed} />
      </div>

      {!isAdmin ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Your upcoming bookings</CardTitle>
          </CardHeader>
          <CardContent className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Date</TableHead>
                  <TableHead>Time</TableHead>
                  <TableHead>Venue(s)</TableHead>
                  <TableHead>Purpose</TableHead>
                  <TableHead className="text-right">Details</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {upcoming.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={5} className="text-muted-foreground">
                      No upcoming bookings.
                    </TableCell>
                  </TableRow>
                ) : (
                  upcoming.map((group) => {
                    const b = group.primary;
                    return (
                      <TableRow key={group.key}>
                        <TableCell className="whitespace-nowrap">
                          {formatGroupDateLabel(group)}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {group.isMultiDay && !group.sameTiming ? (
                            <ul className="space-y-0.5 text-xs">
                              {group.bookings.map((day) => (
                                <li key={day.id}>
                                  <span className="text-muted-foreground">
                                    {formatDate(day.date).split(",")[1]?.trim() ?? day.date}:
                                  </span>{" "}
                                  {formatRange(day.start_time, day.end_time)}
                                </li>
                              ))}
                            </ul>
                          ) : (
                            formatRange(b.start_time, b.end_time)
                          )}
                        </TableCell>
                        <TableCell>{group.venueCodes.join(", ")}</TableCell>
                        <TableCell>
                          <PurposeBadge purpose={b.purpose} />
                        </TableCell>
                        <TableCell className="text-right">
                          <Button size="sm" variant="ghost" onClick={() => setDetail(b)}>
                            View
                          </Button>
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Today across campus</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Org</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Venue(s)</TableHead>
                <TableHead>Purpose</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {todaysCampus.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={4} className="text-muted-foreground">
                    No bookings scheduled today.
                  </TableCell>
                </TableRow>
              ) : (
                todaysCampus.map((b) => (
                  <TableRow key={b.id}>
                    <TableCell className="font-semibold">
                      {b.organizations?.abbreviation}
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {formatRange(b.start_time, b.end_time)}
                    </TableCell>
                    <TableCell>{venueCodes(b).join(", ")}</TableCell>
                    <TableCell>
                      <PurposeBadge purpose={b.purpose} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <BookingDetailDialog
        booking={detail}
        onOpenChange={(o) => !o && setDetail(null)}
      />
    </div>
  );
}

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Ban, CheckCircle2, Loader2, ShieldAlert } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  setOrgBlacklistFn,
  setVenueBookingEnabledFn,
} from "@/lib/booking.functions";
import {
  groupBookings,
  useBookings,
  useEventReports,
  useOrganizations,
  useSanctions,
  useVenues,
} from "@/lib/data";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/club-status")({
  head: () => ({
    meta: [
      { title: "Club Status & Venue Controls — PEC Admin" },
      {
        name: "description",
        content:
          "Admin-only overview of every club's total bookings, sanctions, report status, blacklist state, and venue booking toggles.",
      },
    ],
  }),
  component: ClubStatusPage,
});

function formatCurrency(amount: number) {
  return `₹${amount.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

function ClubStatusPage() {
  const queryClient = useQueryClient();
  const { data: session, isLoading: sessionLoading } = useSession();
  const { data: orgs = [], isLoading: orgsLoading } = useOrganizations();
  const { data: bookings = [] } = useBookings();
  const { data: reports = [] } = useEventReports();
  const { data: sanctions = [] } = useSanctions();
  const { data: venues = [] } = useVenues();
  const setVenueEnabled = useServerFn(setVenueBookingEnabledFn);
  const setBlacklist = useServerFn(setOrgBlacklistFn);

  const [search, setSearch] = useState("");
  const [busyVenueId, setBusyVenueId] = useState<string | null>(null);
  const [busyOrgId, setBusyOrgId] = useState<string | null>(null);

  const rows = useMemo(() => {
    const grouped = groupBookings(bookings);
    const q = search.trim().toLowerCase();

    return orgs
      .filter((o) =>
        !q
          ? true
          : o.abbreviation.toLowerCase().includes(q) ||
            o.name.toLowerCase().includes(q) ||
            o.category.toLowerCase().includes(q),
      )
      .map((org) => {
        const orgGroups = grouped.filter((g) => g.primary.organization_id === org.id);
        const confirmed = orgGroups.filter((g) => g.overallStatus === "confirmed");
        const cancelled = orgGroups.filter((g) => g.overallStatus === "cancelled");
        const workshops = confirmed.filter((g) =>
          g.primary.purpose.toLowerCase().includes("workshop"),
        ).length;
        const eventsDone = confirmed.filter((g) => g.eventDone).length;
        const orgReports = reports.filter((r) => r.organization_id === org.id);
        const pendingReports = orgReports.filter((r) => r.status === "pending").length;
        const approvedReports = orgReports.filter((r) => r.status === "approved").length;
        const orgSanctions = sanctions.filter((s) => s.organization_id === org.id);
        const totalSanctionAmount = orgSanctions.reduce(
          (sum, s) => sum + (Number(s.total_amount) || 0),
          0,
        );

        return {
          org,
          totalBookings: orgGroups.length,
          confirmedCount: confirmed.length,
          cancelledCount: cancelled.length,
          workshops,
          eventsDone,
          pendingReports,
          approvedReports,
          sanctionCount: orgSanctions.length,
          totalSanctionAmount,
        };
      });
  }, [orgs, bookings, reports, sanctions, search]);

  const totals = useMemo(
    () => ({
      totalBookings: rows.reduce((s, r) => s + r.totalBookings, 0),
      totalSanctions: rows.reduce((s, r) => s + r.totalSanctionAmount, 0),
      totalWorkshops: rows.reduce((s, r) => s + r.workshops, 0),
      blacklisted: orgs.filter((o) => o.is_blacklisted).length,
      disabledVenues: venues.filter((v) => v.booking_enabled === false).length,
    }),
    [rows, orgs, venues],
  );

  async function handleToggleVenue(venueId: string, enabled: boolean) {
    setBusyVenueId(venueId);
    try {
      await setVenueEnabled({ data: { venueId, enabled } });
      await queryClient.invalidateQueries({ queryKey: ["venues"] });
      toast.success(enabled ? "Venue booking enabled." : "Venue booking switched OFF.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not toggle venue booking.",
      );
    } finally {
      setBusyVenueId(null);
    }
  }

  async function handleToggleBlacklist(orgId: string, blacklisted: boolean) {
    setBusyOrgId(orgId);
    try {
      await setBlacklist({
        data: {
          organizationId: orgId,
          blacklisted,
          reason: blacklisted ? "Blacklisted from Club Status page" : null,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organizations"] }),
        queryClient.invalidateQueries({ queryKey: ["session"] }),
      ]);
      toast.success(
        blacklisted ? "Club blacklisted." : "Club removed from blacklist.",
      );
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update club status.");
    } finally {
      setBusyOrgId(null);
    }
  }

  if (sessionLoading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (!session?.isAdmin) {
    return (
      <Card>
        <CardContent className="flex items-center gap-3 pt-6 text-sm text-muted-foreground">
          <ShieldAlert className="size-5 shrink-0 text-destructive" />
          <span>This page is strictly restricted to administrator accounts.</span>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">
          Club Status &amp; Venue Controls
        </h1>
        <p className="text-sm text-muted-foreground">
          Admin-only overview of every club’s bookings, workshops, sanction totals, report status,
          and switches to turn venue bookings ON or OFF.
        </p>
      </div>

      {/* Top KPI Summary */}
      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-semibold">{orgs.length}</p>
            <p className="text-xs text-muted-foreground">Total clubs / societies</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-semibold">{totals.totalBookings}</p>
            <p className="text-xs text-muted-foreground">Total events booked</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-semibold">{totals.totalWorkshops}</p>
            <p className="text-xs text-muted-foreground">Workshops</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-semibold">{formatCurrency(totals.totalSanctions)}</p>
            <p className="text-xs text-muted-foreground">Total sanction amount</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="pt-6">
            <p className="text-2xl font-semibold">
              {totals.blacklisted} / {totals.disabledVenues}
            </p>
            <p className="text-xs text-muted-foreground">Blacklisted / Closed venues</p>
          </CardContent>
        </Card>
      </div>

      {/* Venue Booking On/Off Toggles */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Venue Booking Switches</CardTitle>
          <CardDescription>
            Turn booking OFF for any room under maintenance, exams, or reserved events. Clubs
            won’t be able to book disabled rooms (Admin can still override).
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-2.5 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
            {venues.map((venue) => {
              const enabled = venue.booking_enabled !== false;
              const isBusy = busyVenueId === venue.id;
              return (
                <div
                  key={venue.id}
                  className="flex items-center justify-between gap-2 rounded-md border border-border bg-card px-3 py-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold">{venue.code}</p>
                    <p className="truncate text-xs text-muted-foreground">{venue.label}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    {isBusy ? (
                      <Loader2 className="size-3.5 animate-spin text-muted-foreground" />
                    ) : (
                      <span
                        className={`text-[11px] font-medium ${
                          enabled ? "text-success" : "text-destructive"
                        }`}
                      >
                        {enabled ? "ON" : "OFF"}
                      </span>
                    )}
                    <Switch
                      checked={enabled}
                      disabled={isBusy}
                      aria-label={`Toggle booking for ${venue.code}`}
                      onCheckedChange={(checked) => handleToggleVenue(venue.id, checked)}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Club Status Table */}
      <Card>
        <CardHeader className="gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="text-base">Club &amp; Society Summary</CardTitle>
            <CardDescription>
              Booking counts, workshops, sanctions saved, report approvals, and access status.
            </CardDescription>
          </div>
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search club or society…"
            className="w-full sm:w-64"
          />
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Club</TableHead>
                  <TableHead>Category</TableHead>
                  <TableHead className="text-center">Bookings</TableHead>
                  <TableHead className="text-center">Workshops</TableHead>
                  <TableHead className="text-center">Done</TableHead>
                  <TableHead className="text-center">Cancelled</TableHead>
                  <TableHead className="text-center">Reports (Pend/Appr)</TableHead>
                  <TableHead className="text-right">Sanctions</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {orgsLoading ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-muted-foreground">
                      Loading clubs…
                    </TableCell>
                  </TableRow>
                ) : rows.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={10} className="text-muted-foreground">
                      No matching organizations.
                    </TableCell>
                  </TableRow>
                ) : (
                  rows.map((row) => (
                    <TableRow key={row.org.id}>
                      <TableCell>
                        <p className="font-semibold">{row.org.abbreviation}</p>
                        <p className="max-w-[200px] truncate text-xs text-muted-foreground">
                          {row.org.name}
                        </p>
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline" className="capitalize">
                          {row.org.category}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-center font-medium">
                        {row.totalBookings}
                      </TableCell>
                      <TableCell className="text-center">{row.workshops}</TableCell>
                      <TableCell className="text-center">{row.eventsDone}</TableCell>
                      <TableCell className="text-center">{row.cancelledCount}</TableCell>
                      <TableCell className="text-center whitespace-nowrap">
                        <span className="text-amber-600 dark:text-amber-400 font-medium">
                          {row.pendingReports}
                        </span>{" "}
                        /{" "}
                        <span className="text-success font-medium">
                          {row.approvedReports}
                        </span>
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <p className="font-medium">
                          {formatCurrency(row.totalSanctionAmount)}
                        </p>
                        <p className="text-[11px] text-muted-foreground">
                          {row.sanctionCount} form{row.sanctionCount === 1 ? "" : "s"}
                        </p>
                      </TableCell>
                      <TableCell>
                        {row.org.is_blacklisted ? (
                          <Badge variant="destructive" className="gap-1">
                            <Ban className="size-3" /> Blacklisted
                          </Badge>
                        ) : (
                          <Badge
                            variant="outline"
                            className="gap-1 border-success/40 bg-success/10 text-success"
                          >
                            <CheckCircle2 className="size-3" /> Active
                          </Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant={row.org.is_blacklisted ? "outline" : "destructive"}
                          disabled={busyOrgId === row.org.id}
                          onClick={() =>
                            handleToggleBlacklist(row.org.id, !row.org.is_blacklisted)
                          }
                        >
                          {row.org.is_blacklisted ? "Unblacklist" : "Blacklist"}
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

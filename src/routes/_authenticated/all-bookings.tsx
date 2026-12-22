import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { Ban, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { AdminReportsTable } from "@/components/AdminReportsTable";
import { BookingsManager } from "@/components/BookingsManager";
import { BookingForm } from "@/components/BookingForm";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { todayISO } from "@/lib/campus";
import {
  setOrgBlacklistFn,
  setVenueBookingEnabledFn,
} from "@/lib/booking.functions";
import {
  groupBookings,
  useBookings,
  useEventReports,
  useOrganizations,
  useVenues,
} from "@/lib/data";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/all-bookings")({
  head: () => ({
    meta: [
      { title: "Admin Console — PEC Venue Booking" },
      {
        name: "description",
        content:
          "Administrator console for PEC Chandigarh: view every club booking, approve post-event reports and cancellations, and manage blacklisted clubs.",
      },
      { property: "og:title", content: "Admin Console — PEC Venue Booking" },
      {
        property: "og:description",
        content:
          "Cross-organization booking, report approval, and blacklist control for the Dean of Student Affairs office.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AdminConsolePage,
});

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <Card>
      <CardContent className="pt-6">
        <p className="text-2xl font-semibold">{value}</p>
        <p className="text-xs text-muted-foreground">{label}</p>
      </CardContent>
    </Card>
  );
}

function AdminConsolePage() {
  const queryClient = useQueryClient();
  const { data: session, isLoading } = useSession();
  const { data: bookings = [] } = useBookings();
  const { data: reports = [] } = useEventReports();
  const { data: orgs = [] } = useOrganizations();
  const { data: venues = [] } = useVenues();
  const setBlacklist = useServerFn(setOrgBlacklistFn);
  const setVenueEnabled = useServerFn(setVenueBookingEnabledFn);

  const [newFor, setNewFor] = useState<string>("");
  const [open, setOpen] = useState(false);

  const [blacklistOrgId, setBlacklistOrgId] = useState<string>("");
  const [blacklistReason, setBlacklistReason] = useState<string>("");
  const [savingBlacklist, setSavingBlacklist] = useState(false);
  const [busyVenueId, setBusyVenueId] = useState<string | null>(null);

  const today = todayISO();
  const stats = useMemo(() => {
    const grouped = groupBookings(bookings);
    const confirmed = grouped.filter((g) => g.overallStatus === "confirmed");
    return {
      total: confirmed.length,
      upcoming: confirmed.filter((g) => g.endDate >= today).length,
      cancelled: grouped.length - confirmed.length,
      done: confirmed.filter((g) => g.eventDone).length,
      pendingPermission: confirmed.filter((g) => !g.permissionSigned).length,
      pendingReports: reports.filter((r) => r.status === "pending").length,
      clubs: new Set(confirmed.map((g) => g.primary.organization_id)).size,
      blacklisted: orgs.filter((o) => o.is_blacklisted).length,
    };
  }, [bookings, reports, orgs, today]);

  const selectedBlacklistOrg = orgs.find((o) => o.id === blacklistOrgId);
  const blacklistedOrgs = orgs.filter((o) => o.is_blacklisted);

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

  async function handleToggleBlacklist(orgId: string, blacklisted: boolean, reason?: string) {
    if (!orgId) return;
    setSavingBlacklist(true);
    try {
      await setBlacklist({
        data: {
          organizationId: orgId,
          blacklisted,
          reason: blacklisted ? (reason?.trim() || null) : null,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["organizations"] }),
        queryClient.invalidateQueries({ queryKey: ["session"] }),
      ]);
      toast.success(
        blacklisted
          ? "Club blacklisted from getting venue permissions."
          : "Club removed from blacklist.",
      );
      setBlacklistReason("");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update blacklist status.");
    } finally {
      setSavingBlacklist(false);
    }
  }

  if (isLoading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (!session?.isAdmin) {
    return (
      <Card>
        <CardContent className="pt-6 text-sm text-muted-foreground">
          This view is restricted to administrator accounts.
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin console</h1>
          <p className="text-sm text-muted-foreground">
            Manage every club and society booking on campus, review post-event reports &amp;
            cancellations, and manage blacklisted clubs.
          </p>
        </div>
        <Button
          onClick={() => {
            setNewFor(orgs[0]?.id ?? "");
            setOpen(true);
          }}
        >
          Book for a club
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-8">
        <Stat label="Confirmed bookings" value={stats.total} />
        <Stat label="Upcoming" value={stats.upcoming} />
        <Stat label="Cancelled" value={stats.cancelled} />
        <Stat label="Pending reports" value={stats.pendingReports} />
        <Stat label="Events marked done" value={stats.done} />
        <Stat label="Permission pending" value={stats.pendingPermission} />
        <Stat label="Active clubs" value={stats.clubs} />
        <Stat label="Blacklisted" value={stats.blacklisted} />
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

      {/* Blacklist management dropdown */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <Ban className="size-4 text-destructive" /> Blacklist Club from Permissions
          </CardTitle>
          <CardDescription>
            Blacklisted clubs cannot create new venue bookings and will see a notice on their
            portal to contact Admin - Ansh (7259490848).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid gap-3 md:grid-cols-[1fr_1fr_auto] md:items-end">
            <div className="space-y-1.5">
              <Label htmlFor="blacklist-org">Select Club / Society</Label>
              <Select value={blacklistOrgId} onValueChange={setBlacklistOrgId}>
                <SelectTrigger id="blacklist-org">
                  <SelectValue placeholder="Choose a club or society..." />
                </SelectTrigger>
                <SelectContent className="max-h-72">
                  {orgs.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.abbreviation} — {o.name}
                      {o.is_blacklisted ? " (Blacklisted)" : ""}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="blacklist-reason">Reason (optional)</Label>
              <Input
                id="blacklist-reason"
                placeholder="e.g., Repeated venue misuse or pending dues"
                value={blacklistReason}
                onChange={(e) => setBlacklistReason(e.target.value)}
                disabled={!blacklistOrgId || Boolean(selectedBlacklistOrg?.is_blacklisted)}
              />
            </div>

            {selectedBlacklistOrg?.is_blacklisted ? (
              <Button
                variant="outline"
                disabled={savingBlacklist}
                onClick={() => handleToggleBlacklist(selectedBlacklistOrg.id, false)}
              >
                {savingBlacklist ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-2 size-4 text-success" />
                )}
                Remove Blacklist
              </Button>
            ) : (
              <Button
                variant="destructive"
                disabled={!blacklistOrgId || savingBlacklist}
                onClick={() => handleToggleBlacklist(blacklistOrgId, true, blacklistReason)}
              >
                {savingBlacklist ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Ban className="mr-2 size-4" />
                )}
                Blacklist Club
              </Button>
            )}
          </div>

          {blacklistedOrgs.length > 0 ? (
            <div className="space-y-2 border-t border-border pt-3">
              <p className="text-xs font-medium text-muted-foreground uppercase">
                Currently Blacklisted ({blacklistedOrgs.length})
              </p>
              <div className="flex flex-wrap gap-2">
                {blacklistedOrgs.map((o) => (
                  <Badge
                    key={o.id}
                    variant="destructive"
                    className="flex items-center gap-2 py-1 pl-2.5 pr-1.5"
                  >
                    <span>
                      {o.abbreviation}
                      {o.blacklist_reason ? ` — ${o.blacklist_reason}` : ""}
                    </span>
                    <button
                      type="button"
                      className="rounded bg-background/20 px-1.5 py-0.5 text-[10px] hover:bg-background/30"
                      onClick={() => handleToggleBlacklist(o.id, false)}
                      disabled={savingBlacklist}
                    >
                      Unblacklist
                    </button>
                  </Badge>
                ))}
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Tabs defaultValue="bookings" className="space-y-4">
        <TabsList>
          <TabsTrigger value="bookings">All Bookings</TabsTrigger>
          <TabsTrigger value="reports">
            Reports &amp; Approvals
            {stats.pendingReports > 0 ? ` (${stats.pendingReports})` : ""}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="bookings">
          <BookingsManager scope="all" />
        </TabsContent>

        <TabsContent value="reports">
          <AdminReportsTable />
        </TabsContent>
      </Tabs>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>New booking on behalf of a club</DialogTitle>
          </DialogHeader>
          <div className="space-y-4">
            <div className="space-y-1">
              <p className="text-sm font-medium">Organization</p>
              <Select value={newFor} onValueChange={setNewFor}>
                <SelectTrigger>
                  <SelectValue placeholder="Select organization" />
                </SelectTrigger>
                <SelectContent>
                  {orgs.map((o) => (
                    <SelectItem key={o.id} value={o.id}>
                      {o.abbreviation} — {o.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            {newFor ? (
              <BookingForm
                embedded
                key={newFor}
                organizationId={newFor}
                submitLabel="Create booking"
                onSuccess={() => setOpen(false)}
              />
            ) : null}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

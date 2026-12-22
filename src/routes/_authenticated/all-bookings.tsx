import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";

import { AdminReportsTable } from "@/components/AdminReportsTable";
import { BookingsManager } from "@/components/BookingsManager";
import { BookingForm } from "@/components/BookingForm";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { todayISO } from "@/lib/campus";
import { groupBookings, useBookings, useEventReports, useOrganizations } from "@/lib/data";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/all-bookings")({
  head: () => ({
    meta: [
      { title: "Admin Console — PEC Venue Booking" },
      {
        name: "description",
        content:
          "Administrator console for PEC Chandigarh: view every club booking, approve post-event reports and cancellations, and manage reservations.",
      },
      { property: "og:title", content: "Admin Console — PEC Venue Booking" },
      {
        property: "og:description",
        content:
          "Cross-organization booking and report approval control for the Dean of Student Affairs office.",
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
  const { data: session, isLoading } = useSession();
  const { data: bookings = [] } = useBookings();
  const { data: reports = [] } = useEventReports();
  const { data: orgs = [] } = useOrganizations();
  const [newFor, setNewFor] = useState<string>("");
  const [open, setOpen] = useState(false);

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
    };
  }, [bookings, reports, today]);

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
            cancellations, and approve clubs to unlock their next venue booking.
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

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 lg:grid-cols-7">
        <Stat label="Confirmed bookings" value={stats.total} />
        <Stat label="Upcoming" value={stats.upcoming} />
        <Stat label="Cancelled" value={stats.cancelled} />
        <Stat label="Pending reports" value={stats.pendingReports} />
        <Stat label="Events marked done" value={stats.done} />
        <Stat label="Permission pending" value={stats.pendingPermission} />
        <Stat label="Active clubs" value={stats.clubs} />
      </div>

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

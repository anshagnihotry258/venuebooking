import { createFileRoute, Navigate } from "@tanstack/react-router";

import { AdminReportsTable } from "@/components/AdminReportsTable";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Event Reports — PEC Chandigarh Venue Booking" },
      {
        name: "description",
        content:
          "Review submitted post-event reports and event cancellations for PEC Chandigarh venue bookings.",
      },
      { property: "og:title", content: "Event Reports — PEC Chandigarh" },
      {
        property: "og:description",
        content: "Post-event reports, cancellation verification, and admin approvals.",
      },
    ],
  }),
  component: ReportsPage,
});

function ReportsPage() {
  const { data: session, isLoading: sessionLoading } = useSession();

  if (sessionLoading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  // Clubs now submit and track reports from their Account page.
  if (!session?.isAdmin) {
    return <Navigate to="/account" replace />;
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Reports &amp; Approvals</h1>
        <p className="text-sm text-muted-foreground">
          Review submitted post-event reports (PDF, images, 100+ word description, POCs, video
          link) and event cancellations. Approving unlocks the club’s next venue booking.
        </p>
      </div>
      <AdminReportsTable />
    </div>
  );
}

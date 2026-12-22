import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { FileText, ShieldAlert, XCircle } from "lucide-react";

import { BookingForm } from "@/components/BookingForm";
import { EventCancelDialog } from "@/components/EventCancelDialog";
import { EventReportDialog } from "@/components/EventReportDialog";
import { ReportReviewDialog } from "@/components/ReportReviewDialog";
import { ReportStatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { formatDate, formatRange } from "@/lib/campus";
import {
  findBlockingBooking,
  useBookings,
  useEventReports,
  useOrganizations,
  venueCodes,
} from "@/lib/data";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/book")({
  head: () => ({
    meta: [
      { title: "Book a Venue — Campus Venue Booking" },
      {
        name: "description",
        content:
          "Request lecture halls, tutorial rooms or the auditorium. Every request is clash-checked before it is confirmed.",
      },
      { property: "og:title", content: "Book a Venue — Campus Venue Booking" },
      {
        property: "og:description",
        content: "Request campus venues with automatic clash detection.",
      },
    ],
  }),
  component: BookPage,
});

function BookPage() {
  const { data: session } = useSession();
  const { data: orgs = [] } = useOrganizations();
  const { data: bookings = [] } = useBookings();
  const { data: reports = [] } = useEventReports();
  const [adminOrg, setAdminOrg] = useState<string>("");
  const [reportOpen, setReportOpen] = useState(false);
  const [cancelOpen, setCancelOpen] = useState(false);
  const [viewOpen, setViewOpen] = useState(false);

  const organizationId = session?.isAdmin ? adminOrg : (session?.organization?.id ?? "");
  const blocking = useMemo(
    () =>
      session?.isAdmin
        ? null
        : findBlockingBooking(session?.organization?.id, bookings, reports),
    [session?.isAdmin, session?.organization?.id, bookings, reports],
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Book a venue</h1>
        <p className="text-sm text-muted-foreground">
          Times are free-form — any hour of the day, including early morning and late
          night, may be requested.
        </p>
      </div>

      {session?.isAdmin ? (
        <Card>
          <CardContent className="space-y-2 pt-6">
            <Label htmlFor="adminOrg">Book on behalf of</Label>
            <Select value={adminOrg} onValueChange={setAdminOrg}>
              <SelectTrigger id="adminOrg" className="w-full sm:w-[280px]">
                <SelectValue placeholder="Select an organization" />
              </SelectTrigger>
              <SelectContent>
                {orgs.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.abbreviation} — {o.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </CardContent>
        </Card>
      ) : null}

      {!session?.isAdmin && blocking ? (
        <>
          <Card className="border-destructive/40">
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <CardTitle className="flex items-center gap-2 text-base text-destructive">
                  <ShieldAlert className="size-5 shrink-0" />
                  New Booking Locked Pending Report Approval
                </CardTitle>
                <ReportStatusBadge
                  status={blocking.report?.status ?? "missing"}
                  submissionType={blocking.report?.submission_type}
                />
              </div>
              <CardDescription>
                {blocking.report?.status === "pending"
                  ? "Your submission is waiting for admin approval. You can book another venue once the admin approves it."
                  : blocking.report?.status === "rejected"
                    ? "Your previous report was rejected by the admin. Edit and resubmit it to unlock bookings."
                    : "You must submit the post-event report (or mark “event cancelled”) for your previous booking and receive admin approval before booking another venue."}
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="rounded-md border border-border bg-muted/40 p-4 text-sm">
                <p className="font-semibold break-words">{blocking.booking.purpose}</p>
                <p className="mt-1 text-xs text-muted-foreground">
                  {formatDate(blocking.booking.date)} ·{" "}
                  {formatRange(blocking.booking.start_time, blocking.booking.end_time)} ·{" "}
                  {venueCodes(blocking.booking).join(", ")}
                </p>
              </div>

              {blocking.report?.status === "rejected" && blocking.report.admin_notes ? (
                <Alert variant="destructive">
                  <AlertTitle>Admin Remarks</AlertTitle>
                  <AlertDescription className="whitespace-pre-wrap break-words">
                    {blocking.report.admin_notes}
                  </AlertDescription>
                </Alert>
              ) : null}

              <div className="flex flex-wrap gap-3">
                {blocking.report?.submission_type === "cancellation" &&
                blocking.report.status === "pending" ? (
                  <Button variant="outline" onClick={() => setViewOpen(true)}>
                    View Pending Cancellation
                  </Button>
                ) : (
                  <Button onClick={() => setReportOpen(true)}>
                    <FileText className="mr-2 size-4" />
                    {blocking.report?.status === "rejected"
                      ? "Edit & Resubmit Report"
                      : blocking.report?.status === "pending"
                        ? "Update Submitted Report"
                        : "Submit Event Report"}
                  </Button>
                )}

                {blocking.report?.status !== "pending" ? (
                  <Button variant="destructive" onClick={() => setCancelOpen(true)}>
                    <XCircle className="mr-2 size-4" />
                    Event Cancelled
                  </Button>
                ) : null}

                {blocking.report ? (
                  <Button variant="outline" onClick={() => setViewOpen(true)}>
                    View Submission
                  </Button>
                ) : null}
              </div>
            </CardContent>
          </Card>

          <EventReportDialog
            booking={blocking.booking}
            existingReport={blocking.report}
            open={reportOpen}
            onOpenChange={setReportOpen}
          />
          <EventCancelDialog
            booking={blocking.booking}
            open={cancelOpen}
            onOpenChange={setCancelOpen}
          />
          <ReportReviewDialog
            report={blocking.report ?? null}
            open={viewOpen}
            onOpenChange={setViewOpen}
          />
        </>
      ) : organizationId ? (
        <BookingForm organizationId={organizationId} />
      ) : (
        <Card>
          <CardContent className="pt-6 text-sm text-muted-foreground">
            Select an organization above to create a booking.
          </CardContent>
        </Card>
      )}
    </div>
  );
}

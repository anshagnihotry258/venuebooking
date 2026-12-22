import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { CheckCircle2, FileText, XCircle } from "lucide-react";
import { toast } from "sonner";

import { AdminReportsTable } from "@/components/AdminReportsTable";
import { EventCancelDialog } from "@/components/EventCancelDialog";
import { EventReportDialog } from "@/components/EventReportDialog";
import { ReportReviewDialog } from "@/components/ReportReviewDialog";
import { ReportStatusBadge } from "@/components/StatusBadge";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { ADMIN_CONTACT_TEXT, countWords, formatDate, formatRange } from "@/lib/campus";
import { setBookingFlagsFn } from "@/lib/booking.functions";
import {
  findBlockingBooking,
  formatGroupDateLabel,
  groupBookings,
  reportForBooking,
  siblingBookings,
  useBookings,
  useEventReports,
  venueCodes,
  type BookingRow,
  type EventReportRow,
} from "@/lib/data";
import { useSession } from "@/lib/session";

export const Route = createFileRoute("/_authenticated/reports")({
  head: () => ({
    meta: [
      { title: "Event Reports — PEC Chandigarh Venue Booking" },
      {
        name: "description",
        content:
          "Submit mandatory post-event reports or event cancellations and track admin approval status.",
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
  const { data: bookings = [], isLoading: bookingsLoading } = useBookings();
  const { data: reports = [], isLoading: reportsLoading } = useEventReports();
  const queryClient = useQueryClient();
  const setFlags = useServerFn(setBookingFlagsFn);

  const [reportTarget, setReportTarget] = useState<{
    booking: BookingRow;
    report?: EventReportRow | undefined;
  } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRow | null>(null);
  const [viewing, setViewing] = useState<EventReportRow | null>(null);

  const blocking = useMemo(
    () =>
      session?.isAdmin
        ? null
        : findBlockingBooking(session?.organization?.id, bookings, reports),
    [session?.isAdmin, session?.organization?.id, bookings, reports],
  );

  const myReports = useMemo(
    () => reports.filter((r) => r.organization_id === session?.organization?.id),
    [reports, session?.organization?.id],
  );

  const myRequiredBookings = useMemo(() => {
    const filtered = bookings.filter(
      (b) => b.organization_id === session?.organization?.id && b.requires_report,
    );
    return groupBookings(filtered).sort((a, b) => b.startDate.localeCompare(a.startDate));
  }, [bookings, session?.organization?.id]);

  async function handleEventDone(bookingId: string, checked: boolean) {
    try {
      await setFlags({ data: { bookingId, eventDone: checked } });
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not update Event done.");
    }
  }

  const blockingDays = blocking ? siblingBookings(blocking.booking, bookings) : [];
  const blockingEventDone =
    blockingDays.length > 0 && blockingDays.every((d) => d.event_done);
  const blockingPermSigned =
    blockingDays.length > 0 && blockingDays.every((d) => d.permission_signed);
  const blockingChecksReady = blockingEventDone && blockingPermSigned;

  if (sessionLoading) {
    return <p className="text-sm text-muted-foreground">Loading…</p>;
  }

  if (session?.isAdmin) {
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

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Event Reports</h1>
        <p className="text-sm text-muted-foreground">
          After each booking, submit a post-event report (100+ words, PDF with images, POCs) or
          confirm “event cancelled”. Once the admin approves it, your next venue booking is
          unlocked.
        </p>
      </div>

      {/* Current Clearance Card */}
      {blocking ? (
        <Card className="border-warning/60">
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base">Action Required to Unlock Next Booking</CardTitle>
              <ReportStatusBadge
                status={blocking.report?.status ?? "missing"}
                submissionType={blocking.report?.submission_type}
              />
            </div>
            <CardDescription>
              {blocking.booking.purpose} · {formatDate(blocking.booking.date)} ·{" "}
              {formatRange(blocking.booking.start_time, blocking.booking.end_time)} ·{" "}
              {venueCodes(blocking.booking).join(", ")}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap items-center gap-6 rounded-md border border-border bg-muted/40 p-3 text-sm">
              <label className="flex cursor-pointer items-center gap-2 font-medium">
                <Checkbox
                  checked={blockingEventDone}
                  disabled={blocking.booking.status !== "confirmed"}
                  onCheckedChange={(v) => handleEventDone(blocking.booking.id, v === true)}
                />
                Event done (Club)
              </label>
              <label className="flex items-center gap-2 font-medium text-muted-foreground">
                <Checkbox checked={blockingPermSigned} disabled />
                Permission signed (Admin only)
              </label>
            </div>

            {!blockingChecksReady && blocking.report?.status !== "pending" ? (
              <Alert>
                <AlertTitle>Both checkmarks required</AlertTitle>
                <AlertDescription>
                  Mark <strong>Event done</strong> above and wait for the Admin to mark{" "}
                  <strong>Permission signed</strong> before submitting your report.{" "}
                  {ADMIN_CONTACT_TEXT}.
                </AlertDescription>
              </Alert>
            ) : null}

            {blocking.report?.status === "rejected" && blocking.report.admin_notes ? (
              <Alert variant="destructive">
                <AlertTitle>Admin requested changes</AlertTitle>
                <AlertDescription className="whitespace-pre-wrap break-words">
                  {blocking.report.admin_notes}
                </AlertDescription>
              </Alert>
            ) : null}

            <div className="flex flex-wrap gap-3">
              {blocking.report?.submission_type === "cancellation" &&
              blocking.report.status === "pending" ? (
                <Button variant="outline" onClick={() => setViewing(blocking.report ?? null)}>
                  View Pending Cancellation
                </Button>
              ) : (
                <Button
                  disabled={!blockingChecksReady}
                  onClick={() =>
                    setReportTarget({
                      booking: blocking.booking,
                      report: blocking.report,
                    })
                  }
                >
                  <FileText className="mr-2 size-4" />
                  {blocking.report?.status === "rejected"
                    ? "Edit & Resubmit Report"
                    : blocking.report?.status === "pending"
                      ? "Update Submitted Report"
                      : "Submit Event Report"}
                </Button>
              )}

              {blocking.report?.status !== "pending" ? (
                <Button
                  variant="destructive"
                  onClick={() => setCancelTarget(blocking.booking)}
                >
                  <XCircle className="mr-2 size-4" />
                  Event Cancelled
                </Button>
              ) : null}

              {blocking.report ? (
                <Button variant="outline" onClick={() => setViewing(blocking.report ?? null)}>
                  View Submission
                </Button>
              ) : null}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-success/40 bg-success/5">
          <CardContent className="flex flex-wrap items-center justify-between gap-4 pt-6">
            <div className="flex items-center gap-3">
              <CheckCircle2 className="size-6 shrink-0 text-success" />
              <div>
                <p className="font-semibold text-foreground">All Clear — Ready to Book</p>
                <p className="text-sm text-muted-foreground">
                  You have no pending event reports or cancellations blocking new bookings.
                </p>
              </div>
            </div>
            <Button asChild>
              <Link to="/book">Book a Venue</Link>
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Bookings requiring reports */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Bookings Covered by Report Policy</CardTitle>
          <CardDescription>
            Every booking made after the report policy started requires an approved report or
            approved cancellation.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Event Name</TableHead>
                  <TableHead>Date</TableHead>
                  <TableHead>Venue(s)</TableHead>
                  <TableHead>Type</TableHead>
                  <TableHead>Report Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {bookingsLoading || reportsLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      Loading…
                    </TableCell>
                  </TableRow>
                ) : myRequiredBookings.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      No bookings requiring a report yet.
                    </TableCell>
                  </TableRow>
                ) : (
                  myRequiredBookings.map((group) => {
                    const b = group.primary;
                    const rep = reportForBooking(b, myReports);
                    return (
                      <TableRow key={group.key}>
                        <TableCell className="max-w-[240px] truncate font-medium" title={b.purpose}>
                          {b.purpose}
                        </TableCell>
                        <TableCell className="whitespace-nowrap">
                          {formatGroupDateLabel(group)}
                        </TableCell>
                        <TableCell>{group.venueCodes.join(", ")}</TableCell>
                        <TableCell>
                          {rep ? (
                            <Badge variant="outline">
                              {rep.submission_type === "cancellation"
                                ? "Event Cancelled"
                                : "Event Report"}
                            </Badge>
                          ) : (
                            <span className="text-xs text-muted-foreground">—</span>
                          )}
                        </TableCell>
                        <TableCell>
                          <ReportStatusBadge
                            status={rep?.status ?? "missing"}
                            submissionType={rep?.submission_type}
                          />
                        </TableCell>
                        <TableCell className="space-x-1 text-right whitespace-nowrap">
                          {rep ? (
                            <Button size="sm" variant="ghost" onClick={() => setViewing(rep)}>
                              View
                            </Button>
                          ) : null}
                          {rep?.status !== "approved" &&
                          !(rep?.submission_type === "cancellation" && rep.status === "pending") ? (
                            <Button
                              size="sm"
                              variant={rep?.status === "rejected" ? "default" : "outline"}
                              disabled={!(group.eventDone && group.permissionSigned)}
                              title={
                                !(group.eventDone && group.permissionSigned)
                                  ? "Both Event done (club) and Permission signed (admin) must be checked first."
                                  : undefined
                              }
                              onClick={() => setReportTarget({ booking: b, report: rep })}
                            >
                              {rep?.status === "rejected"
                                ? "Resubmit"
                                : rep
                                  ? "Edit"
                                  : "Submit Report"}
                            </Button>
                          ) : null}
                          {!rep && group.overallStatus === "confirmed" ? (
                            <Button
                              size="sm"
                              variant="destructive"
                              onClick={() => setCancelTarget(b)}
                            >
                              Event Cancelled
                            </Button>
                          ) : null}
                        </TableCell>
                      </TableRow>
                    );
                  })
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      {/* Submitted Reports History */}
      {myReports.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Submission History</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Event Name</TableHead>
                    <TableHead>Type</TableHead>
                    <TableHead>Details</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead>Admin Remarks</TableHead>
                    <TableHead className="text-right">View</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {myReports.map((r) => (
                    <TableRow key={r.id}>
                      <TableCell className="max-w-[220px] truncate font-medium" title={r.event_name}>
                        {r.event_name}
                      </TableCell>
                      <TableCell>
                        <Badge variant="outline">
                          {r.submission_type === "cancellation" ? "Cancellation" : "Report"}
                        </Badge>
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                        {r.submission_type === "cancellation"
                          ? "“event cancelled”"
                          : `${countWords(r.description)} words · ${r.image_paths.length} img${r.image_paths.length === 1 ? "" : "s"}`}
                      </TableCell>
                      <TableCell>
                        <ReportStatusBadge
                          status={r.status}
                          submissionType={r.submission_type}
                        />
                      </TableCell>
                      <TableCell className="max-w-[240px] truncate text-xs text-muted-foreground">
                        {r.admin_notes ?? "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" onClick={() => setViewing(r)}>
                          Open
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <EventReportDialog
        booking={reportTarget?.booking ?? null}
        existingReport={reportTarget?.report}
        open={Boolean(reportTarget)}
        onOpenChange={(o) => !o && setReportTarget(null)}
      />

      <EventCancelDialog
        booking={cancelTarget}
        open={Boolean(cancelTarget)}
        onOpenChange={(o) => !o && setCancelTarget(null)}
      />

      <ReportReviewDialog
        report={viewing}
        open={Boolean(viewing)}
        onOpenChange={(o) => !o && setViewing(null)}
      />
    </div>
  );
}

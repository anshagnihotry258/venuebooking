import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Checkbox } from "@/components/ui/checkbox";
import { BookingDetailDialog } from "@/components/BookingDetailDialog";
import { BookingForm } from "@/components/BookingForm";
import { EventCancelDialog } from "@/components/EventCancelDialog";
import { EventReportDialog } from "@/components/EventReportDialog";
import { ReportReviewDialog } from "@/components/ReportReviewDialog";
import { PurposeBadge, ReportStatusBadge, StatusBadge } from "@/components/StatusBadge";
import { formatDate, formatRange, todayISO, toHHMM } from "@/lib/campus";
import {
  formatGroupDateLabel,
  groupBookings,
  reportForBooking,
  useBookings,
  useEventReports,
  useOrganizations,
  type BookingGroup,
  type BookingRow,
  type EventReportRow,
} from "@/lib/data";
import {
  cancelBookingFn,
  deleteBookingFn,
  restoreBookingFn,
  setBookingFlagsFn,
} from "@/lib/booking.functions";

export function BookingsManager({
  scope,
  organizationId,
}: {
  scope: "own" | "all";
  organizationId?: string | null;
}) {
  const { data: bookings = [], isLoading } = useBookings();
  const { data: reports = [] } = useEventReports();
  const { data: orgs = [] } = useOrganizations();
  const queryClient = useQueryClient();
  const cancel = useServerFn(cancelBookingFn);
  const setFlags = useServerFn(setBookingFlagsFn);
  const restore = useServerFn(restoreBookingFn);
  const remove = useServerFn(deleteBookingFn);

  const [tab, setTab] = useState<"upcoming" | "past">("upcoming");
  const [orgFilter, setOrgFilter] = useState<string>("all");
  const [detail, setDetail] = useState<BookingRow | null>(null);
  const [editing, setEditing] = useState<BookingRow | null>(null);
  const [reportTarget, setReportTarget] = useState<{
    booking: BookingRow;
    report?: EventReportRow | undefined;
  } | null>(null);
  const [cancelTarget, setCancelTarget] = useState<BookingRow | null>(null);
  const [viewingReport, setViewingReport] = useState<EventReportRow | null>(null);

  const today = todayISO();

  const rows = useMemo((): BookingGroup[] => {
    const filtered = bookings
      .filter((b) =>
        scope === "own" ? b.organization_id === organizationId : true,
      )
      .filter((b) =>
        orgFilter === "all" ? true : b.organization_id === orgFilter,
      );

    // Group bookings booked together (shared booking_group_id) into 1 event
    const grouped = groupBookings(filtered).filter((group) =>
      tab === "upcoming" ? group.endDate >= today : group.endDate < today,
    );

    return grouped.sort((a, b) =>
      tab === "upcoming"
        ? `${a.startDate}${a.primary.start_time}`.localeCompare(
            `${b.startDate}${b.primary.start_time}`,
          )
        : `${b.endDate}${b.primary.start_time}`.localeCompare(
            `${a.endDate}${a.primary.start_time}`,
          ),
    );
  }, [bookings, scope, organizationId, orgFilter, tab, today]);

  async function handleCancel(group: BookingGroup) {
    const label = group.isMultiDay
      ? `Cancel all ${group.bookings.length} days of this booking? The venue(s) will be freed immediately.`
      : `Cancel this booking? The venue will be freed immediately.`;
    if (!window.confirm(label)) {
      return;
    }

    try {
      for (const b of group.bookings) {
        if (b.status === "confirmed") {
          await cancel({ data: { bookingId: b.id } });
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast.success(
        group.isMultiDay
          ? "Event bookings cancelled — venues are now free."
          : "Booking cancelled — venue is now free.",
      );
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not cancel booking.",
      );
    }
  }

  async function handleRestore(group: BookingGroup) {
    try {
      for (const b of group.bookings) {
        if (b.status !== "cancelled") continue;
        const result = await restore({ data: { bookingId: b.id } });

        if (!result.ok) {
          const list = (result.conflicts ?? [])
            .map(
              (c) =>
                `${c.venue_code} — ${c.org_abbr} ${c.start_time}–${c.end_time}`,
            )
            .join("; ");

          toast.error(`Cannot restore (${formatDate(b.date)}): slot already taken (${list})`);
          await queryClient.invalidateQueries({ queryKey: ["bookings"] });
          return;
        }
      }

      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast.success("Booking restored — it is confirmed again.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not restore booking.",
      );
    }
  }

  async function handleDelete(group: BookingGroup) {
    const label = group.isMultiDay
      ? `Delete all ${group.bookings.length} days of this event permanently? This cannot be undone.`
      : "Delete this booking permanently? This cannot be undone.";
    if (!window.confirm(label)) {
      return;
    }

    try {
      for (const b of group.bookings) {
        await remove({ data: { bookingId: b.id } });
      }
      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast.success("Booking deleted.");
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not delete booking.",
      );
    }
  }

  function exportCsv() {
    const header = [
      "Organization",
      "Dates",
      "Timings",
      "Venues",
      "Purpose",
      "Status",
      "Event done",
      "Permission signed",
    ];

    const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;

    const lines = [
      header.join(","),
      ...rows.map((g) => {
        const timings = g.isMultiDay
          ? g.bookings
              .map((b) => `${b.date} ${toHHMM(b.start_time)}-${toHHMM(b.end_time)}`)
              .join(" | ")
          : `${toHHMM(g.primary.start_time)}-${toHHMM(g.primary.end_time)}`;
        return [
          g.primary.organizations?.abbreviation ?? "",
          g.isMultiDay ? `${g.startDate} to ${g.endDate}` : g.startDate,
          timings,
          g.venueCodes.join(" / "),
          g.primary.purpose,
          g.overallStatus,
          g.eventDone ? "yes" : "no",
          g.permissionSigned ? "yes" : "no",
        ]
          .map((v) => escape(String(v)))
          .join(",");
      }),
    ];

    const blob = new Blob([lines.join("\n")], {
      type: "text/csv;charset=utf-8;",
    });

    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `pec-bookings-${tab}-${todayISO()}.csv`;
    a.click();
    URL.revokeObjectURL(url);

    toast.success("CSV exported.");
  }

  async function handleFlag(
    group: BookingGroup,
    field: "eventDone" | "permissionSigned",
    value: boolean,
  ) {
    if (field === "permissionSigned" && scope !== "all") {
      toast.error(
        "Only the Admin can update Permission Signed status. For any changes contact Admin - Ansh (7259490848).",
      );
      return;
    }
    try {
      await setFlags({
        data: {
          bookingId: group.primary.id,
          [field]: value,
        },
      });

      await queryClient.invalidateQueries({
        queryKey: ["bookings"],
      });
    } catch (error) {
      toast.error(
        error instanceof Error
          ? error.message
          : "Could not update booking.",
      );
    }
  }

  return (
    <Card>
      <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-base">
          {scope === "own"
            ? "My bookings"
            : "All bookings across campus"}
        </CardTitle>

        <div className="flex flex-wrap items-center gap-3">
          {scope === "all" ? (
            <Select value={orgFilter} onValueChange={setOrgFilter}>
              <SelectTrigger className="w-[190px]">
                <SelectValue placeholder="Organization" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All organizations</SelectItem>
                {orgs.map((o) => (
                  <SelectItem key={o.id} value={o.id}>
                    {o.abbreviation}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : null}

          <Tabs
            value={tab}
            onValueChange={(v) =>
              setTab(v as "upcoming" | "past")
            }
          >
            <TabsList>
              <TabsTrigger value="upcoming">
                Upcoming
              </TabsTrigger>
              <TabsTrigger value="past">
                Past
              </TabsTrigger>
            </TabsList>
          </Tabs>

          <Button
            size="sm"
            variant="outline"
            onClick={exportCsv}
            disabled={rows.length === 0}
          >
            Export CSV
          </Button>
        </div>
      </CardHeader>

      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                {scope === "all" ? <TableHead>Org</TableHead> : null}
                <TableHead>Date</TableHead>
                <TableHead>Time</TableHead>
                <TableHead>Venue(s)</TableHead>
                <TableHead>Purpose</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Report</TableHead>
                <TableHead className="text-center">
                  Event done
                </TableHead>
                <TableHead className="text-center">
                  Permission signed
                </TableHead>
                <TableHead className="text-right">
                  Actions
                </TableHead>
              </TableRow>
            </TableHeader>

            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-muted-foreground"
                  >
                    Loading bookings…
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell
                    colSpan={10}
                    className="text-muted-foreground"
                  >
                    No {tab} bookings.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((group) => {
                  const b = group.primary;
                  const rep = reportForBooking(b, reports);
                  return (
                  <TableRow key={group.key}>
                    {scope === "all" ? (
                      <TableCell className="font-semibold">
                        {b.organizations?.abbreviation}
                      </TableCell>
                    ) : null}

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

                    <TableCell>
                      {group.venueCodes.join(", ")}
                    </TableCell>

                    <TableCell>
                      <PurposeBadge purpose={b.purpose} />
                    </TableCell>

                    <TableCell>
                      <StatusBadge status={group.overallStatus} />
                    </TableCell>

                    <TableCell>
                      {group.requiresReport ? (
                        <ReportStatusBadge
                          status={rep?.status ?? "missing"}
                          submissionType={rep?.submission_type}
                        />
                      ) : (
                        <span className="text-xs text-muted-foreground">Exempt</span>
                      )}
                    </TableCell>

                    <TableCell className="text-center">
                      <Checkbox
                        checked={group.eventDone}
                        aria-label="Event completed"
                        disabled={group.overallStatus !== "confirmed"}
                        onCheckedChange={(v) =>
                          handleFlag(
                            group,
                            "eventDone",
                            v === true,
                          )
                        }
                      />
                    </TableCell>

                    <TableCell className="text-center">
                      <Checkbox
                        checked={group.permissionSigned}
                        aria-label="Room permission signed and submitted"
                        disabled={scope !== "all" || group.overallStatus !== "confirmed"}
                        title={
                          scope !== "all"
                            ? "Only the Admin can check Permission Signed. Contact Admin - Ansh (7259490848)."
                            : "Mark room permission signed"
                        }
                        onCheckedChange={(v) =>
                          handleFlag(
                            group,
                            "permissionSigned",
                            v === true,
                          )
                        }
                      />
                    </TableCell>

                    <TableCell className="space-x-1 text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setDetail(b)}
                      >
                        View
                      </Button>

                      <Button size="sm" variant="outline" asChild>
                        <Link
                          to="/sanction"
                          search={{
                            bookingId: b.id,
                            clubName: b.organizations?.name,
                            eventName: b.purpose,
                            eventDate: formatGroupDateLabel(group),
                            venues: group.venueCodes.join(", "),
                            time:
                              group.isMultiDay && !group.sameTiming
                                ? group.bookings
                                    .map(
                                      (d) =>
                                        `${formatDate(d.date)}: ${formatRange(d.start_time, d.end_time)}`,
                                    )
                                    .join("; ")
                                : formatRange(b.start_time, b.end_time),
                          }}
                        >
                          Sanction
                        </Link>
                      </Button>

                      {group.requiresReport && rep ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setViewingReport(rep)}
                        >
                          {scope === "all" && rep.status === "pending"
                            ? "Review Report"
                            : "Report"}
                        </Button>
                      ) : null}

                      {scope === "own" &&
                      group.requiresReport &&
                      rep?.status !== "approved" &&
                      !(rep?.submission_type === "cancellation" && rep.status === "pending") ? (
                        <Button
                          size="sm"
                          variant={rep?.status === "rejected" ? "default" : "outline"}
                          disabled={!(group.eventDone && group.permissionSigned)}
                          title={
                            !(group.eventDone && group.permissionSigned)
                              ? "Both 'Event done' (club) and 'Permission signed' (admin) must be checked before submitting a report."
                              : undefined
                          }
                          onClick={() => setReportTarget({ booking: b, report: rep })}
                        >
                          {rep?.status === "rejected"
                            ? "Resubmit"
                            : rep
                              ? "Edit Report"
                              : "Submit Report"}
                        </Button>
                      ) : null}

                      {!group.isMultiDay ? (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setEditing(b)}
                        >
                          Edit
                        </Button>
                      ) : null}

                      {group.overallStatus === "confirmed" ? (
                        scope === "own" && group.requiresReport ? (
                          <Button
                            size="sm"
                            variant="destructive"
                            onClick={() => setCancelTarget(b)}
                          >
                            Event Cancelled
                          </Button>
                        ) : (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => handleCancel(group)}
                          >
                            Cancel
                          </Button>
                        )
                      ) : (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleRestore(group)}
                        >
                          Restore
                        </Button>
                      )}

                      {scope === "all" || !group.requiresReport ? (
                        <Button
                          size="sm"
                          variant="destructive"
                          onClick={() => handleDelete(group)}
                        >
                          Delete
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

      <BookingDetailDialog
        booking={detail}
        onOpenChange={(o) => !o && setDetail(null)}
      />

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
        report={viewingReport}
        open={Boolean(viewingReport)}
        onOpenChange={(o) => !o && setViewingReport(null)}
        isAdmin={scope === "all"}
      />

      <Dialog
        open={Boolean(editing)}
        onOpenChange={(o) => !o && setEditing(null)}
      >
        <DialogContent className="w-[95vw] max-w-2xl max-h-[90vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>
              Edit booking — {editing?.organizations?.abbreviation}
            </DialogTitle>
          </DialogHeader>

          {editing ? (
            <BookingForm
              embedded
              organizationId={editing.organization_id}
              bookingId={editing.id}
              submitLabel="Save changes"
              initial={{
                purpose: editing.purpose,
                date: editing.date,
                start: toHHMM(editing.start_time),
                end: toHHMM(editing.end_time),
                venueIds: editing.booking_venues
                  .map((bv) => bv.venues?.id)
                  .filter(
                    (id): id is string => Boolean(id),
                  ),
              }}
              onSuccess={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

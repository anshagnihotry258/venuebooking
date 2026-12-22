import { useMemo, useState } from "react";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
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
import { Badge } from "@/components/ui/badge";
import { ReportReviewDialog } from "@/components/ReportReviewDialog";
import { ReportStatusBadge } from "@/components/StatusBadge";
import { countWords, formatDate } from "@/lib/campus";
import { useEventReports, useOrganizations, type EventReportRow } from "@/lib/data";

export function AdminReportsTable() {
  const { data: reports = [], isLoading } = useEventReports();
  const { data: orgs = [] } = useOrganizations();
  const [statusFilter, setStatusFilter] = useState<"pending" | "approved" | "rejected" | "all">(
    "pending",
  );
  const [orgFilter, setOrgFilter] = useState<string>("all");
  const [reviewing, setReviewing] = useState<EventReportRow | null>(null);

  const counts = useMemo(
    () => ({
      pending: reports.filter((r) => r.status === "pending").length,
      approved: reports.filter((r) => r.status === "approved").length,
      rejected: reports.filter((r) => r.status === "rejected").length,
      all: reports.length,
    }),
    [reports],
  );

  const rows = useMemo(
    () =>
      reports
        .filter((r) => (statusFilter === "all" ? true : r.status === statusFilter))
        .filter((r) => (orgFilter === "all" ? true : r.organization_id === orgFilter)),
    [reports, statusFilter, orgFilter],
  );

  return (
    <Card>
      <CardHeader className="gap-4 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-base">Reports &amp; Cancellation Approvals</CardTitle>

        <div className="flex flex-wrap items-center gap-3">
          <Select value={orgFilter} onValueChange={setOrgFilter}>
            <SelectTrigger className="w-[180px]">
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

          <Tabs
            value={statusFilter}
            onValueChange={(v) =>
              setStatusFilter(v as "pending" | "approved" | "rejected" | "all")
            }
          >
            <TabsList>
              <TabsTrigger value="pending">Pending ({counts.pending})</TabsTrigger>
              <TabsTrigger value="approved">Approved ({counts.approved})</TabsTrigger>
              <TabsTrigger value="rejected">Rejected ({counts.rejected})</TabsTrigger>
              <TabsTrigger value="all">All ({counts.all})</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </CardHeader>

      <CardContent>
        <div className="overflow-x-auto">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Club</TableHead>
                <TableHead>Event Name</TableHead>
                <TableHead>Type</TableHead>
                <TableHead>Booking Date</TableHead>
                <TableHead>Details</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Action</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">
                    Loading submissions…
                  </TableCell>
                </TableRow>
              ) : rows.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={7} className="text-muted-foreground">
                    No {statusFilter === "all" ? "" : statusFilter} submissions found.
                  </TableCell>
                </TableRow>
              ) : (
                rows.map((r) => (
                  <TableRow key={r.id}>
                    <TableCell className="font-semibold">
                      {r.organizations?.abbreviation ?? r.club_name}
                    </TableCell>
                    <TableCell className="max-w-[240px] truncate" title={r.event_name}>
                      {r.event_name}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">
                        {r.submission_type === "cancellation" ? "Event Cancelled" : "Event Report"}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap">
                      {r.bookings?.date ? formatDate(r.bookings.date) : "—"}
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground whitespace-nowrap">
                      {r.submission_type === "cancellation"
                        ? "Typed: “event cancelled”"
                        : `${countWords(r.description)} words · ${r.image_paths.length} img${r.image_paths.length === 1 ? "" : "s"}${r.pdf_path ? " · PDF" : ""}`}
                    </TableCell>
                    <TableCell>
                      <ReportStatusBadge
                        status={r.status}
                        submissionType={r.submission_type}
                      />
                    </TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <Button
                        size="sm"
                        variant={r.status === "pending" ? "default" : "outline"}
                        onClick={() => setReviewing(r)}
                      >
                        {r.status === "pending" ? "Review" : "View"}
                      </Button>
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </div>
      </CardContent>

      <ReportReviewDialog
        report={reviewing}
        open={Boolean(reviewing)}
        onOpenChange={(o) => !o && setReviewing(null)}
        isAdmin
      />
    </Card>
  );
}

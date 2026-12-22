import { Link } from "@tanstack/react-router";
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileWarning,
  ShieldAlert,
} from "lucide-react";

import { Button } from "@/components/ui/button";
import { ADMIN_CONTACT_TEXT, formatDate } from "@/lib/campus";
import {
  findBlockingBooking,
  useBookings,
  useEventReports,
} from "@/lib/data";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";

export function StatusBar() {
  const { data: session } = useSession();
  const { data: bookings = [] } = useBookings();
  const { data: reports = [] } = useEventReports();

  if (!session) return null;

  if (session.isAdmin) {
    const pendingCount = reports.filter((r) => r.status === "pending").length;
    return (
      <div
        className={cn(
          "border-b border-border px-4 py-2 text-xs sm:text-sm",
          pendingCount > 0
            ? "bg-sky-500/10 text-sky-900 dark:text-sky-200"
            : "bg-success/10 text-foreground",
        )}
      >
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium">
            {pendingCount > 0 ? (
              <Clock className="size-4 shrink-0 text-sky-600 dark:text-sky-400" />
            ) : (
              <CheckCircle2 className="size-4 shrink-0 text-success" />
            )}
            <span>
              {pendingCount > 0
                ? `${pendingCount} event report${pendingCount === 1 ? "" : "s"} / cancellation${pendingCount === 1 ? "" : "s"} awaiting your approval.`
                : "All submitted reports and cancellations are reviewed."}
            </span>
          </div>
          {pendingCount > 0 ? (
            <Button asChild size="sm" variant="outline" className="h-7 text-xs">
              <Link to="/reports">Review Pending</Link>
            </Button>
          ) : null}
        </div>
      </div>
    );
  }

  if (session.organization?.is_blacklisted) {
    return (
      <div className="border-b border-destructive/50 bg-destructive/15 px-4 py-2.5 text-xs sm:text-sm text-destructive">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 md:flex-row md:items-center md:justify-between">
          <div className="flex items-start gap-2 font-semibold md:items-center">
            <ShieldAlert className="mt-0.5 size-4 shrink-0 md:mt-0" />
            <span>
              Your organization ({session.organization.abbreviation}) is BLACKLISTED from booking
              venues.
              {session.organization.blacklist_reason
                ? ` Reason: ${session.organization.blacklist_reason}.`
                : ""}
            </span>
          </div>
          <span className="text-xs font-medium">{ADMIN_CONTACT_TEXT}</span>
        </div>
      </div>
    );
  }

  const blocking = findBlockingBooking(session.organization?.id, bookings, reports);

  if (!blocking) {
    return (
      <div className="border-b border-success/30 bg-success/10 px-4 py-2 text-xs sm:text-sm">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 font-medium text-foreground">
            <CheckCircle2 className="size-4 shrink-0 text-success" />
            <span>
              Booking Status: <span className="text-success">Cleared</span> — Ready to book a venue.
            </span>
          </div>
          <div className="hidden items-center gap-1.5 text-xs text-muted-foreground sm:flex">
            <span className="rounded bg-success/20 px-1.5 py-0.5 font-medium text-success">
              Report Approved
            </span>
            <span>→</span>
            <span className="rounded bg-success/20 px-1.5 py-0.5 font-medium text-success">
              Unlocked
            </span>
          </div>
        </div>
      </div>
    );
  }

  const { booking, report } = blocking;
  const status = report?.status ?? "missing";

  const stepActive =
    status === "missing" ? 1 : status === "rejected" ? 1 : status === "pending" ? 2 : 3;

  return (
    <div
      className={cn(
        "border-b px-4 py-2.5 text-xs sm:text-sm",
        status === "rejected" && "border-destructive/40 bg-destructive/10 text-destructive",
        status === "pending" && "border-sky-500/40 bg-sky-500/10 text-sky-900 dark:text-sky-200",
        status === "missing" &&
          "border-warning/60 bg-warning/15 text-amber-950 dark:text-amber-200",
      )}
    >
      <div className="mx-auto flex max-w-6xl flex-col gap-2 md:flex-row md:items-center md:justify-between">
        <div className="flex items-start gap-2 font-medium md:items-center">
          {status === "rejected" ? (
            <ShieldAlert className="mt-0.5 size-4 shrink-0 md:mt-0" />
          ) : status === "pending" ? (
            <Clock className="mt-0.5 size-4 shrink-0 md:mt-0" />
          ) : (
            <FileWarning className="mt-0.5 size-4 shrink-0 md:mt-0" />
          )}
          <div className="space-y-0.5">
            <p className="break-words">
              {status === "rejected" ? (
                <>
                  Booking Locked — Report rejected for{" "}
                  <span className="font-semibold">“{booking.purpose}”</span> (
                  {formatDate(booking.date)}).
                </>
              ) : status === "pending" ? (
                <>
                  Under Admin Review —{" "}
                  {report?.submission_type === "cancellation" ? "Cancellation" : "Report"} for{" "}
                  <span className="font-semibold">“{booking.purpose}”</span> awaiting approval.
                </>
              ) : (
                <>
                  Booking Locked — Submit report or mark “event cancelled” for{" "}
                  <span className="font-semibold">“{booking.purpose}”</span> (
                  {formatDate(booking.date)}).
                </>
              )}
            </p>
            {status === "rejected" && report?.admin_notes ? (
              <p className="text-xs opacity-90 whitespace-pre-wrap break-words">
                Admin note: {report.admin_notes}
              </p>
            ) : null}
            <p className="text-[11px] opacity-80">{ADMIN_CONTACT_TEXT}</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="hidden items-center gap-1 text-[11px] lg:flex">
            <span className="rounded bg-foreground/15 px-1.5 py-0.5 font-medium">1. Booked</span>
            <span>→</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-medium",
                stepActive >= 2 ? "bg-foreground/15" : "bg-foreground/5 opacity-60",
              )}
            >
              2. Report / Cancelled
            </span>
            <span>→</span>
            <span
              className={cn(
                "rounded px-1.5 py-0.5 font-medium",
                stepActive >= 3 ? "bg-foreground/15" : "bg-foreground/5 opacity-60",
              )}
            >
              3. Admin Approved
            </span>
          </div>

          <Button asChild size="sm" variant="outline" className="h-7 bg-background/80 text-xs">
            <Link to="/reports">
              {status === "rejected" ? (
                <>
                  <AlertTriangle className="mr-1 size-3" /> Edit &amp; Resubmit
                </>
              ) : status === "pending" ? (
                "View Status"
              ) : (
                "Go to Reports"
              )}
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

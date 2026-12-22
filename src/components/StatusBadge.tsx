import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";

export function StatusBadge({ status }: { status: "confirmed" | "cancelled" }) {
  return (
    <Badge
      variant="outline"
      className={cn(
        "border font-medium uppercase tracking-wide",
        status === "confirmed"
          ? "border-success/40 bg-success/10 text-success"
          : "border-destructive/40 bg-destructive/10 text-destructive",
      )}
    >
      {status}
    </Badge>
  );
}

export function PurposeBadge({ purpose }: { purpose: string }) {
  return (
    <Badge
      variant="outline"
      className="max-w-[240px] truncate border-border bg-secondary text-secondary-foreground"
      title={purpose}
    >
      {purpose}
    </Badge>
  );
}

export function ReportStatusBadge({
  status,
  submissionType,
}: {
  status: "pending" | "approved" | "rejected" | "missing";
  submissionType?: "report" | "cancellation" | undefined;
}) {
  const label =
    status === "approved"
      ? submissionType === "cancellation"
        ? "Cancellation Approved"
        : "Report Approved"
      : status === "pending"
        ? submissionType === "cancellation"
          ? "Cancellation Under Review"
          : "Report Under Review"
        : status === "rejected"
          ? "Rejected — Resubmit"
          : "Report Required";

  return (
    <Badge
      variant="outline"
      className={cn(
        "border font-medium whitespace-nowrap",
        status === "approved" && "border-success/40 bg-success/10 text-success",
        status === "pending" && "border-sky-500/40 bg-sky-500/10 text-sky-700 dark:text-sky-300",
        status === "rejected" && "border-destructive/40 bg-destructive/10 text-destructive",
        status === "missing" && "border-warning/60 bg-warning/15 text-amber-800 dark:text-amber-300",
      )}
    >
      {label}
    </Badge>
  );
}

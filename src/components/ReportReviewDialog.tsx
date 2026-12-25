import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  CheckCircle2,
  ExternalLink,
  FileText,
  Loader2,
  Video,
  XCircle,
} from "lucide-react";
import { toast } from "sonner";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { ReportStatusBadge } from "@/components/StatusBadge";
import { countWords, formatDate, formatRange } from "@/lib/campus";
import { getReportSignedUrl, type EventReportRow } from "@/lib/data";
import { reviewEventReportFn } from "@/lib/booking.functions";

export function ReportReviewDialog({
  report,
  open,
  onOpenChange,
  isAdmin = false,
}: {
  report: EventReportRow | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  isAdmin?: boolean;
}) {
  const queryClient = useQueryClient();
  const reviewReport = useServerFn(reviewEventReportFn);

  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [imageUrls, setImageUrls] = useState<string[]>([]);
  const [sanctionUrl, setSanctionUrl] = useState<string | null>(null);
  const [loadingFiles, setLoadingFiles] = useState(false);
  const [adminNotes, setAdminNotes] = useState("");
  const [saving, setSaving] = useState<"approved" | "rejected" | null>(null);

  useEffect(() => {
    if (!open || !report) return;
    setAdminNotes(report.admin_notes ?? "");
    let active = true;

    async function loadUrls() {
      if (!report || report.submission_type !== "report") {
        setPdfUrl(null);
        setImageUrls([]);
        setSanctionUrl(null);
        return;
      }
      setLoadingFiles(true);
      try {
        const [pdf, imgs, sanc] = await Promise.all([
          report.pdf_path ? getReportSignedUrl(report.pdf_path).catch(() => null) : null,
          Promise.all(
            (report.image_paths ?? []).map((p) => getReportSignedUrl(p).catch(() => null)),
          ),
          report.sanction_photo_path
            ? getReportSignedUrl(report.sanction_photo_path).catch(() => null)
            : null,
        ]);
        if (!active) return;
        setPdfUrl(pdf);
        setImageUrls(imgs.filter((u): u is string => Boolean(u)));
        setSanctionUrl(sanc);
      } finally {
        if (active) setLoadingFiles(false);
      }
    }

    loadUrls();
    return () => {
      active = false;
    };
  }, [open, report]);

  if (!report) return null;

  const venues =
    report.bookings?.booking_venues
      .map((bv) => bv.venues?.code)
      .filter((c): c is string => Boolean(c))
      .sort()
      .join(", ") ?? "—";

  const wordCount = countWords(report.description);

  async function handleDecision(decision: "approved" | "rejected") {
    if (!report) return;
    if (decision === "rejected" && !adminNotes.trim()) {
      toast.error("Please enter a reason/remarks when rejecting a report.");
      return;
    }
    setSaving(decision);
    try {
      await reviewReport({
        data: {
          reportId: report.id,
          decision,
          adminNotes: adminNotes.trim() || null,
        },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["event_reports"] }),
        queryClient.invalidateQueries({ queryKey: ["bookings"] }),
      ]);
      toast.success(
        decision === "approved"
          ? "Approved! The organization can now book their next venue."
          : "Report rejected with feedback. The organization can edit and resubmit.",
      );
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not save decision.");
    } finally {
      setSaving(null);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-4xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-6">
          <div className="flex flex-wrap items-center gap-2">
            <DialogTitle className="break-words">{report.event_name}</DialogTitle>
            <ReportStatusBadge
              status={report.status}
              submissionType={report.submission_type}
            />
          </div>
          <DialogDescription>
            {report.club_name}
            {report.organizations?.abbreviation
              ? ` (${report.organizations.abbreviation})`
              : ""}
            {report.bookings
              ? ` · ${formatDate(report.bookings.date)} · ${formatRange(
                  report.bookings.start_time,
                  report.bookings.end_time,
                )} · ${venues}`
              : ""}
          </DialogDescription>
        </DialogHeader>

        {report.submission_type === "cancellation" ? (
          <Alert>
            <AlertTitle>Event Cancellation Submission</AlertTitle>
            <AlertDescription>
              The organization confirmed cancellation by entering:{" "}
              <span className="font-mono font-semibold text-foreground">
                “{report.cancellation_phrase ?? "event cancelled"}”
              </span>
              . Approving this unlocks their ability to book another venue.
            </AlertDescription>
          </Alert>
        ) : (
          <div className="space-y-5">
            {/* Brief description */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <Label className="text-xs text-muted-foreground uppercase">
                  Brief Description
                </Label>
                <span className="text-xs font-medium text-muted-foreground">
                  {wordCount} words
                </span>
              </div>
              <div className="rounded-md border border-border bg-muted/30 p-4 text-sm leading-relaxed whitespace-pre-wrap break-words">
                {report.description}
              </div>
            </div>

            {/* POCs */}
            <div className="space-y-1.5">
              <Label className="text-xs text-muted-foreground uppercase">
                Points of Contact (POCs)
              </Label>
              <div className="rounded-md border border-border bg-muted/30 p-3 text-sm whitespace-pre-wrap break-words">
                {report.pocs}
              </div>
            </div>

            {/* Exact student count */}
            {report.student_count != null ? (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase">
                  Exact Number of Students
                </Label>
                <div className="rounded-md border border-border bg-muted/30 p-3 text-sm font-semibold">
                  {report.student_count.toLocaleString()} students
                </div>
              </div>
            ) : null}

            {/* Video link */}
            {report.video_link ? (
              <div className="space-y-1.5">
                <Label className="text-xs text-muted-foreground uppercase">
                  Google Drive Video Link
                </Label>
                <div>
                  <a
                    href={report.video_link}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex max-w-full items-center gap-2 rounded-md border border-border bg-card px-3 py-2 text-sm font-medium text-primary hover:underline break-all"
                  >
                    <Video className="size-4 shrink-0" />
                    <span className="truncate">{report.video_link}</span>
                    <ExternalLink className="size-3.5 shrink-0" />
                  </a>
                </div>
              </div>
            ) : null}

            {/* Uploaded files */}
            <div className="space-y-3">
              <Label className="text-xs text-muted-foreground uppercase">
                Uploaded Report PDF &amp; Images
              </Label>
              {loadingFiles ? (
                <p className="flex items-center gap-2 text-sm text-muted-foreground">
                  <Loader2 className="size-4 animate-spin" /> Loading files…
                </p>
              ) : (
                <div className="space-y-4">
                  {/* PDF link */}
                  {pdfUrl ? (
                    <a
                      href={pdfUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2.5 text-sm font-medium hover:bg-secondary"
                    >
                      <FileText className="size-4 text-primary" />
                      Open / Download Report PDF
                      <ExternalLink className="size-3.5 text-muted-foreground" />
                    </a>
                  ) : report.pdf_path ? (
                    <p className="text-sm text-destructive">Could not load PDF link.</p>
                  ) : null}

                  {/* Event Images */}
                  {imageUrls.length > 0 ? (
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {imageUrls.map((url, idx) => (
                        <a
                          key={url}
                          href={url}
                          target="_blank"
                          rel="noreferrer"
                          className="group overflow-hidden rounded-md border border-border bg-muted"
                        >
                          <img
                            src={url}
                            alt={`Event photo ${idx + 1}`}
                            className="h-44 w-full object-cover transition-transform group-hover:scale-[1.02]"
                          />
                        </a>
                      ))}
                    </div>
                  ) : null}

                  {/* Sanction Photo */}
                  {sanctionUrl ? (
                    <div className="space-y-1.5">
                      <Label className="text-xs text-muted-foreground uppercase">
                        Photo of Sanction
                      </Label>
                      <div>
                        <a
                          href={sanctionUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-2 rounded-md border border-border bg-card px-4 py-2 text-sm font-medium hover:bg-secondary"
                        >
                          <ExternalLink className="size-4 text-primary" />
                          Open / View Sanction Document
                        </a>
                      </div>
                    </div>
                  ) : null}
                </div>
              )}
            </div>
          </div>
        )}

        {/* Admin Remarks display for non-admins */}
        {!isAdmin && report.admin_notes ? (
          <Alert variant={report.status === "rejected" ? "destructive" : "default"}>
            <AlertTitle>Admin Remarks</AlertTitle>
            <AlertDescription className="whitespace-pre-wrap break-words">
              {report.admin_notes}
            </AlertDescription>
          </Alert>
        ) : null}

        {/* Admin Review Controls */}
        {isAdmin ? (
          <div className="space-y-3 border-t border-border pt-4">
            <div className="space-y-1.5">
              <Label htmlFor="admin-review-notes">
                Admin Remarks (required if rejecting)
              </Label>
              <Textarea
                id="admin-review-notes"
                value={adminNotes}
                onChange={(e) => setAdminNotes(e.target.value)}
                placeholder="Add approval note or explain what needs to be corrected before resubmitting..."
                className="min-h-[85px] resize-y"
              />
            </div>
            <DialogFooter className="gap-2">
              <Button
                type="button"
                variant="destructive"
                disabled={saving !== null}
                onClick={() => handleDecision("rejected")}
              >
                {saving === "rejected" ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <XCircle className="mr-2 size-4" />
                )}
                Reject &amp; Request Changes
              </Button>
              <Button
                type="button"
                disabled={saving !== null}
                onClick={() => handleDecision("approved")}
              >
                {saving === "approved" ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="mr-2 size-4" />
                )}
                Approve &amp; Unlock Bookings
              </Button>
            </DialogFooter>
          </div>
        ) : (
          <DialogFooter>
            <Button variant="outline" onClick={() => onOpenChange(false)}>
              Close
            </Button>
          </DialogFooter>
        )}
      </DialogContent>
    </Dialog>
  );
}

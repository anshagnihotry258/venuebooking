import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FileText, ImagePlus, Link2, Loader2, Trash2, Upload, Users, X } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
  ADMIN_CONTACT_TEXT,
  countWords,
  formatDate,
  formatRange,
  MIN_REPORT_IMAGES,
  MIN_REPORT_WORDS,
} from "@/lib/campus";
import {
  siblingBookings,
  uploadReportFile,
  useBookings,
  venueCodes,
  type BookingRow,
  type EventReportRow,
} from "@/lib/data";
import { submitEventReportFn } from "@/lib/booking.functions";
import { cn } from "@/lib/utils";

function isValidHttpUrl(value: string) {
  try {
    const parsed = new URL(value);
    return parsed.protocol === "http:" || parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function EventReportDialog({
  booking,
  existingReport,
  open,
  onOpenChange,
  onSubmitted,
}: {
  booking: BookingRow | null;
  existingReport?: EventReportRow | undefined;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmitted?: () => void;
}) {
  const queryClient = useQueryClient();
  const { data: allBookings = [] } = useBookings();
  const submitReport = useServerFn(submitEventReportFn);

  const [description, setDescription] = useState("");
  const [pocs, setPocs] = useState("");
  const [studentCount, setStudentCount] = useState("");
  const [videoLink, setVideoLink] = useState("");
  const [pdfFile, setPdfFile] = useState<File | null>(null);
  const [existingPdfPath, setExistingPdfPath] = useState<string | null>(null);
  const [newImages, setNewImages] = useState<File[]>([]);
  const [existingImagePaths, setExistingImagePaths] = useState<string[]>([]);
  const [sanctionFile, setSanctionFile] = useState<File | null>(null);
  const [existingSanctionPath, setExistingSanctionPath] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open || !booking) return;
    const isReport = existingReport?.submission_type === "report";
    setDescription(isReport ? (existingReport?.description ?? "") : "");
    setPocs(isReport ? (existingReport?.pocs ?? "") : "");
    setStudentCount(
      isReport && existingReport?.student_count != null
        ? String(existingReport.student_count)
        : "",
    );
    setVideoLink(isReport ? (existingReport?.video_link ?? "") : "");
    setExistingPdfPath(isReport ? (existingReport?.pdf_path ?? null) : null);
    setExistingImagePaths(isReport ? (existingReport?.image_paths ?? []) : []);
    setExistingSanctionPath(isReport ? (existingReport?.sanction_photo_path ?? null) : null);
    setPdfFile(null);
    setNewImages([]);
    setSanctionFile(null);
  }, [open, booking, existingReport]);

  if (!booking) return null;

  const groupedDays = siblingBookings(booking, allBookings);
  const isMultiDay = groupedDays.length > 1;
  const allVenues = isMultiDay
    ? [...new Set(groupedDays.flatMap((d) => venueCodes(d)))].sort()
    : venueCodes(booking);
  const bothChecksDone =
    groupedDays.every((d) => d.event_done) && groupedDays.every((d) => d.permission_signed);

  const wordCount = countWords(description);
  const wordsOk = wordCount >= MIN_REPORT_WORDS;
  const totalImages = existingImagePaths.length + newImages.length;
  const imagesOk = totalImages >= MIN_REPORT_IMAGES;
  const parsedStudentCount = Number(studentCount.trim());
  const studentsOk =
    studentCount.trim() !== "" &&
    Number.isInteger(parsedStudentCount) &&
    parsedStudentCount > 0;
  const hasPdf = Boolean(pdfFile || existingPdfPath);

  function handleImageSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.target.files ?? []);
    const valid = files.filter((f) => f.type.startsWith("image/"));
    if (valid.length !== files.length) {
      toast.error("Only image files (JPG, PNG, WebP, etc.) are allowed here.");
    }
    setNewImages((prev) => [...prev, ...valid]);
    event.target.value = "";
  }

  function handlePdfSelect(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0] ?? null;
    if (file && file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) {
      toast.error("Report file must be in PDF format (.pdf).");
      event.target.value = "";
      return;
    }
    setPdfFile(file);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!booking) return;

    if (!bothChecksDone) {
      toast.error(
        `Both "Event done" (club) and "Permission signed" (admin) checkmarks are required before submitting a report. ${ADMIN_CONTACT_TEXT}.`,
      );
      return;
    }

    if (!wordsOk) {
      toast.error(
        `Brief description must be at least ${MIN_REPORT_WORDS} words (currently ${wordCount} words).`,
      );
      return;
    }
    if (!pocs.trim()) {
      toast.error("Please enter the Points of Contact (POCs).");
      return;
    }
    if (!studentsOk) {
      toast.error("Please enter the exact number of students who attended (a whole number).");
      return;
    }
    if (!hasPdf) {
      toast.error("Uploading the report PDF is mandatory.");
      return;
    }
    if (!imagesOk) {
      toast.error(
        `Please upload at least ${MIN_REPORT_IMAGES} event images (currently ${totalImages}).`,
      );
      return;
    }
    const cleanVideo = videoLink.trim();
    if (cleanVideo && !isValidHttpUrl(cleanVideo)) {
      toast.error("Please enter a valid video URL (starting with https://).");
      return;
    }

    setSubmitting(true);
    try {
      let pdfPath = existingPdfPath ?? "";
      if (pdfFile) {
        pdfPath = await uploadReportFile(booking.organization_id, booking.id, "pdf", pdfFile);
      }

      const uploadedImages: string[] = [];
      for (const file of newImages) {
        const path = await uploadReportFile(booking.organization_id, booking.id, "images", file);
        uploadedImages.push(path);
      }
      const allImagePaths = [...existingImagePaths, ...uploadedImages];

      let sanctionPath = existingSanctionPath;
      if (sanctionFile) {
        sanctionPath = await uploadReportFile(
          booking.organization_id,
          booking.id,
          "sanction",
          sanctionFile,
        );
      }

      await submitReport({
        data: {
          bookingId: booking.id,
          description: description.trim(),
          pocs: pocs.trim(),
          studentCount: parsedStudentCount,
          pdfPath,
          imagePaths: allImagePaths,
          sanctionPhotoPath: sanctionPath,
          videoLink: cleanVideo || null,
        },
      });

      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["event_reports"] }),
        queryClient.invalidateQueries({ queryKey: ["bookings"] }),
      ]);

      toast.success("Post-event report submitted for admin approval.");
      onSubmitted?.();
      onOpenChange(false);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Could not submit report.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="w-[95vw] max-w-3xl max-h-[90vh] overflow-y-auto">
        <DialogHeader className="pr-6">
          <DialogTitle>
            {existingReport?.status === "rejected"
              ? "Edit & Resubmit Event Report"
              : "Submit Post-Event Report"}
          </DialogTitle>
          <DialogDescription>
            Submit the mandatory report for admin verification to unlock your next venue booking.
          </DialogDescription>
        </DialogHeader>

        {!bothChecksDone ? (
          <Alert variant="destructive">
            <AlertTitle>Both Checkmarks Required</AlertTitle>
            <AlertDescription>
              You can only submit a report once <strong>Event done</strong> (checked by your club)
              and <strong>Permission signed</strong> (checked by Admin) are both marked.{" "}
              {ADMIN_CONTACT_TEXT}.
            </AlertDescription>
          </Alert>
        ) : null}

        {existingReport?.status === "rejected" && existingReport.admin_notes ? (
          <Alert variant="destructive">
            <AlertTitle>Changes requested by Admin</AlertTitle>
            <AlertDescription className="whitespace-pre-wrap break-words">
              {existingReport.admin_notes}
            </AlertDescription>
          </Alert>
        ) : null}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Auto-filled club & event details */}
          <div className="grid gap-4 rounded-md border border-border bg-muted/40 p-4 sm:grid-cols-2">
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground uppercase">Club / Organization</Label>
              <p className="text-sm font-semibold break-words">
                {booking.organizations?.name} ({booking.organizations?.abbreviation})
              </p>
            </div>
            <div className="space-y-1">
              <Label className="text-xs text-muted-foreground uppercase">
                Event Name (from Permission)
              </Label>
              <p className="text-sm font-semibold whitespace-pre-wrap break-words">
                {booking.purpose}
              </p>
            </div>
            <div className="space-y-1 sm:col-span-2">
              <Label className="text-xs text-muted-foreground uppercase">
                {isMultiDay ? `Booking Schedule (${groupedDays.length} days)` : "Booking Slot"}
              </Label>
              {isMultiDay ? (
                <div className="space-y-1 text-sm text-foreground">
                  <p className="font-medium">Venues: {allVenues.join(", ")}</p>
                  <ul className="space-y-0.5 text-xs text-muted-foreground">
                    {groupedDays.map((day) => (
                      <li key={day.id}>
                        {formatDate(day.date)} · {formatRange(day.start_time, day.end_time)}
                      </li>
                    ))}
                  </ul>
                </div>
              ) : (
                <p className="text-sm text-foreground">
                  {formatDate(booking.date)} · {formatRange(booking.start_time, booking.end_time)} ·{" "}
                  {allVenues.join(", ")}
                </p>
              )}
            </div>
          </div>

          {/* Brief Description (>= 100 words) */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Label htmlFor="report-description">
                Brief Description <span className="text-destructive">*</span>
              </Label>
              <span
                className={cn(
                  "text-xs font-medium",
                  wordsOk ? "text-success" : "text-destructive",
                )}
              >
                {wordCount} / {MIN_REPORT_WORDS} words minimum
              </span>
            </div>
            <Textarea
              id="report-description"
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Write a clear summary of the event, activities conducted, turnout, and outcomes (minimum 100 words)..."
              className="min-h-[170px] resize-y leading-relaxed"
              required
            />
          </div>

          {/* POCs */}
          <div className="space-y-2">
            <Label htmlFor="report-pocs">
              Points of Contact (POCs) <span className="text-destructive">*</span>
            </Label>
            <Textarea
              id="report-pocs"
              value={pocs}
              onChange={(e) => setPocs(e.target.value)}
              placeholder="Example:&#10;Riya Sharma — Convener — 9876543210&#10;Aarav Mehta — Secretary — 9876543211"
              className="min-h-[90px] resize-y"
              required
            />
          </div>

          {/* Exact student count */}
          <div className="space-y-2">
            <Label htmlFor="report-students" className="flex items-center gap-1.5">
              <Users className="size-4" />
              Exact Number of Students <span className="text-destructive">*</span>
            </Label>
            <Input
              id="report-students"
              type="number"
              inputMode="numeric"
              min={1}
              step={1}
              value={studentCount}
              onChange={(e) => setStudentCount(e.target.value)}
              placeholder="Enter the exact number of students who attended"
              required
            />
            <p className="text-xs text-muted-foreground">
              Enter the exact headcount of students who participated in the event.
            </p>
          </div>

          {/* Mandatory PDF upload */}
          <div className="space-y-2">
            <Label htmlFor="report-pdf">
              Event Report PDF (with images) <span className="text-destructive">*</span>
            </Label>
            <div className="rounded-md border border-dashed border-border bg-muted/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="report-pdf"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
                >
                  <Upload className="size-4" />
                  {pdfFile || existingPdfPath ? "Replace PDF" : "Upload PDF"}
                </label>
                <Input
                  id="report-pdf"
                  type="file"
                  accept=".pdf,application/pdf"
                  onChange={handlePdfSelect}
                  className="hidden"
                />
                {pdfFile ? (
                  <span className="flex items-center gap-1.5 text-sm text-foreground break-all">
                    <FileText className="size-4 shrink-0 text-primary" />
                    {pdfFile.name}
                    <button
                      type="button"
                      onClick={() => setPdfFile(null)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label="Remove selected PDF"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                ) : existingPdfPath ? (
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground break-all">
                    <FileText className="size-4 shrink-0 text-success" />
                    Previously uploaded PDF kept
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">Only .pdf format accepted</span>
                )}
              </div>
            </div>
          </div>

          {/* Mandatory Event Images */}
          <div className="space-y-2">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <Label htmlFor="report-images">
                Event Images <span className="text-destructive">*</span>
              </Label>
              <span
                className={cn(
                  "text-xs font-medium",
                  imagesOk ? "text-success" : "text-destructive",
                )}
              >
                {totalImages} / {MIN_REPORT_IMAGES} images minimum
              </span>
            </div>
            <div className="space-y-3 rounded-md border border-dashed border-border bg-muted/30 p-3">
              <label
                htmlFor="report-images"
                className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
              >
                <ImagePlus className="size-4" />
                Add Images
              </label>
              <p className="text-xs text-muted-foreground">
                Clubs must upload at least {MIN_REPORT_IMAGES} event images.
              </p>
              <Input
                id="report-images"
                type="file"
                accept="image/*"
                multiple
                onChange={handleImageSelect}
                className="hidden"
              />

              {existingImagePaths.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {existingImagePaths.map((path, idx) => (
                    <span
                      key={path}
                      className="inline-flex items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-xs"
                    >
                      Saved image {idx + 1}
                      <button
                        type="button"
                        onClick={() =>
                          setExistingImagePaths((prev) => prev.filter((p) => p !== path))
                        }
                        className="text-muted-foreground hover:text-destructive"
                        aria-label={`Remove saved image ${idx + 1}`}
                      >
                        <Trash2 className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}

              {newImages.length > 0 ? (
                <div className="flex flex-wrap gap-2">
                  {newImages.map((file, idx) => (
                    <span
                      key={`${file.name}-${idx}`}
                      className="inline-flex max-w-full items-center gap-1.5 rounded border border-border bg-card px-2 py-1 text-xs break-all"
                    >
                      {file.name}
                      <button
                        type="button"
                        onClick={() => setNewImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="shrink-0 text-muted-foreground hover:text-destructive"
                        aria-label={`Remove ${file.name}`}
                      >
                        <X className="size-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          </div>

          {/* Optional Sanction Photo */}
          <div className="space-y-2">
            <Label htmlFor="report-sanction">Photo of Sanction (optional — if applied)</Label>
            <div className="rounded-md border border-dashed border-border bg-muted/30 p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor="report-sanction"
                  className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-input bg-background px-3 py-2 text-sm font-medium hover:bg-accent hover:text-accent-foreground"
                >
                  <Upload className="size-4" />
                  {sanctionFile || existingSanctionPath
                    ? "Replace Sanction Photo"
                    : "Upload Sanction Photo"}
                </label>
                <Input
                  id="report-sanction"
                  type="file"
                  accept="image/*,.pdf,application/pdf"
                  onChange={(e) => setSanctionFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
                {sanctionFile ? (
                  <span className="flex items-center gap-1.5 text-sm break-all">
                    {sanctionFile.name}
                    <button
                      type="button"
                      onClick={() => setSanctionFile(null)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label="Remove sanction photo"
                    >
                      <X className="size-4" />
                    </button>
                  </span>
                ) : existingSanctionPath ? (
                  <span className="flex items-center gap-1.5 text-sm text-muted-foreground">
                    Previously uploaded sanction file kept
                    <button
                      type="button"
                      onClick={() => setExistingSanctionPath(null)}
                      className="text-muted-foreground hover:text-destructive"
                      aria-label="Remove saved sanction photo"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </span>
                ) : (
                  <span className="text-xs text-muted-foreground">Image or PDF</span>
                )}
              </div>
            </div>
          </div>

          {/* Optional Google Drive Video Link */}
          <div className="space-y-2">
            <Label htmlFor="report-video" className="flex items-center gap-1.5">
              <Link2 className="size-4" /> Video Link on Google Drive (optional)
            </Label>
            <Input
              id="report-video"
              type="url"
              value={videoLink}
              onChange={(e) => setVideoLink(e.target.value)}
              placeholder="https://drive.google.com/file/d/..."
            />
            <p className="text-xs text-muted-foreground">
              Make sure Google Drive sharing access is set to{" "}
              <span className="font-medium text-foreground">
                “Anyone with the link can view”
              </span>
              .
            </p>
          </div>

          <DialogFooter className="gap-2 pt-2">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={submitting || !bothChecksDone}>
              {submitting ? <Loader2 className="mr-2 size-4 animate-spin" /> : null}
              Submit Report for Approval
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

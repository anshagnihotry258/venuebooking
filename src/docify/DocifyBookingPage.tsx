import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import {
  AlertTriangle,
  CalendarCheck2,
  Download,
  FileDown,
  FileText,
  Loader2,
} from "lucide-react";
import { toast } from "sonner";

import {
  BookingConfirmation,
  type ConfirmedBooking,
} from "@/components/BookingConfirmation";
import { SplitPane } from "@/components/SplitPane";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  ADMIN_CONTACT_TEXT,
  formatDate,
  formatRange,
  todayISO,
  type Purpose,
} from "@/lib/campus";
import {
  attachPermissionPdfFn,
  checkBookingConflictsFn,
  createBookingFn,
  type Conflict,
} from "@/lib/booking.functions";
import { uploadReportFile, useOrganizations, useVenues } from "@/lib/data";
import { useSession } from "@/lib/session";
import { cn } from "@/lib/utils";
import { PaperViewer } from "@/sanction/PaperViewer";
import {
  datesInRange,
  EMPTY_LETTER_DATA,
  MAX_RANGE_DAYS,
  type AuditoriumPermissionPdfData,
  type DayTiming,
  type DocifyDocumentType,
  type LetterPdfData,
  type RoomPermissionPdfData,
} from "./types";

type DatedConflict = Conflict & { date?: string };

export function DocifyBookingPage({
  organizationId,
  initial,
}: {
  organizationId: string;
  initial?: {
    date?: string;
    start?: string;
    end?: string;
    venueIds?: string[];
  };
}) {
  const { data: session } = useSession();
  const { data: venues = [] } = useVenues();
  const { data: orgs = [] } = useOrganizations();
  const queryClient = useQueryClient();
  const createBooking = useServerFn(createBookingFn);
  const checkConflicts = useServerFn(checkBookingConflictsFn);
  const attachPdf = useServerFn(attachPermissionPdfFn);
  const isAdmin = Boolean(session?.isAdmin);

  const selectedOrg = orgs.find((o) => o.id === organizationId);
  const auditoriumVenue = useMemo(
    () => venues.find((v) => v.code.toLowerCase() === "auditorium"),
    [venues],
  );

  // If user pre-selected Auditorium from Availability, start in AuditoriumPermission mode
  const initialIsAuditorium = useMemo(() => {
    if (!initial?.venueIds?.length || !auditoriumVenue) return false;
    return (
      initial.venueIds.length === 1 &&
      initial.venueIds[0] === auditoriumVenue.id
    );
  }, [initial?.venueIds, auditoriumVenue]);

  const [documentType, setDocumentType] = useState<DocifyDocumentType>(
    initialIsAuditorium ? "AuditoriumPermission" : "RoomPermission",
  );

  // Booking & shared fields
  const [society, setSociety] = useState(selectedOrg?.name ?? "");
  const [eventName, setEventName] = useState("");
  const [eventDescription, setEventDescription] = useState("");
  const [department, setDepartment] = useState("");
  const [audience, setAudience] = useState("");
  const [additionalVenue, setAdditionalVenue] = useState("");

  const [date, setDate] = useState(initial?.date ?? todayISO());
  const [endDate, setEndDate] = useState("");
  const [start, setStart] = useState(initial?.start ?? "10:00");
  const [end, setEnd] = useState(initial?.end ?? "12:00");
  const [sameTime, setSameTime] = useState(true);
  const [dayTimings, setDayTimings] = useState<DayTiming[]>([]);
  const [venueIds, setVenueIds] = useState<string[]>(initial?.venueIds ?? []);

  // Letter fields
  const [letterData, setLetterData] = useState<LetterPdfData>(EMPTY_LETTER_DATA);

  // Preview & action states
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [conflicts, setConflicts] = useState<DatedConflict[]>([]);
  const [actionBusy, setActionBusy] = useState<
    "pdf" | "book" | "both" | null
  >(null);
  const [confirmed, setConfirmed] = useState<ConfirmedBooking | null>(null);
  const urlRef = useRef<string | null>(null);

  // Keep society synced when org changes
  useEffect(() => {
    if (selectedOrg?.name) {
      setSociety(selectedOrg.name);
    }
  }, [selectedOrg?.name]);

  // If initial is Auditorium and venues loaded after mount, switch template
  useEffect(() => {
    if (initialIsAuditorium) {
      setDocumentType("AuditoriumPermission");
    }
  }, [initialIsAuditorium]);

  // Room Permission excludes Auditorium (since Auditorium has its own special form)
  const roomSelectableVenues = useMemo(
    () => venues.filter((v) => v.code.toLowerCase() !== "auditorium"),
    [venues],
  );

  // When switching between RoomPermission and AuditoriumPermission, keep venue selection valid
  function handleDocumentTypeChange(next: DocifyDocumentType) {
    setDocumentType(next);
    setConflicts([]);
    if (next === "AuditoriumPermission" && auditoriumVenue) {
      setVenueIds([auditoriumVenue.id]);
    } else if (next === "RoomPermission" && auditoriumVenue) {
      setVenueIds((prev) => prev.filter((id) => id !== auditoriumVenue.id));
    }
  }

  const rangeDates = useMemo(
    () => (endDate && endDate > date ? datesInRange(date, endDate) : []),
    [date, endDate],
  );

  useEffect(() => {
    if (!rangeDates.length) {
      setDayTimings([]);
      return;
    }
    setDayTimings((previous) =>
      rangeDates.map(
        (d) => previous.find((t) => t.date === d) ?? { date: d, start, end },
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [date, endDate]);

  function toggleVenue(id: string) {
    setVenueIds((prev) =>
      prev.includes(id) ? prev.filter((v) => v !== id) : [...prev, id],
    );
  }

  function setSameTimeMode(value: boolean) {
    setSameTime(value);
    setDayTimings(rangeDates.map((d) => ({ date: d, start, end })));
  }

  function updateDayTiming(
    dateValue: string,
    field: "start" | "end",
    value: string,
  ) {
    setDayTimings((previous) =>
      previous.map((timing) =>
        timing.date === dateValue ? { ...timing, [field]: value } : timing,
      ),
    );
  }

  const selectedVenueCodes = useMemo(
    () =>
      venues
        .filter((v) => venueIds.includes(v.id))
        .map((v) => v.code)
        .sort(),
    [venues, venueIds],
  );

  const formattedPdfDate = useMemo(() => {
    if (rangeDates.length > 1) {
      return `${formatDate(date)} – ${formatDate(endDate)}`;
    }
    return date ? formatDate(date) : "";
  }, [date, endDate, rangeDates.length]);

  const formattedPdfTime = useMemo(() => {
    if (rangeDates.length > 1 && !sameTime && dayTimings.length > 0) {
      return dayTimings
        .map((t) => `${t.date}: ${formatRange(t.start, t.end)}`)
        .join("\n");
    }
    return start && end ? formatRange(start, end) : "";
  }, [start, end, rangeDates.length, sameTime, dayTimings]);

  const roomPdfData: RoomPermissionPdfData = useMemo(
    () => ({
      society,
      eventName,
      eventDescription,
      date: formattedPdfDate,
      time: formattedPdfTime,
      roomNumber: selectedVenueCodes.join(", "),
      department,
      audience,
    }),
    [
      society,
      eventName,
      eventDescription,
      formattedPdfDate,
      formattedPdfTime,
      selectedVenueCodes,
      department,
      audience,
    ],
  );

  const auditoriumPdfData: AuditoriumPermissionPdfData = useMemo(
    () => ({
      society,
      eventName,
      date: formattedPdfDate,
      time: formattedPdfTime,
      additionalVenue,
      eventDescription,
    }),
    [
      society,
      eventName,
      formattedPdfDate,
      formattedPdfTime,
      additionalVenue,
      eventDescription,
    ],
  );

  // Build PDF blob lazily (keeps @react-pdf/renderer out of SSR bundle)
  async function generatePdfBlob(): Promise<Blob> {
    const [{ pdf }, docs] = await Promise.all([
      import("@react-pdf/renderer"),
      import("./Documents"),
    ]);

    if (documentType === "RoomPermission") {
      return pdf(<docs.RoomPermissionDocument formData={roomPdfData} />).toBlob();
    }
    if (documentType === "AuditoriumPermission") {
      return pdf(
        <docs.AuditoriumPermissionDocument formData={auditoriumPdfData} />,
      ).toBlob();
    }
    return pdf(<docs.LetterDocument formData={letterData} />).toBlob();
  }

  // Live debounced preview
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const blob = await generatePdfBlob();
        if (!active) return;
        const nextUrl = URL.createObjectURL(blob);
        const prevUrl = urlRef.current;
        if (prevUrl) {
          window.setTimeout(() => URL.revokeObjectURL(prevUrl), 4000);
        }
        urlRef.current = nextUrl;
        setPdfUrl(nextUrl);
      } catch (error) {
        console.error("Docify PDF preview error:", error);
      }
    }, 450);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [documentType, roomPdfData, auditoriumPdfData, letterData]);

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  async function downloadCurrentPdf() {
    const blob = await generatePdfBlob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    const safeEvent = (eventName || documentType)
      .trim()
      .replace(/[^a-zA-Z0-9_-]+/g, "_");
    a.download = `${safeEvent}_${documentType}.pdf`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }

  async function handleDownloadOnly() {
    setActionBusy("pdf");
    try {
      await downloadCurrentPdf();
      toast.success("Permission PDF downloaded.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not generate PDF.",
      );
    } finally {
      setActionBusy(null);
    }
  }

  async function handleBook(mode: "book" | "both") {
    setConflicts([]);

    if (!eventName.trim()) {
      toast.error("Please enter the Event Name before booking.");
      return;
    }

    const effectiveVenueIds =
      documentType === "AuditoriumPermission" && auditoriumVenue
        ? [auditoriumVenue.id]
        : venueIds;

    if (effectiveVenueIds.length === 0) {
      toast.error("Select at least one venue.");
      return;
    }

    const isRange = Boolean(endDate && endDate > date);
    if (!isAdmin && date < todayISO()) {
      toast.error(`Cannot book a venue for a past date. ${ADMIN_CONTACT_TEXT}.`);
      return;
    }
    if (endDate && endDate < date) {
      toast.error("End date must be on or after the start date.");
      return;
    }

    if (!isAdmin) {
      const disabled = venues
        .filter((v) => effectiveVenueIds.includes(v.id) && v.booking_enabled === false)
        .map((v) => v.code);
      if (disabled.length > 0) {
        toast.error(
          `Booking is currently disabled by Admin for: ${disabled.join(", ")}. ${ADMIN_CONTACT_TEXT}.`,
        );
        return;
      }
    }

    const dates = isRange ? datesInRange(date, endDate) : [date];
    if (dates.length > MAX_RANGE_DAYS) {
      toast.error(`Date range can span at most ${MAX_RANGE_DAYS} days.`);
      return;
    }

    const timings =
      isRange && !sameTime
        ? dayTimings
        : dates.map((d) => ({ date: d, start, end }));

    if (
      timings.length !== dates.length ||
      timings.some((t) => !t.start || !t.end || t.end <= t.start)
    ) {
      toast.error("Each day must have a valid start and end time.");
      return;
    }

    setActionBusy(mode);
    try {
      if (isRange) {
        const found: DatedConflict[] = [];
        for (const timing of timings) {
          const { conflicts: dayConflicts } = await checkConflicts({
            data: {
              date: timing.date,
              start: timing.start,
              end: timing.end,
              venueIds: effectiveVenueIds,
            },
          });
          found.push(
            ...(dayConflicts ?? []).map((c) => ({ ...c, date: timing.date })),
          );
        }
        if (found.length > 0) {
          setConflicts(found);
          toast.error("Range booking rejected — venue clash detected.");
          return;
        }

        const bookingGroupId = crypto.randomUUID();
        let firstId = "";
        for (const timing of timings) {
          const result = await createBooking({
            data: {
              organizationId,
              purpose: eventName.trim(),
              date: timing.date,
              start: timing.start,
              end: timing.end,
              venueIds: effectiveVenueIds,
              bookingGroupId,
            },
          });
          if (result.blocked) {
            toast.error(
              result.blocking_reason ??
                `Submit your previous report before booking. ${ADMIN_CONTACT_TEXT}.`,
            );
            await Promise.all([
              queryClient.invalidateQueries({ queryKey: ["bookings"] }),
              queryClient.invalidateQueries({ queryKey: ["event_reports"] }),
            ]);
            return;
          }
          if (!result.ok) {
            setConflicts(
              (result.conflicts ?? []).map((c) => ({ ...c, date: timing.date })),
            );
            toast.error("Range booking rejected — venue clash detected.");
            return;
          }
          if (!firstId) firstId = result.booking_id ?? "";
        }

        const pdfBlob = await generatePdfBlob();
        if (firstId) {
          try {
            const safeEvent = (eventName || documentType)
              .trim()
              .replace(/[^a-zA-Z0-9_-]+/g, "_");
            const path = await uploadReportFile(
              organizationId,
              firstId,
              "permissions",
              pdfBlob,
              `${safeEvent}_${documentType}.pdf`,
            );
            await attachPdf({ data: { bookingId: firstId, pdfPath: path } });
          } catch (attachErr) {
            console.warn("Could not auto-attach permission PDF:", attachErr);
          }
        }

        if (mode === "both") {
          const dlUrl = URL.createObjectURL(pdfBlob);
          const a = document.createElement("a");
          a.href = dlUrl;
          const safeEvent = (eventName || documentType)
            .trim()
            .replace(/[^a-zA-Z0-9_-]+/g, "_");
          a.download = `${safeEvent}_${documentType}.pdf`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
          URL.revokeObjectURL(dlUrl);
        }

        await queryClient.invalidateQueries({ queryKey: ["bookings"] });
        toast.success(
          mode === "both"
            ? `${dates.length}-day event booked & permission PDF downloaded!`
            : `${dates.length}-day event booked!`,
        );

        setConfirmed({
          reference: firstId.slice(0, 8).toUpperCase(),
          bookingId: firstId,
          clubName: society || selectedOrg?.name || "",
          purpose: eventName.trim() as Purpose,
          date,
          endDate,
          days: dates.length,
          start: timings[0]?.start ?? start,
          end: timings[0]?.end ?? end,
          ...(sameTime ? {} : { timings }),
          venues: venues
            .filter((v) => effectiveVenueIds.includes(v.id))
            .map((v) => v.code)
            .join(", "),
          updated: false,
        });
        return;
      }

      // Single-day booking
      const result = await createBooking({
        data: {
          organizationId,
          purpose: eventName.trim(),
          date,
          start,
          end,
          venueIds: effectiveVenueIds,
        },
      });

      if (result.blocked) {
        toast.error(
          result.blocking_reason ??
            `Submit your previous report before booking. ${ADMIN_CONTACT_TEXT}.`,
        );
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ["bookings"] }),
          queryClient.invalidateQueries({ queryKey: ["event_reports"] }),
        ]);
        return;
      }

      if (!result.ok) {
        setConflicts(result.conflicts ?? []);
        toast.error("Booking rejected — venue clash detected.");
        return;
      }

      const singlePdfBlob = await generatePdfBlob();
      const createdId = result.booking_id ?? "";
      if (createdId) {
        try {
          const safeEvent = (eventName || documentType)
            .trim()
            .replace(/[^a-zA-Z0-9_-]+/g, "_");
          const path = await uploadReportFile(
            organizationId,
            createdId,
            "permissions",
            singlePdfBlob,
            `${safeEvent}_${documentType}.pdf`,
          );
          await attachPdf({ data: { bookingId: createdId, pdfPath: path } });
        } catch (attachErr) {
          console.warn("Could not auto-attach permission PDF:", attachErr);
        }
      }

      if (mode === "both") {
        const dlUrl = URL.createObjectURL(singlePdfBlob);
        const a = document.createElement("a");
        a.href = dlUrl;
        const safeEvent = (eventName || documentType)
          .trim()
          .replace(/[^a-zA-Z0-9_-]+/g, "_");
        a.download = `${safeEvent}_${documentType}.pdf`;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(dlUrl);
      }

      await queryClient.invalidateQueries({ queryKey: ["bookings"] });
      toast.success(
        mode === "both"
          ? "Venue booked & permission PDF downloaded!"
          : "Venue booked successfully!",
      );

      setConfirmed({
        reference: createdId.slice(0, 8).toUpperCase(),
        bookingId: createdId,
        clubName: society || selectedOrg?.name || "",
        purpose: eventName.trim() as Purpose,
        date,
        start,
        end,
        venues: venues
          .filter((v) => effectiveVenueIds.includes(v.id))
          .map((v) => v.code)
          .join(", "),
        updated: false,
      });
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Something went wrong.",
      );
    } finally {
      setActionBusy(null);
    }
  }

  return (
    <TooltipProvider delayDuration={150}>
      <div className="space-y-4">
        {/* Top Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card px-4 py-3 shadow-sm">
          <div className="flex items-center gap-2.5">
            <FileText className="size-5 shrink-0 text-primary" />
            <div>
              <h2 className="text-sm font-semibold leading-tight">
                Docify Permission &amp; Venue Booking
              </h2>
              <p className="text-xs text-muted-foreground">
                Fill once on the left — live permission letter preview updates on the right.
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Label htmlFor="doc-type" className="text-xs font-medium whitespace-nowrap">
              Document Type:
            </Label>
            <Select
              value={documentType}
              onValueChange={(v) => handleDocumentTypeChange(v as DocifyDocumentType)}
            >
              <SelectTrigger id="doc-type" className="h-8 w-[210px] text-xs">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="RoomPermission">Room Permission</SelectItem>
                <SelectItem value="AuditoriumPermission">Auditorium Permission</SelectItem>
                <SelectItem value="Letter">Application Letter</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </div>

        {/* Main Side-by-Side Workspace (50/50 + draggable middle slider) */}
        <div className="rounded-lg bg-muted/50 p-2 lg:h-[calc(100vh-210px)]">
          <SplitPane
            initialLeftPercent={50}
            className="h-full"
            left={
              <div className="h-full min-h-0 overflow-y-auto rounded-lg border border-border bg-card p-5 shadow-md sm:p-6">
            {documentType === "Letter" ? (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <Label htmlFor="letter-to">To,</Label>
                  <Textarea
                    id="letter-to"
                    rows={3}
                    value={letterData.receiver}
                    onChange={(e) =>
                      setLetterData((p) => ({ ...p, receiver: e.target.value }))
                    }
                    placeholder="Dean of Student Affairs, PEC Chandigarh"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="letter-through">Through, (optional)</Label>
                  <Textarea
                    id="letter-through"
                    rows={2}
                    value={letterData.receiver2}
                    onChange={(e) =>
                      setLetterData((p) => ({ ...p, receiver2: e.target.value }))
                    }
                    placeholder="Faculty Advisor / P/I"
                  />
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="letter-date">Date</Label>
                    <Input
                      id="letter-date"
                      type="date"
                      value={letterData.date}
                      onChange={(e) =>
                        setLetterData((p) => ({ ...p, date: e.target.value }))
                      }
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="letter-respected">Respected</Label>
                    <Input
                      id="letter-respected"
                      value={letterData.respected}
                      onChange={(e) =>
                        setLetterData((p) => ({ ...p, respected: e.target.value }))
                      }
                      placeholder="Sir / Ma'am"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="letter-subject">Subject</Label>
                  <Input
                    id="letter-subject"
                    value={letterData.subject}
                    onChange={(e) =>
                      setLetterData((p) => ({ ...p, subject: e.target.value }))
                    }
                    placeholder="Enter letter subject..."
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="letter-message">Message</Label>
                  <Textarea
                    id="letter-message"
                    rows={5}
                    value={letterData.message}
                    onChange={(e) =>
                      setLetterData((p) => ({ ...p, message: e.target.value }))
                    }
                    placeholder="Write your application letter..."
                    className="resize-y"
                  />
                </div>
                <div className="grid gap-3 border-t border-border pt-4 sm:grid-cols-2">
                  {(["signatory1", "signatory2", "signatory3", "signatory4"] as const).map(
                    (key, idx) => (
                      <div key={key} className="space-y-1">
                        <Label htmlFor={key} className="text-xs">
                          Signatory {idx + 1}
                        </Label>
                        <Textarea
                          id={key}
                          rows={2}
                          value={letterData[key]}
                          onChange={(e) =>
                            setLetterData((p) => ({ ...p, [key]: e.target.value }))
                          }
                          placeholder={`Name & designation`}
                        />
                      </div>
                    ),
                  )}
                </div>

                {/* Letter Download button with tooltip underneath */}
                <div className="pt-3 border-t border-border">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        onClick={handleDownloadOnly}
                        disabled={actionBusy !== null}
                        className="w-full"
                      >
                        {actionBusy === "pdf" ? (
                          <Loader2 className="mr-2 size-4 animate-spin" />
                        ) : (
                          <Download className="mr-2 size-4" />
                        )}
                        Download PDF
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent side="bottom" align="center" sideOffset={8} className="max-w-xs text-center">
                      Downloads this printable application letter as a PDF (does not create a venue booking).
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            ) : (
              <div className="space-y-4">
                <div className="border-b border-border pb-3 text-center">
                  <h3 className="font-serif text-base font-bold">
                    PUNJAB ENGINEERING COLLEGE
                  </h3>
                  <p className="text-xs text-muted-foreground">
                    {documentType === "AuditoriumPermission"
                      ? "Performa for Booking of Auditorium"
                      : "Performa for Booking of Lecture Rooms / Tutorial Rooms"}
                  </p>
                </div>

                {/* Club & Event */}
                <div className="space-y-3">
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-society">Name of Club / Society</Label>
                    <Input
                      id="doc-society"
                      value={society}
                      onChange={(e) => setSociety(e.target.value)}
                      placeholder="Club or society name"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="doc-event">
                      Event Name <span className="text-destructive">*</span>
                    </Label>
                    <Input
                      id="doc-event"
                      value={eventName}
                      onChange={(e) => setEventName(e.target.value)}
                      placeholder="Exact event name (used for booking & permission letter)"
                      required
                    />
                  </div>

                  <div className="space-y-1.5">
                    <Label htmlFor="doc-desc">Brief Event Description</Label>
                    <Textarea
                      id="doc-desc"
                      rows={2}
                      value={eventDescription}
                      onChange={(e) => setEventDescription(e.target.value)}
                      placeholder="Briefly describe the event for the permission letter..."
                      className="resize-y"
                    />
                  </div>
                </div>

                {/* Real Date / Multi-day Range */}
                <div className="grid gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-date">Start Date</Label>
                    <Input
                      id="doc-date"
                      type="date"
                      {...(!isAdmin ? { min: todayISO() } : {})}
                      value={date}
                      onChange={(e) => setDate(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="doc-end-date">End Date (optional)</Label>
                    <Input
                      id="doc-end-date"
                      type="date"
                      min={date}
                      value={endDate}
                      onChange={(e) => setEndDate(e.target.value)}
                    />
                  </div>
                </div>

                {/* Time selection (uniform or per-day) */}
                {rangeDates.length > 1 ? (
                  <div className="space-y-3 rounded-md border border-border bg-muted/40 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div>
                        <Label htmlFor="doc-same-time" className="text-xs font-semibold">
                          Same timing for all {rangeDates.length} days
                        </Label>
                        <p className="text-[11px] text-muted-foreground">
                          Grouped as 1 single event in the portal.
                        </p>
                      </div>
                      <Switch
                        id="doc-same-time"
                        checked={sameTime}
                        onCheckedChange={setSameTimeMode}
                      />
                    </div>
                    {sameTime ? (
                      <div className="grid gap-3 sm:grid-cols-2">
                        <div className="space-y-1">
                          <Label htmlFor="doc-start" className="text-xs">Start time</Label>
                          <Input
                            id="doc-start"
                            type="time"
                            step={60}
                            value={start}
                            onChange={(e) => setStart(e.target.value)}
                          />
                        </div>
                        <div className="space-y-1">
                          <Label htmlFor="doc-end" className="text-xs">End time</Label>
                          <Input
                            id="doc-end"
                            type="time"
                            step={60}
                            value={end}
                            onChange={(e) => setEnd(e.target.value)}
                          />
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2">
                        {dayTimings.map((t) => (
                          <div
                            key={t.date}
                            className="grid gap-2 sm:grid-cols-[1fr_1fr_1fr] sm:items-end"
                          >
                            <span className="text-xs font-medium">{formatDate(t.date)}</span>
                            <Input
                              type="time"
                              step={60}
                              value={t.start}
                              onChange={(e) =>
                                updateDayTiming(t.date, "start", e.target.value)
                              }
                            />
                            <Input
                              type="time"
                              step={60}
                              value={t.end}
                              onChange={(e) =>
                                updateDayTiming(t.date, "end", e.target.value)
                              }
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-start">Start Time</Label>
                      <Input
                        id="doc-start"
                        type="time"
                        step={60}
                        value={start}
                        onChange={(e) => setStart(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-end">End Time</Label>
                      <Input
                        id="doc-end"
                        type="time"
                        step={60}
                        value={end}
                        onChange={(e) => setEnd(e.target.value)}
                        required
                      />
                    </div>
                  </div>
                )}

                {/* Multi-venue selection */}
                {documentType === "RoomPermission" ? (
                  <div className="space-y-1.5">
                    <div className="flex items-baseline justify-between">
                      <Label>
                        Venue(s) <span className="text-destructive">*</span>
                      </Label>
                      <span className="text-xs text-muted-foreground">
                        {venueIds.length} selected
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5 rounded-md border border-border bg-muted/40 p-2.5">
                      {roomSelectableVenues.map((venue) => {
                        const selected = venueIds.includes(venue.id);
                        const closedForClubs = venue.booking_enabled === false && !isAdmin;
                        return (
                          <button
                            type="button"
                            key={venue.id}
                            disabled={closedForClubs}
                            title={
                              closedForClubs
                                ? `${venue.code} is currently closed for booking by Admin.`
                                : undefined
                            }
                            onClick={() => toggleVenue(venue.id)}
                            aria-pressed={selected}
                            className={cn(
                              "rounded border px-2.5 py-1 text-xs font-medium transition-colors",
                              closedForClubs
                                ? "cursor-not-allowed border-border bg-muted text-muted-foreground line-through opacity-60"
                                : selected
                                  ? "border-primary bg-primary text-primary-foreground"
                                  : "border-border bg-card text-foreground hover:bg-secondary",
                            )}
                          >
                            {venue.code}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="rounded-md border border-border bg-muted/40 p-3 text-xs">
                      <span className="font-semibold">Venue:</span> Main Auditorium (selected automatically)
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-additional-venue">
                        Additional Venue (optional)
                      </Label>
                      <Input
                        id="doc-additional-venue"
                        value={additionalVenue}
                        onChange={(e) => setAdditionalVenue(e.target.value)}
                        placeholder="e.g., Auditorium Lobby / Green Room / Open Lawn"
                      />
                    </div>
                  </div>
                )}

                {/* Extra Room Permission letter fields */}
                {documentType === "RoomPermission" ? (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-dept">Venue (for letter)</Label>
                      <Input
                        id="doc-dept"
                        value={department}
                        onChange={(e) => setDepartment(e.target.value)}
                        placeholder="e.g., Lecture Hall Block / Academic Block"
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label htmlFor="doc-audience">
                        Expected Participation &amp; Audience
                      </Label>
                      <Input
                        id="doc-audience"
                        value={audience}
                        onChange={(e) => setAudience(e.target.value)}
                        placeholder="e.g., 120 students"
                      />
                    </div>
                  </div>
                ) : null}

                {/* Clash errors */}
                {conflicts.length > 0 ? (
                  <div className="space-y-2 rounded-md border border-destructive/40 bg-destructive/5 p-3">
                    <p className="flex items-center gap-2 text-xs font-semibold text-destructive">
                      <AlertTriangle className="size-4 shrink-0" />
                      Booking rejected — {conflicts.length} clash
                      {conflicts.length > 1 ? "es" : ""} found
                    </p>
                    <ul className="space-y-1 text-xs text-destructive">
                      {conflicts.map((c, i) => (
                        <li key={`${c.venue_code}-${c.date ?? ""}-${i}`}>
                          {c.date ? `${formatDate(c.date)}: ` : ""}
                          {c.venue_code} is already booked by {c.org_abbr},{" "}
                          {formatRange(c.start_time, c.end_time)}.
                        </li>
                      ))}
                    </ul>
                  </div>
                ) : null}

                {/* 3 Action Buttons with tooltips appearing BELOW each button */}
                <div className="grid gap-2 border-t border-border pt-4 pb-2 sm:grid-cols-3">
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={actionBusy !== null}
                        onClick={handleDownloadOnly}
                        className="h-auto min-h-9 py-2 text-xs"
                      >
                        {actionBusy === "pdf" ? (
                          <Loader2 className="mr-1.5 size-3.5 shrink-0 animate-spin" />
                        ) : (
                          <FileDown className="mr-1.5 size-3.5 shrink-0" />
                        )}
                        <span className="leading-tight">Download PDF Only</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      align="center"
                      sideOffset={8}
                      className="max-w-[210px] text-center"
                    >
                      Downloads the printable permission letter PDF without creating a venue booking.
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={actionBusy !== null}
                        onClick={() => handleBook("book")}
                        className="h-auto min-h-9 py-2 text-xs"
                      >
                        {actionBusy === "book" ? (
                          <Loader2 className="mr-1.5 size-3.5 shrink-0 animate-spin" />
                        ) : (
                          <CalendarCheck2 className="mr-1.5 size-3.5 shrink-0" />
                        )}
                        <span className="leading-tight">Confirm Booking Only</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      align="center"
                      sideOffset={8}
                      className="max-w-[210px] text-center"
                    >
                      Checks clashes and reserves the venue(s) in the portal without downloading a PDF.
                    </TooltipContent>
                  </Tooltip>

                  <Tooltip>
                    <TooltipTrigger asChild>
                      <Button
                        type="button"
                        size="sm"
                        disabled={actionBusy !== null}
                        onClick={() => handleBook("both")}
                        className="h-auto min-h-9 py-2 text-xs"
                      >
                        {actionBusy === "both" ? (
                          <Loader2 className="mr-1.5 size-3.5 shrink-0 animate-spin" />
                        ) : (
                          <Download className="mr-1.5 size-3.5 shrink-0" />
                        )}
                        <span className="leading-tight">Confirm &amp; Download PDF</span>
                      </Button>
                    </TooltipTrigger>
                    <TooltipContent
                      side="bottom"
                      align="center"
                      sideOffset={8}
                      className="max-w-[220px] text-center"
                    >
                      Checks clashes, books the venue(s) in the portal, and downloads the permission PDF in one step.
                    </TooltipContent>
                  </Tooltip>
                </div>
              </div>
            )}
              </div>
            }
            right={
              <div className="flex h-full min-h-[540px] flex-col overflow-hidden rounded-lg border border-border bg-white shadow-md lg:min-h-0">
                {pdfUrl ? (
                  <PaperViewer url={pdfUrl} />
                ) : (
                  <div className="flex h-full min-h-[480px] items-center justify-center">
                    <div className="animate-pulse text-sm text-gray-500">
                      Generating PDF Preview...
                    </div>
                  </div>
                )}
              </div>
            }
          />
        </div>

        <BookingConfirmation
          booking={confirmed}
          onClose={() => setConfirmed(null)}
        />
      </div>
    </TooltipProvider>
  );
}

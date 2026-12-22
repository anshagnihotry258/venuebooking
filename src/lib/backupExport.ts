import JSZip from "jszip";
import { supabase } from "@/integrations/supabase/client";
import { REPORT_BUCKET } from "@/lib/campus";
import {
  groupBookings,
  type BookingRow,
  type EventReportRow,
  type Organization,
  type SanctionRow,
  type Venue,
} from "@/lib/data";
import type { SanctionFormData } from "@/sanction/types";

export type BackupProgress = {
  percent: number;
  message: string;
};

export type BackupOptions = {
  fromDate: string; // YYYY-MM-DD
  toDate: string; // YYYY-MM-DD
  includeSanctionPdfs: boolean;
  orgs: Organization[];
  venues: Venue[];
  bookings: BookingRow[];
  reports: EventReportRow[];
  sanctions: SanctionRow[];
  onProgress?: (progress: BackupProgress) => void;
};

export type BackupResult = {
  fileName: string;
  clubCount: number;
  eventCount: number;
  sanctionCount: number;
  filesDownloaded: number;
  warningsCount: number;
};

function sanitizeName(value: string, fallback = "item"): string {
  const cleaned = value
    .replace(/[<>:"/\\|?*\x00-\x1F]/g, "_")
    .replace(/\s+/g, "_")
    .replace(/_+/g, "_")
    .replace(/^[_.\s]+|[_.\s]+$/g, "")
    .slice(0, 60);
  return cleaned || fallback;
}

function getExtension(path: string, fallback = "bin"): string {
  const base = path.split("?")[0] ?? "";
  const dot = base.lastIndexOf(".");
  if (dot === -1 || dot === base.length - 1) return fallback;
  const ext = base.slice(dot + 1).toLowerCase().replace(/[^a-z0-9]/g, "");
  return ext || fallback;
}

function getBasename(path: string, fallback: string): string {
  const clean = path.split("?")[0] ?? "";
  const parts = clean.split("/");
  return sanitizeName(parts[parts.length - 1] ?? fallback, fallback);
}

function csvCell(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function toCsv(headers: string[], rows: unknown[][]): string {
  return [
    headers.map(csvCell).join(","),
    ...rows.map((row) => row.map(csvCell).join(",")),
  ].join("\r\n");
}

function isoDatePart(value: string | null | undefined): string {
  if (!value) return "";
  return value.slice(0, 10);
}

function inDateRange(dateStr: string, fromDate: string, toDate: string): boolean {
  const d = isoDatePart(dateStr);
  if (!d) return false;
  if (fromDate && d < fromDate) return false;
  if (toDate && d > toDate) return false;
  return true;
}

export function getEarliestBackupDate(
  bookings: BookingRow[],
  reports: EventReportRow[],
  sanctions: SanctionRow[],
): string {
  const candidates: string[] = [];
  for (const b of bookings) {
    if (b.date) candidates.push(isoDatePart(b.date));
  }
  for (const r of reports) {
    if (r.created_at) candidates.push(isoDatePart(r.created_at));
  }
  for (const s of sanctions) {
    if (s.created_at) candidates.push(isoDatePart(s.created_at));
  }
  candidates.sort();
  return candidates[0] || new Date().toISOString().slice(0, 10);
}

function formatSanctionText(s: SanctionRow): string {
  const items = (s.expenditure_items ?? [])
    .map(
      (item, idx) =>
        `  ${idx + 1}. ${item.description || "-"} | Qty: ${item.quantity} | Cost: Rs. ${item.cost} | Justification: ${item.justification || "-"}`,
    )
    .join("\n");

  return [
    "=== SANCTION DETAILS ===",
    `Club / Society: ${s.club_name || "-"}`,
    `Event Name: ${s.event_name || "-"}`,
    `Event Date: ${s.event_date || "-"}`,
    `Venue(s): ${s.venues || "-"}`,
    `Time: ${s.time_text || "-"}`,
    `Status: ${s.status}`,
    `Details Signed by Club Secretary: ${s.details_signed}`,
    `Total Amount: Rs. ${Number(s.total_amount || 0).toFixed(2)}`,
    `Fund Source: ${s.fund_source || "-"}`,
    `Advance Amount: ${s.advance_amount || "-"}`,
    `Recipient Name: ${s.recipient_name || "-"}`,
    `Linked Booking ID: ${s.booking_id || "None"}`,
    `Created At: ${s.created_at}`,
    `Updated At: ${s.updated_at}`,
    "",
    "--- Brief Event Description ---",
    s.event_description || "(none)",
    "",
    "--- Expenditure Items ---",
    items || "  (none)",
    "",
  ].join("\n");
}

function toSanctionFormData(s: SanctionRow): SanctionFormData {
  return {
    clubName: s.club_name || "",
    eventName: s.event_name || "",
    eventDate: s.event_date || "",
    venues: s.venues || "",
    time: s.time_text || "",
    eventDescription: s.event_description || "",
    detailsSigned: s.details_signed === "YES" ? "YES" : "NO",
    expenditureItems: Array.isArray(s.expenditure_items) ? s.expenditure_items : [],
    fundSource: s.fund_source || "",
    advanceAmount: s.advance_amount || "",
    recipientName: s.recipient_name || "",
    totalAmount: Number(s.total_amount) || 0,
  };
}

async function downloadStorageBlob(path: string): Promise<Blob> {
  const { data, error } = await supabase.storage.from(REPORT_BUCKET).download(path);
  if (error || !data) {
    throw error ?? new Error(`Failed to download ${path}`);
  }
  return data;
}

export async function generateBackupZip(options: BackupOptions): Promise<BackupResult> {
  const {
    fromDate,
    toDate,
    includeSanctionPdfs,
    orgs,
    venues,
    bookings,
    reports,
    sanctions,
    onProgress,
  } = options;

  const report = (percent: number, message: string) => onProgress?.({ percent, message });
  report(5, "Preparing booking, report, and sanction records…");

  const orgById = new Map(orgs.map((o) => [o.id, o]));
  const warnings: string[] = [];

  const allGroups = groupBookings(bookings);
  const filteredGroups = allGroups.filter((g) =>
    g.bookings.some((item) => inDateRange(item.date, fromDate, toDate)),
  );
  const filteredSanctions = sanctions.filter((s) =>
    inDateRange(s.created_at || s.event_date, fromDate, toDate),
  );

  const rootFolderName = `PEC_Backup_${fromDate || "start"}_to_${toDate || "today"}`;
  const zip = new JSZip();
  const root = zip.folder(rootFolderName)!;

  // Build summaries
  const clubsWithActivity = new Set<string>();
  const clubFolderCache = new Map<string, JSZip>();

  const getClubFolder = (orgId: string | null, fallbackName?: string) => {
    const org = orgId ? orgById.get(orgId) : undefined;
    const key = org?.id ?? `unlinked_${fallbackName || "Unknown"}`;
    const cached = clubFolderCache.get(key);
    if (cached) return cached;
    const label = org
      ? sanitizeName(org.abbreviation || org.name, "CLUB")
      : sanitizeName(fallbackName || "UNLINKED_CLUB", "UNLINKED_CLUB");
    clubsWithActivity.add(key);
    const folder = root.folder(label)!;
    clubFolderCache.set(key, folder);
    return folder;
  };

  // Lazy-load react-pdf only if needed
  let renderSanctionPdf: ((data: SanctionFormData) => Promise<Blob>) | null = null;
  if (includeSanctionPdfs && filteredSanctions.length > 0) {
    report(10, "Loading PDF generator for sanctions…");
    const [{ pdf }, { SanctionDocument }] = await Promise.all([
      import("@react-pdf/renderer"),
      import("@/sanction/SanctionDocument"),
    ]);
    renderSanctionPdf = async (data: SanctionFormData) =>
      pdf(SanctionDocument({ formData: data })).toBlob();
  }

  // Match reports & sanctions to booking groups
  const usedSanctionIds = new Set<string>();

  const groupMatchesReport = (groupBookingIds: Set<string>, groupId: string | null, r: EventReportRow) => {
    if (groupBookingIds.has(r.booking_id)) return true;
    if (groupId && r.booking_group_id && r.booking_group_id === groupId) return true;
    return false;
  };

  const groupMatchesSanction = (
    groupBookingIds: Set<string>,
    groupId: string | null,
    s: SanctionRow,
  ) => {
    if (s.booking_id && groupBookingIds.has(s.booking_id)) return true;
    if (groupId && s.booking_group_id && s.booking_group_id === groupId) return true;
    return false;
  };

  const totalSteps = Math.max(1, filteredGroups.length + filteredSanctions.length);
  let completedSteps = 0;
  let filesDownloaded = 0;

  // Process each booking group (event)
  for (const group of filteredGroups) {
    completedSteps += 1;
    const pct = 12 + Math.round((completedSteps / totalSteps) * 70);
    const org = orgById.get(group.primary.organization_id);
    const clubLabel = org?.abbreviation || org?.name || "CLUB";
    report(pct, `Packing ${clubLabel} — ${group.primary.purpose} (${completedSteps}/${totalSteps})…`);

    const clubFolder = getClubFolder(group.primary.organization_id, clubLabel);
    const groupBookingIds = new Set(group.bookings.map((i) => i.id));
    const groupId = group.primary.booking_group_id;

    const venueCodes = group.venueCodes.slice(0, 3).join("-") || "venue";
    const eventFolderBase = sanitizeName(
      `${group.primary.date}_${group.primary.purpose}_${venueCodes}`,
      "event",
    );
    const eventFolder = clubFolder.folder(
      `${eventFolderBase}_${group.primary.id.slice(0, 6)}`,
    )!;

    const matchedReports = reports.filter((r) =>
      groupMatchesReport(groupBookingIds, groupId, r),
    );
    const matchedSanctions = filteredSanctions.filter((s) =>
      groupMatchesSanction(groupBookingIds, groupId, s),
    );
    for (const s of matchedSanctions) usedSanctionIds.add(s.id);

    // Event details text file
    const scheduleLines = group.bookings
      .map(
        (item) =>
          `  - ${item.date} | ${item.start_time.slice(0, 5)}–${item.end_time.slice(0, 5)} | Status: ${item.status} | Venues: ${
            item.booking_venues
              .map((bv) => bv.venues?.code)
              .filter(Boolean)
              .join(", ") || "-"
          }`,
      )
      .join("\n");

    const reportLines = matchedReports.map((r, idx) =>
      [
        `--- Report / Cancellation #${idx + 1} ---`,
        `Type: ${r.submission_type}`,
        `Status: ${r.status}`,
        `Submitted At: ${r.created_at}`,
        `Reviewed At: ${r.reviewed_at || "Not yet"}`,
        `Admin Notes: ${r.admin_notes || "-"}`,
        `POCs: ${r.pocs || "-"}`,
        `Video Link: ${r.video_link || "-"}`,
        `Cancellation Phrase: ${r.cancellation_phrase || "-"}`,
        `Description:\n${r.description || "(none)"}`,
        "",
      ].join("\n"),
    );

    const detailsText = [
      "=== EVENT / PERMISSION DETAILS ===",
      `Club / Society: ${org ? `${org.name} (${org.abbreviation})` : clubLabel}`,
      `Event / Purpose: ${group.primary.purpose}`,
      `Overall Status: ${group.overallStatus}`,
      `Event Done (checked by club): ${group.eventDone ? "YES" : "NO"}`,
      `Permission Signed (checked by admin): ${group.permissionSigned ? "YES" : "NO"}`,
      `Booking ID: ${group.primary.id}`,
      `Group ID: ${groupId || "Single-day"}`,
      `Venues: ${group.venueCodes.join(", ") || "-"}`,
      `Attached Permission PDF: ${group.primary.permission_pdf_path || "None"}`,
      "",
      "--- Schedule ---",
      scheduleLines,
      "",
      ...(reportLines.length > 0 ? reportLines : ["--- Reports ---\nNo report submitted yet.\n"]),
    ].join("\n");

    eventFolder.file("details.txt", detailsText);

    // Download attached permission PDF (check all items in group)
    const permPdfPath = group.bookings.find((i) => i.permission_pdf_path)?.permission_pdf_path;
    if (permPdfPath) {
      try {
        const blob = await downloadStorageBlob(permPdfPath);
        eventFolder.file("permission_letter.pdf", blob);
        filesDownloaded += 1;
      } catch (err) {
        warnings.push(
          `Permission PDF failed (${clubLabel} / ${group.primary.purpose}): ${
            err instanceof Error ? err.message : permPdfPath
          }`,
        );
      }
    }

    // Download report files
    for (let i = 0; i < matchedReports.length; i += 1) {
      const r = matchedReports[i]!;
      const suffix = matchedReports.length > 1 ? `_${i + 1}` : "";

      if (r.pdf_path) {
        try {
          const blob = await downloadStorageBlob(r.pdf_path);
          eventFolder.file(`event_report${suffix}.pdf`, blob);
          filesDownloaded += 1;
        } catch (err) {
          warnings.push(
            `Report PDF failed (${clubLabel} / ${group.primary.purpose}): ${
              err instanceof Error ? err.message : r.pdf_path
            }`,
          );
        }
      }

      if (r.sanction_photo_path) {
        try {
          const blob = await downloadStorageBlob(r.sanction_photo_path);
          const ext = getExtension(r.sanction_photo_path, "jpg");
          eventFolder.file(`sanction_photo${suffix}.${ext}`, blob);
          filesDownloaded += 1;
        } catch (err) {
          warnings.push(
            `Sanction photo failed (${clubLabel} / ${group.primary.purpose}): ${
              err instanceof Error ? err.message : r.sanction_photo_path
            }`,
          );
        }
      }

      if (Array.isArray(r.image_paths) && r.image_paths.length > 0) {
        const imgFolder = eventFolder.folder(`event_images${suffix}`)!;
        for (let j = 0; j < r.image_paths.length; j += 1) {
          const imgPath = r.image_paths[j]!;
          try {
            const blob = await downloadStorageBlob(imgPath);
            imgFolder.file(`${j + 1}_${getBasename(imgPath, "image.jpg")}`, blob);
            filesDownloaded += 1;
          } catch (err) {
            warnings.push(
              `Event image failed (${clubLabel} / ${group.primary.purpose}): ${
                err instanceof Error ? err.message : imgPath
              }`,
            );
          }
        }
      }
    }

    // Save matched sanctions inside this event folder
    for (let i = 0; i < matchedSanctions.length; i += 1) {
      const s = matchedSanctions[i]!;
      const suffix = matchedSanctions.length > 1 ? `_${i + 1}` : "";
      eventFolder.file(`sanction${suffix}.txt`, formatSanctionText(s));
      if (renderSanctionPdf) {
        try {
          const pdfBlob = await renderSanctionPdf(toSanctionFormData(s));
          eventFolder.file(`sanction${suffix}.pdf`, pdfBlob);
          filesDownloaded += 1;
        } catch (err) {
          warnings.push(
            `Sanction PDF render failed (${clubLabel} / ${s.event_name}): ${
              err instanceof Error ? err.message : "unknown error"
            }`,
          );
        }
      }
    }
  }

  // Process unlinked sanctions
  const unlinkedSanctions = filteredSanctions.filter((s) => !usedSanctionIds.has(s.id));
  for (const s of unlinkedSanctions) {
    completedSteps += 1;
    const pct = 12 + Math.round((completedSteps / totalSteps) * 70);
    report(pct, `Packing unlinked sanction — ${s.event_name || s.club_name}…`);

    const clubFolder = getClubFolder(s.organization_id, s.club_name);
    const unlinkedFolder = clubFolder.folder("Unlinked_Sanctions")!;
    const baseName = sanitizeName(
      `sanction_${s.event_date || isoDatePart(s.created_at)}_${s.event_name || "form"}_${s.id.slice(0, 6)}`,
      "sanction",
    );
    unlinkedFolder.file(`${baseName}.txt`, formatSanctionText(s));
    if (renderSanctionPdf) {
      try {
        const pdfBlob = await renderSanctionPdf(toSanctionFormData(s));
        unlinkedFolder.file(`${baseName}.pdf`, pdfBlob);
        filesDownloaded += 1;
      } catch (err) {
        warnings.push(
          `Unlinked sanction PDF render failed (${s.club_name} / ${s.event_name}): ${
            err instanceof Error ? err.message : "unknown error"
          }`,
        );
      }
    }
  }

  // Summary CSVs at Layer 1
  report(85, "Writing summary CSV files…");

  root.file(
    "summary_clubs.csv",
    toCsv(
      [
        "Abbreviation",
        "Name",
        "Category",
        "Blacklisted",
        "Blacklist Reason",
        "Total Events (Range)",
        "Workshops (Range)",
        "Events Done (Range)",
        "Cancelled (Range)",
        "Pending Reports",
        "Approved Reports",
        "Sanction Count (Range)",
        "Total Sanction Amount (INR)",
      ],
      orgs.map((org) => {
        const orgGroups = filteredGroups.filter((g) => g.primary.organization_id === org.id);
        const confirmed = orgGroups.filter((g) => g.overallStatus === "confirmed");
        const cancelled = orgGroups.filter((g) => g.overallStatus === "cancelled");
        const workshops = confirmed.filter((g) =>
          g.primary.purpose.toLowerCase().includes("workshop"),
        ).length;
        const done = confirmed.filter((g) => g.eventDone).length;
        const orgReports = reports.filter(
          (r) => r.organization_id === org.id && inDateRange(r.created_at, fromDate, toDate),
        );
        const pendingReports = orgReports.filter((r) => r.status === "pending").length;
        const approvedReports = orgReports.filter((r) => r.status === "approved").length;
        const orgSanctions = filteredSanctions.filter((s) => s.organization_id === org.id);
        const totalSanctionAmount = orgSanctions.reduce(
          (sum, s) => sum + (Number(s.total_amount) || 0),
          0,
        );
        return [
          org.abbreviation,
          org.name,
          org.category,
          org.is_blacklisted ? "YES" : "NO",
          org.blacklist_reason || "",
          orgGroups.length,
          workshops,
          done,
          cancelled.length,
          pendingReports,
          approvedReports,
          orgSanctions.length,
          totalSanctionAmount.toFixed(2),
        ];
      }),
    ),
  );

  root.file(
    "summary_bookings.csv",
    toCsv(
      [
        "Booking ID",
        "Group ID",
        "Club",
        "Event / Purpose",
        "Date",
        "Start Time",
        "End Time",
        "Venues",
        "Status",
        "Event Done",
        "Permission Signed",
        "Permission PDF Path",
      ],
      filteredGroups.flatMap((g) =>
        g.bookings.map((item) => [
          item.id,
          item.booking_group_id || "",
          orgById.get(item.organization_id)?.abbreviation || item.organization_id,
          item.purpose,
          item.date,
          item.start_time.slice(0, 5),
          item.end_time.slice(0, 5),
          item.booking_venues
            .map((bv) => bv.venues?.code)
            .filter(Boolean)
            .join(" / "),
          item.status,
          item.event_done ? "YES" : "NO",
          item.permission_signed ? "YES" : "NO",
          item.permission_pdf_path || "",
        ]),
      ),
    ),
  );

  root.file(
    "summary_sanctions.csv",
    toCsv(
      [
        "Sanction ID",
        "Club",
        "Event Name",
        "Event Date",
        "Venues",
        "Time",
        "Total Amount (INR)",
        "Fund Source",
        "Advance Amount",
        "Recipient",
        "Status",
        "Linked Booking ID",
        "Created At",
      ],
      filteredSanctions.map((s) => [
        s.id,
        s.club_name,
        s.event_name,
        s.event_date,
        s.venues,
        s.time_text,
        Number(s.total_amount || 0).toFixed(2),
        s.fund_source,
        s.advance_amount,
        s.recipient_name,
        s.status,
        s.booking_id || "",
        s.created_at,
      ]),
    ),
  );

  root.file(
    "summary_venues.csv",
    toCsv(
      ["Code", "Label", "Booking Enabled"],
      venues.map((v) => [v.code, v.label, v.booking_enabled === false ? "OFF" : "ON"]),
    ),
  );

  if (warnings.length > 0) {
    root.file(
      "backup_notes.txt",
      [
        "Some files could not be downloaded or rendered during this backup:",
        "",
        ...warnings.map((w, i) => `${i + 1}. ${w}`),
      ].join("\n"),
    );
  }

  report(90, "Compressing backup zip…");
  const blob = await zip.generateAsync(
    { type: "blob", compression: "DEFLATE", compressionOptions: { level: 6 } },
    (metadata) => {
      report(90 + Math.round(metadata.percent * 0.09), "Compressing backup zip…");
    },
  );

  const fileName = `${rootFolderName}.zip`;
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);

  report(100, "Backup downloaded!");

  return {
    fileName,
    clubCount: clubsWithActivity.size,
    eventCount: filteredGroups.length,
    sanctionCount: filteredSanctions.length,
    filesDownloaded,
    warningsCount: warnings.length,
  };
}

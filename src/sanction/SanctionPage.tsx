import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FilePlus2, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

import { SplitPane } from "@/components/SplitPane";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { deleteSanctionFn, saveSanctionFn } from "@/lib/booking.functions";
import { ADMIN_CONTACT_TEXT } from "@/lib/campus";
import { useSanctions, type SanctionRow } from "@/lib/data";
import { useSession } from "@/lib/session";
import { PaperViewer } from "./PaperViewer";
import { SanctionForm } from "./SanctionForm";
import { EMPTY_SANCTION_DATA, type SanctionFormData } from "./types";

const STORAGE_KEY = "pec-sanction-form-data-v2";

export type SanctionPrefill = {
  bookingId?: string | undefined;
  clubName?: string | undefined;
  eventName?: string | undefined;
  eventDate?: string | undefined;
  venues?: string | undefined;
  time?: string | undefined;
};

export function SanctionPage({ prefill }: { prefill?: SanctionPrefill }) {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const { data: sanctions = [], isLoading: sanctionsLoading } = useSanctions();
  const saveSanction = useServerFn(saveSanctionFn);
  const deleteSanction = useServerFn(deleteSanctionFn);

  const [formData, setFormData] = useState<SanctionFormData>(EMPTY_SANCTION_DATA);
  const [activeSanctionId, setActiveSanctionId] = useState<string | null>(null);
  const [linkedBookingId, setLinkedBookingId] = useState<string | null>(null);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const urlRef = useRef<string | null>(null);

  const loginOrgName = session?.isAdmin ? "" : (session?.organization?.name ?? "");
  const lockClubName = Boolean(loginOrgName);

  const hasPrefill = Boolean(
    prefill?.bookingId ||
      prefill?.eventName ||
      prefill?.eventDate ||
      prefill?.venues ||
      prefill?.time,
  );

  // Always lock club name to the logged-in club once session loads (admins can edit freely)
  useEffect(() => {
    if (!loginOrgName) return;
    setFormData((prev) =>
      prev.clubName === loginOrgName ? prev : { ...prev, clubName: loginOrgName },
    );
  }, [loginOrgName]);

  // Apply one-click prefill from booking if present, else load session draft
  useEffect(() => {
    if (hasPrefill) {
      setActiveSanctionId(null);
      setLinkedBookingId(prefill?.bookingId ?? null);
      const prefilled: SanctionFormData = {
        ...EMPTY_SANCTION_DATA,
        clubName: loginOrgName || prefill?.clubName || session?.organization?.name || "",
        eventName: prefill?.eventName ?? "",
        eventDate: prefill?.eventDate ?? "",
        venues: prefill?.venues ?? "",
        time: prefill?.time ?? "",
      };
      setFormData(prefilled);
      return;
    }

    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SanctionFormData>;
        setFormData({
          ...EMPTY_SANCTION_DATA,
          ...parsed,
          clubName: loginOrgName || parsed.clubName || session?.organization?.name || "",
        });
        return;
      }
    } catch {
      // ignore invalid session data
    }

    if (loginOrgName || session?.organization?.name) {
      setFormData((prev) =>
        prev.clubName && !loginOrgName
          ? prev
          : { ...prev, clubName: loginOrgName || session?.organization?.name || "" },
      );
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    hasPrefill,
    loginOrgName,
    prefill?.bookingId,
    prefill?.clubName,
    prefill?.eventName,
    prefill?.eventDate,
    prefill?.venues,
    prefill?.time,
  ]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      try {
        const [{ pdf }, { SanctionDocument }] = await Promise.all([
          import("@react-pdf/renderer"),
          import("./SanctionDocument"),
        ]);
        const blob = await pdf(<SanctionDocument formData={formData} />).toBlob();
        if (!active) return;
        const nextUrl = URL.createObjectURL(blob);
        const prevUrl = urlRef.current;
        if (prevUrl) {
          window.setTimeout(() => URL.revokeObjectURL(prevUrl), 4000);
        }
        urlRef.current = nextUrl;
        setPdfUrl(nextUrl);
      } catch (err) {
        console.error("PDF generation error", err);
      }
    }, 400);

    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [formData]);

  useEffect(() => {
    return () => {
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, []);

  function handleFormDataChange(data: SanctionFormData) {
    const next = loginOrgName ? { ...data, clubName: loginOrgName } : data;
    setFormData(next);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
  }

  async function persistSanction(status: "draft" | "saved") {
    const orgId = session?.organization?.id ?? null;
    const res = await saveSanction({
      data: {
        id: activeSanctionId,
        organizationId: orgId,
        bookingId: linkedBookingId,
        clubName: loginOrgName || formData.clubName,
        eventName: formData.eventName,
        eventDate: formData.eventDate,
        venues: formData.venues,
        timeText: formData.time,
        eventDescription: formData.eventDescription,
        detailsSigned: formData.detailsSigned,
        expenditureItems: formData.expenditureItems,
        totalAmount: formData.totalAmount,
        fundSource: formData.fundSource,
        advanceAmount: formData.advanceAmount,
        recipientName: formData.recipientName,
        status,
      },
    });
    setActiveSanctionId(res.id);
    await queryClient.invalidateQueries({ queryKey: ["sanctions"] });
    return res.id;
  }

  async function handleSaveDraft(status: "draft" | "saved" = "draft") {
    setSaving(true);
    try {
      await persistSanction(status);
      toast.success(status === "saved" ? "Sanction saved to history." : "Draft saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save sanction.");
    } finally {
      setSaving(false);
    }
  }

  async function handleSubmit() {
    try {
      setIsSubmitting(true);
      // Save to Supabase history best-effort on download
      try {
        await persistSanction("saved");
      } catch (saveErr) {
        console.warn("Could not save sanction to history:", saveErr);
      }

      const [{ pdf }, { SanctionDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./SanctionDocument"),
      ]);
      const blob = await pdf(<SanctionDocument formData={formData} />).toBlob();

      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `${(formData.clubName || "Event").trim().replace(/\s+/g, "_")}_Sanction_Form.pdf`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      toast.success("Sanction PDF downloaded & saved to history.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error downloading sanction");
    } finally {
      setIsSubmitting(false);
    }
  }

  function handleLoadSanction(row: SanctionRow) {
    setActiveSanctionId(row.id);
    setLinkedBookingId(row.booking_id);
    setFormData({
      clubName: loginOrgName || row.club_name,
      eventName: row.event_name,
      eventDate: row.event_date,
      venues: row.venues,
      time: row.time_text,
      eventDescription: row.event_description,
      detailsSigned: row.details_signed === "YES" ? "YES" : "NO",
      expenditureItems: row.expenditure_items ?? [],
      fundSource: row.fund_source,
      advanceAmount: row.advance_amount,
      recipientName: row.recipient_name,
      totalAmount: Number(row.total_amount) || 0,
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
    toast.success(`Loaded "${row.event_name || "Untitled Sanction"}"`);
  }

  function handleNewSanction() {
    setActiveSanctionId(null);
    setLinkedBookingId(null);
    const fresh: SanctionFormData = {
      ...EMPTY_SANCTION_DATA,
      clubName: loginOrgName || session?.organization?.name || "",
    };
    setFormData(fresh);
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }

  async function handleDeleteSanction(id: string) {
    if (!window.confirm("Delete this saved sanction? This cannot be undone.")) return;
    setDeletingId(id);
    try {
      await deleteSanction({ data: { sanctionId: id } });
      if (activeSanctionId === id) setActiveSanctionId(null);
      await queryClient.invalidateQueries({ queryKey: ["sanctions"] });
      toast.success("Sanction deleted.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not delete sanction.");
    } finally {
      setDeletingId(null);
    }
  }

  return (
    <div className="space-y-4">
      {/* Compact toolbar for saving / starting fresh */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5 shadow-sm">
        <div className="flex items-center gap-2 text-xs sm:text-sm">
          <span className="font-semibold">
            {activeSanctionId ? "Editing Saved Sanction" : "New Sanction Form"}
          </span>
          {linkedBookingId ? (
            <Badge variant="outline">Linked to Booking</Badge>
          ) : null}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleNewSanction}
          >
            <FilePlus2 className="mr-1.5 size-3.5" />
            New
          </Button>
          <Button
            type="button"
            size="sm"
            variant="secondary"
            disabled={saving}
            onClick={() => handleSaveDraft("draft")}
          >
            {saving ? (
              <Loader2 className="mr-1.5 size-3.5 animate-spin" />
            ) : (
              <Save className="mr-1.5 size-3.5" />
            )}
            {activeSanctionId ? "Update Draft" : "Save Draft"}
          </Button>
        </div>
      </div>

      {/* 50/50 Split Pane with draggable slider */}
      <div className="rounded-lg bg-gray-100 p-2 dark:bg-muted/40 lg:h-[calc(100vh-190px)]">
        <SplitPane
          initialLeftPercent={50}
          className="h-full"
          left={
            <div className="h-full min-h-0 overflow-y-auto rounded-lg border border-gray-300 bg-white p-5 shadow-lg sm:p-8">
              <SanctionForm
                formData={formData}
                onFormDataChange={handleFormDataChange}
                onSubmit={handleSubmit}
                isSubmitting={isSubmitting}
                lockClubName={lockClubName}
              />
            </div>
          }
          right={
            <div className="flex h-full min-h-[540px] flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg lg:min-h-0">
              {pdfUrl ? (
                <PaperViewer url={pdfUrl} />
              ) : (
                <div className="flex h-full items-center justify-center">
                  <div className="animate-pulse text-sm text-gray-500">
                    Generating PDF Preview...
                  </div>
                </div>
              )}
            </div>
          }
        />
      </div>

      {/* Saved Sanctions History */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">
            {session?.isAdmin ? "All Saved Sanctions" : "Saved Sanctions & Drafts"}
          </CardTitle>
          <CardDescription>
            Reopen, edit, or re-download previously saved financial sanction forms anytime.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  {session?.isAdmin ? <TableHead>Club</TableHead> : null}
                  <TableHead>Event Name</TableHead>
                  <TableHead>Date / Venue</TableHead>
                  <TableHead className="text-right">Total Amount</TableHead>
                  <TableHead>Status</TableHead>
                  <TableHead className="text-right">Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {sanctionsLoading ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      Loading saved sanctions…
                    </TableCell>
                  </TableRow>
                ) : sanctions.length === 0 ? (
                  <TableRow>
                    <TableCell colSpan={6} className="text-muted-foreground">
                      No saved sanctions yet. Click <strong>Save Draft</strong> or{" "}
                      <strong>Download PDF</strong> to save one.
                    </TableCell>
                  </TableRow>
                ) : (
                  sanctions.map((s) => (
                    <TableRow key={s.id}>
                      {session?.isAdmin ? (
                        <TableCell className="font-semibold">
                          {s.organizations?.abbreviation ?? s.club_name}
                        </TableCell>
                      ) : null}
                      <TableCell className="max-w-[220px] truncate font-medium">
                        {s.event_name || "Untitled Sanction"}
                      </TableCell>
                      <TableCell className="max-w-[220px] truncate text-xs text-muted-foreground">
                        {[s.event_date, s.venues].filter(Boolean).join(" · ") || "—"}
                      </TableCell>
                      <TableCell className="text-right font-medium whitespace-nowrap">
                        ₹{Number(s.total_amount || 0).toFixed(2)}
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={s.status === "saved" ? "secondary" : "outline"}
                          className="capitalize"
                        >
                          {s.status}
                        </Badge>
                      </TableCell>
                      <TableCell className="space-x-1 text-right whitespace-nowrap">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleLoadSanction(s)}
                        >
                          Open &amp; Edit
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={deletingId === s.id}
                          onClick={() => handleDeleteSanction(s.id)}
                          aria-label="Delete sanction"
                        >
                          <Trash2 className="size-4 text-destructive" />
                        </Button>
                      </TableCell>
                    </TableRow>
                  ))
                )}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <p className="text-center text-xs text-muted-foreground">{ADMIN_CONTACT_TEXT}</p>
    </div>
  );
}

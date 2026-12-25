import { memo, useCallback, useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { FilePlus2, Loader2, Save, Trash2 } from "lucide-react";
import { toast } from "sonner";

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
import {
  SanctionWorkspace,
  type SanctionWorkspaceHandle,
} from "./SanctionWorkspace";
import { EMPTY_SANCTION_DATA } from "./types";

const STORAGE_KEY = "pec-sanction-form-data-v2";

export type SanctionPrefill = {
  bookingId?: string | undefined;
  clubName?: string | undefined;
  eventName?: string | undefined;
  eventDate?: string | undefined;
  venues?: string | undefined;
  time?: string | undefined;
};

const SanctionToolbar = memo(function SanctionToolbar({
  activeSanctionId,
  linkedBookingId,
  saving,
  onNew,
  onSaveDraft,
}: {
  activeSanctionId: string | null;
  linkedBookingId: string | null;
  saving: boolean;
  onNew: () => void;
  onSaveDraft: () => void;
}) {
  return (
    <div className="glass-toolbar flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-2.5 shadow-sm">
      <div className="flex items-center gap-2 text-xs sm:text-sm">
        <span className="font-semibold">
          {activeSanctionId ? "Editing Saved Sanction" : "New Sanction Form"}
        </span>
        {linkedBookingId ? <Badge variant="outline">Linked to Booking</Badge> : null}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="button" size="sm" variant="outline" onClick={onNew}>
          <FilePlus2 className="mr-1.5 size-3.5" />
          New
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={saving}
          onClick={onSaveDraft}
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
  );
});

const SanctionHistory = memo(function SanctionHistory({
  isAdmin,
  sanctions,
  loading,
  activeSanctionId,
  deletingId,
  onOpen,
  onDelete,
}: {
  isAdmin: boolean;
  sanctions: SanctionRow[];
  loading: boolean;
  activeSanctionId: string | null;
  deletingId: string | null;
  onOpen: (row: SanctionRow) => void;
  onDelete: (id: string) => void;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">
          {isAdmin ? "All Saved Sanctions" : "Saved Sanctions & Drafts"}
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
                {isAdmin ? <TableHead>Club</TableHead> : null}
                <TableHead>Event Name</TableHead>
                <TableHead>Date / Venue</TableHead>
                <TableHead className="text-right">Total Amount</TableHead>
                <TableHead>Status</TableHead>
                <TableHead className="text-right">Actions</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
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
                    {isAdmin ? (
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
                      <Button size="sm" variant="outline" onClick={() => onOpen(s)}>
                        Open &amp; Edit
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={deletingId === s.id}
                        onClick={() => onDelete(s.id)}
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
  );
});

export function SanctionPage({ prefill }: { prefill?: SanctionPrefill }) {
  const queryClient = useQueryClient();
  const { data: session } = useSession();
  const { data: sanctions = [], isLoading: sanctionsLoading } = useSanctions();
  const saveSanction = useServerFn(saveSanctionFn);
  const deleteSanction = useServerFn(deleteSanctionFn);

  const workspaceRef = useRef<SanctionWorkspaceHandle>(null);
  const [activeSanctionId, setActiveSanctionId] = useState<string | null>(null);
  const [linkedBookingId, setLinkedBookingId] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [saving, setSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const loginOrgName = session?.isAdmin ? "" : (session?.organization?.name ?? "");
  const organizationName = session?.organization?.name ?? "";
  const orgId = session?.organization?.id ?? null;
  const lockClubName = Boolean(loginOrgName);

  const hasPrefill = Boolean(
    prefill?.bookingId ||
      prefill?.eventName ||
      prefill?.eventDate ||
      prefill?.venues ||
      prefill?.time,
  );

  // Apply one-click prefill from booking if present
  useEffect(() => {
    if (!hasPrefill) return;
    setActiveSanctionId(null);
    setLinkedBookingId(prefill?.bookingId ?? null);
    workspaceRef.current?.setFormData({
      ...EMPTY_SANCTION_DATA,
      clubName: loginOrgName || prefill?.clubName || organizationName || "",
      eventName: prefill?.eventName ?? "",
      eventDate: prefill?.eventDate ?? "",
      venues: prefill?.venues ?? "",
      time: prefill?.time ?? "",
    });
  }, [
    hasPrefill,
    loginOrgName,
    organizationName,
    prefill?.bookingId,
    prefill?.clubName,
    prefill?.eventName,
    prefill?.eventDate,
    prefill?.venues,
    prefill?.time,
  ]);

  const persistSanction = useCallback(
    async (status: "draft" | "saved") => {
      const formData = workspaceRef.current?.getFormData() ?? EMPTY_SANCTION_DATA;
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
    },
    [activeSanctionId, linkedBookingId, loginOrgName, orgId, queryClient, saveSanction],
  );

  const handleSaveDraft = useCallback(async () => {
    setSaving(true);
    try {
      await persistSanction("draft");
      toast.success("Draft saved.");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save draft.");
    } finally {
      setSaving(false);
    }
  }, [persistSanction]);

  const handleSubmit = useCallback(async () => {
    try {
      setIsSubmitting(true);
      // Save to Supabase history best-effort on download
      try {
        await persistSanction("saved");
      } catch (saveErr) {
        console.warn("Could not save sanction to history:", saveErr);
      }

      const blob = await workspaceRef.current?.generateBlob();
      if (!blob) return;

      const formData = workspaceRef.current?.getFormData() ?? EMPTY_SANCTION_DATA;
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
  }, [persistSanction]);

  const handleLoadSanction = useCallback(
    (row: SanctionRow) => {
      setActiveSanctionId(row.id);
      setLinkedBookingId(row.booking_id);
      workspaceRef.current?.setFormData({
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
    },
    [loginOrgName],
  );

  const handleNewSanction = useCallback(() => {
    setActiveSanctionId(null);
    setLinkedBookingId(null);
    workspaceRef.current?.setFormData({
      ...EMPTY_SANCTION_DATA,
      clubName: loginOrgName || organizationName || "",
    });
    try {
      window.sessionStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore
    }
  }, [loginOrgName, organizationName]);

  const handleDeleteSanction = useCallback(
    async (id: string) => {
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
    },
    [activeSanctionId, deleteSanction, queryClient],
  );

  return (
    <div className="space-y-4">
      <SanctionToolbar
        activeSanctionId={activeSanctionId}
        linkedBookingId={linkedBookingId}
        saving={saving}
        onNew={handleNewSanction}
        onSaveDraft={() => void handleSaveDraft()}
      />

      {/* 50/50 Split Pane with draggable slider — form state lives inside SanctionWorkspace */}
      <div className="rounded-lg bg-gray-100 p-2 dark:bg-muted/40 lg:h-[calc(100vh-190px)]">
        <SanctionWorkspace
          ref={workspaceRef}
          storageKey={STORAGE_KEY}
          loginOrgName={loginOrgName}
          organizationName={organizationName}
          lockClubName={lockClubName}
          hasPrefill={hasPrefill}
          prefillClubName={prefill?.clubName}
          prefillEventName={prefill?.eventName}
          prefillEventDate={prefill?.eventDate}
          prefillVenues={prefill?.venues}
          prefillTime={prefill?.time}
          onSubmit={() => void handleSubmit()}
          isSubmitting={isSubmitting}
        />
      </div>

      <SanctionHistory
        isAdmin={Boolean(session?.isAdmin)}
        sanctions={sanctions}
        loading={sanctionsLoading}
        activeSanctionId={activeSanctionId}
        deletingId={deletingId}
        onOpen={handleLoadSanction}
        onDelete={(id) => void handleDeleteSanction(id)}
      />

      <p className="text-center text-xs text-muted-foreground">{ADMIN_CONTACT_TEXT}</p>
    </div>
  );
}

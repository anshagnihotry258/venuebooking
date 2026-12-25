import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";

import { SplitPane } from "@/components/SplitPane";
import { LivePdfPreview } from "./LivePdfPreview";
import { SanctionForm } from "./SanctionForm";
import { EMPTY_SANCTION_DATA, type SanctionFormData } from "./types";

export type SanctionWorkspaceHandle = {
  getFormData: () => SanctionFormData;
  setFormData: (data: SanctionFormData) => void;
  generateBlob: () => Promise<Blob>;
};

type Props = {
  storageKey: string;
  loginOrgName: string;
  organizationName: string;
  lockClubName: boolean;
  hasPrefill: boolean;
  prefillClubName?: string | undefined;
  prefillEventName?: string | undefined;
  prefillEventDate?: string | undefined;
  prefillVenues?: string | undefined;
  prefillTime?: string | undefined;
  onSubmit: () => void;
  isSubmitting: boolean;
};

/**
 * Owns the sanction form state and the PDF preview pane together. Form edits
 * re-render only this subtree — the page toolbar, saved history, and header
 * never re-render while typing or while the PDF auto-refreshes.
 */
export const SanctionWorkspace = forwardRef<SanctionWorkspaceHandle, Props>(
  function SanctionWorkspace(
    {
      storageKey,
      loginOrgName,
      organizationName,
      lockClubName,
      hasPrefill,
      prefillClubName,
      prefillEventName,
      prefillEventDate,
      prefillVenues,
      prefillTime,
      onSubmit,
      isSubmitting,
    },
    ref,
  ) {
    const [formData, setFormData] = useState<SanctionFormData>(EMPTY_SANCTION_DATA);
    const formDataRef = useRef(formData);
    formDataRef.current = formData;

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
        setFormData({
          ...EMPTY_SANCTION_DATA,
          clubName: loginOrgName || prefillClubName || organizationName || "",
          eventName: prefillEventName ?? "",
          eventDate: prefillEventDate ?? "",
          venues: prefillVenues ?? "",
          time: prefillTime ?? "",
        });
        return;
      }

      try {
        const saved = window.sessionStorage.getItem(storageKey);
        if (saved) {
          const parsed = JSON.parse(saved) as Partial<SanctionFormData>;
          setFormData({
            ...EMPTY_SANCTION_DATA,
            ...parsed,
            clubName: loginOrgName || parsed.clubName || organizationName || "",
          });
          return;
        }
      } catch {
        // ignore invalid session data
      }

      if (loginOrgName || organizationName) {
        setFormData((prev) =>
          prev.clubName && !loginOrgName
            ? prev
            : { ...prev, clubName: loginOrgName || organizationName },
        );
      }
    }, [
      hasPrefill,
      loginOrgName,
      organizationName,
      storageKey,
      prefillClubName,
      prefillEventName,
      prefillEventDate,
      prefillVenues,
      prefillTime,
    ]);

    useImperativeHandle(
      ref,
      () => ({
        getFormData: () => formDataRef.current,
        setFormData: (next: SanctionFormData) => {
          formDataRef.current = next;
          setFormData(next);
          try {
            window.sessionStorage.setItem(storageKey, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
        },
        generateBlob: async () => {
          const [{ pdf }, { SanctionDocument }] = await Promise.all([
            import("@react-pdf/renderer"),
            import("./SanctionDocument"),
          ]);
          return pdf(<SanctionDocument formData={formDataRef.current} />).toBlob();
        },
      }),
      [storageKey],
    );

    function handleFormDataChange(data: SanctionFormData) {
      const next = lockClubName ? { ...data, clubName: loginOrgName } : data;
      formDataRef.current = next;
      setFormData(next);
      try {
        window.sessionStorage.setItem(storageKey, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }

    // Stable generator: LivePdfPreview reads the latest formData through the ref
    const generateBlob = useCallback(async (): Promise<Blob> => {
      const [{ pdf }, { SanctionDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./SanctionDocument"),
      ]);
      return pdf(<SanctionDocument formData={formDataRef.current} />).toBlob();
    }, []);

    return (
      <SplitPane
        initialLeftPercent={50}
        className="h-full"
        left={
          <div className="glass-panel h-full min-h-0 overflow-y-auto rounded-lg border border-gray-300 bg-white p-5 shadow-lg sm:p-8">
            <SanctionForm
              formData={formData}
              onFormDataChange={handleFormDataChange}
              onSubmit={onSubmit}
              isSubmitting={isSubmitting}
              lockClubName={lockClubName}
            />
          </div>
        }
        right={
          <LivePdfPreview
            generateBlob={generateBlob}
            previewKey={JSON.stringify(formData)}
          />
        }
      />
    );
  },
);

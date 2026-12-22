import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";

import { SplitPane } from "@/components/SplitPane";
import { ADMIN_CONTACT_TEXT } from "@/lib/campus";
import { PaperViewer } from "./PaperViewer";
import { SanctionForm } from "./SanctionForm";
import { EMPTY_SANCTION_DATA, type SanctionFormData } from "./types";

const STORAGE_KEY = "pec-sanction-form-data-v2";

export function SanctionPage() {
  const [formData, setFormData] = useState<SanctionFormData>(EMPTY_SANCTION_DATA);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SanctionFormData>;
        setFormData({ ...EMPTY_SANCTION_DATA, ...parsed });
      }
    } catch {
      // ignore invalid session data
    }
  }, []);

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
        if (urlRef.current) URL.revokeObjectURL(urlRef.current);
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
    setFormData(data);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
    } catch {
      // ignore storage errors
    }
  }

  async function handleSubmit() {
    try {
      setIsSubmitting(true);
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
      toast.success("Sanction PDF downloaded");
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Error downloading sanction");
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <div className="space-y-2">
      <div className="rounded-lg bg-gray-100 p-2 dark:bg-muted/40 lg:h-[calc(100vh-145px)]">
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

      <p className="text-center text-xs text-muted-foreground">{ADMIN_CONTACT_TEXT}</p>
    </div>
  );
}

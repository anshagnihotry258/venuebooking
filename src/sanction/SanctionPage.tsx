import { useEffect, useRef, useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import { ADMIN_CONTACT_NAME, ADMIN_CONTACT_PHONE } from "@/lib/campus";
import { useSession } from "@/lib/session";
import { SanctionForm } from "./SanctionForm";
import { EMPTY_SANCTION_DATA, type SanctionFormData } from "./types";

const STORAGE_KEY = "pec-sanction-form-data";

export function SanctionPage() {
  const { data: session } = useSession();
  const [formData, setFormData] = useState<SanctionFormData>(EMPTY_SANCTION_DATA);
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const urlRef = useRef<string | null>(null);

  useEffect(() => {
    try {
      const saved = window.sessionStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as Partial<SanctionFormData>;
        setFormData({ ...EMPTY_SANCTION_DATA, ...parsed });
        return;
      }
    } catch {
      // ignore corrupted session data
    }
    if (session?.organization?.name) {
      setFormData((prev) => ({
        ...prev,
        clubName: prev.clubName || session.organization?.name || "",
      }));
    }
  }, [session?.organization?.name]);

  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setPdfLoading(true);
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
      } catch (error) {
        console.error("Error generating sanction PDF:", error);
      } finally {
        if (active) setPdfLoading(false);
      }
    }, 500);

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
      // ignore quota errors
    }
  }

  async function handleDownload() {
    setDownloading(true);
    try {
      const [{ pdf }, { SanctionDocument }] = await Promise.all([
        import("@react-pdf/renderer"),
        import("./SanctionDocument"),
      ]);
      const blob = await pdf(<SanctionDocument formData={formData} />).toBlob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      const safeClub = formData.clubName
        ? formData.clubName.trim().replace(/[^a-zA-Z0-9_-]+/g, "_")
        : "PEC";
      a.download = `${safeClub}_Event_Sanction_Form.pdf`;
      a.click();
      URL.revokeObjectURL(url);
      toast.success("Sanction PDF downloaded.");
    } catch (error) {
      toast.error(
        error instanceof Error ? error.message : "Could not generate sanction PDF.",
      );
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="text-center">
        <h1 className="text-3xl font-bold tracking-tight">Sanction Form Generator</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Create PEC Event Permission &amp; Financial Sanction PDFs with ease
        </p>
        <p className="mt-2 text-xs text-muted-foreground">
          For any changes contact:{" "}
          <a
            href={`tel:+91${ADMIN_CONTACT_PHONE}`}
            className="font-medium text-primary hover:underline"
          >
            Admin - {ADMIN_CONTACT_NAME} ({ADMIN_CONTACT_PHONE})
          </a>
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border border-border bg-card shadow-sm">
        <div className="flex flex-col lg:flex-row lg:min-h-[calc(100vh-220px)]">
          {/* Form Section */}
          <div className="flex flex-col border-b border-border p-5 lg:w-[420px] lg:border-b-0 lg:border-r lg:p-6">
            <div className="flex-1 overflow-y-auto">
              <SanctionForm
                formData={formData}
                onFormDataChange={handleFormDataChange}
              />
            </div>

            <div className="mt-6 border-t border-border pt-4">
              <Button
                className="w-full"
                onClick={handleDownload}
                disabled={downloading}
              >
                {downloading ? (
                  <Loader2 className="mr-2 size-4 animate-spin" />
                ) : (
                  <Download className="mr-2 size-4" />
                )}
                {downloading ? "Preparing Download..." : "Download PDF"}
              </Button>
            </div>
          </div>

          {/* Live PDF Preview Section */}
          <div className="min-h-[540px] flex-1 bg-muted/40 p-4 lg:p-6">
            {pdfLoading && !pdfUrl ? (
              <div className="flex h-full min-h-[480px] items-center justify-center">
                <div className="text-center">
                  <Loader2 className="mx-auto mb-2 size-7 animate-spin text-primary" />
                  <p className="text-sm text-muted-foreground">
                    Generating PDF preview…
                  </p>
                </div>
              </div>
            ) : pdfUrl ? (
              <div className="relative h-full min-h-[520px] w-full">
                {pdfLoading ? (
                  <div className="absolute right-3 top-3 z-10 inline-flex items-center gap-1.5 rounded-md border border-border bg-background/90 px-2.5 py-1 text-xs shadow">
                    <Loader2 className="size-3 animate-spin" /> Updating…
                  </div>
                ) : null}
                <iframe
                  src={pdfUrl}
                  title="Event Sanction PDF Preview"
                  className="h-full min-h-[520px] w-full rounded-md border border-border bg-white"
                />
              </div>
            ) : (
              <div className="flex h-full min-h-[480px] items-center justify-center text-center text-muted-foreground">
                <div>
                  <p className="text-base font-medium">PDF Preview</p>
                  <p className="text-sm">Fill out the form to see the live preview</p>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

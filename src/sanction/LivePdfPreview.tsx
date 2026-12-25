import { PaperViewer } from "./PaperViewer";
import { usePdfPreview } from "./usePdfPreview";

type Props = {
  generateBlob: () => Promise<Blob>;
  /** Pass a stable key (e.g. JSON.stringify of form state) so the hook can
   * debounce per-component. Not required if only one preview per page. */
  previewKey?: string;
};

/**
 * Self-contained PDF preview component. The 400ms setTimeout debounce,
 * auto-refresh, and blob URL all live here, so only the PDF pane updates
 * when the user edits form fields. No manual refresh button or auto-refresh
 * toggle is shown — the PDF regenerates 400ms after the user stops typing.
 */
export function LivePdfPreview({ generateBlob, previewKey }: Props) {
  const { pdfUrl, isGenerating, refreshPreview } = usePdfPreview(generateBlob, previewKey);

  return (
    <div className="flex h-full min-h-[540px] flex-col overflow-hidden rounded-lg border border-gray-200 bg-white shadow-lg lg:min-h-0">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-3 py-2">
        <span className="text-[11px] text-gray-500">
          PDF updates 400ms after typing
        </span>
      </div>

      <div className="min-h-0 flex-1">
        {pdfUrl ? (
          <PaperViewer url={pdfUrl} />
        ) : (
          <div className="flex h-full min-h-[480px] items-center justify-center px-4 text-center">
            <div className="text-sm text-gray-500">
              Generating PDF Preview…
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

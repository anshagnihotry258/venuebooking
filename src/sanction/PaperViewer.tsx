import { memo, useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = { url: string; singlePage?: boolean };

export const PaperViewer = memo(function PaperViewer({ url, singlePage = false }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [displayedUrl, setDisplayedUrl] = useState(url);
  const [displayedNumPages, setDisplayedNumPages] = useState(0);
  const [pendingUrl, setPendingUrl] = useState<string | null>(null);
  const [pendingNumPages, setPendingNumPages] = useState(0);
  const renderedPagesRef = useRef<Set<number>>(new Set());
  const [containerWidth, setContainerWidth] = useState<number>(0);

  // Double-buffer incoming URLs so the current PDF stays visible until the new one finishes rendering
  useEffect(() => {
    if (!url || url === displayedUrl) return;
    renderedPagesRef.current = new Set();
    setPendingNumPages(0);
    setPendingUrl(url);
  }, [url, displayedUrl]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const updateWidth = () => {
      // Subtract horizontal padding (p-4 = 32px) so the A4 sheet always fits cleanly with zero clipping
      const available = el.clientWidth - 32;
      if (available > 0) setContainerWidth(available);
    };

    updateWidth();
    const ro = new ResizeObserver(updateWidth);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Cap page width at 820px so it stays clean on ultrawide monitors while fitting small panes seamlessly
  const pageWidth = containerWidth > 0 ? Math.min(containerWidth, 820) : undefined;
  const visiblePages = singlePage ? 1 : displayedNumPages;
  const pendingPages = singlePage ? 1 : pendingNumPages;

  function handlePendingPageRendered(pageNumber: number) {
    if (!pendingUrl) return;
    renderedPagesRef.current.add(pageNumber);
    const target = singlePage ? 1 : pendingNumPages;
    if (target > 0 && renderedPagesRef.current.size >= target) {
      setDisplayedNumPages(pendingNumPages || displayedNumPages);
      setDisplayedUrl(pendingUrl);
      setPendingUrl(null);
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative flex h-full w-full justify-center overflow-x-auto overflow-y-auto bg-gray-100 p-4"
    >
      {/* Subtle status pill while background preview renders (no flash) */}
      {pendingUrl && (
        <div className="pointer-events-none absolute right-3 top-3 z-20 rounded-full bg-black/70 px-2.5 py-0.5 text-[11px] font-medium text-white shadow">
          Updating preview…
        </div>
      )}

      {/* Currently visible PDF layer */}
      <Document
        file={displayedUrl}
        suspense={false}
        onLoadSuccess={({ numPages: count }) => setDisplayedNumPages(count)}
        loading={
          <div className="flex h-full items-center justify-center">
            <div className="animate-pulse text-sm text-gray-400">Loading PDF...</div>
          </div>
        }
        error={
          <div className="flex h-full items-center justify-center text-sm text-red-500">
            Could not render PDF preview. You can still download the PDF.
          </div>
        }
      >
        {Array.from({ length: visiblePages }, (_, i) => (
          <div key={i} className="mb-4 bg-white shadow-lg">
            <Page
              pageNumber={i + 1}
              renderTextLayer={false}
              renderAnnotationLayer={false}
              {...(pageWidth ? { width: pageWidth } : { scale: 1 })}
            />
          </div>
        ))}
      </Document>

      {/* Hidden buffer layer that renders the updated PDF before swapping it in */}
      {pendingUrl && (
        <div
          aria-hidden="true"
          className="pointer-events-none absolute left-0 top-0 -z-10 opacity-0"
        >
          <Document
            file={pendingUrl}
            suspense={false}
            onLoadSuccess={({ numPages: count }) => {
              setPendingNumPages(count);
              renderedPagesRef.current = new Set();
            }}
            onLoadError={() => {
              setPendingUrl(null);
            }}
            loading={null}
            error={null}
          >
            {Array.from({ length: pendingPages }, (_, i) => (
              <Page
                key={i}
                pageNumber={i + 1}
                renderTextLayer={false}
                renderAnnotationLayer={false}
                onRenderSuccess={() => handlePendingPageRendered(i + 1)}
                {...(pageWidth ? { width: pageWidth } : { scale: 1 })}
              />
            ))}
          </Document>
        </div>
      )}
    </div>
  );
});

export default PaperViewer;

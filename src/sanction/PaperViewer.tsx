import { useEffect, useRef, useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = { url: string; singlePage?: boolean };

export function PaperViewer({ url, singlePage = false }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [numPages, setNumPages] = useState(0);
  const [containerWidth, setContainerWidth] = useState<number>(0);
  const pages = singlePage ? 1 : numPages;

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

  return (
    <div
      ref={containerRef}
      className="flex h-full w-full justify-center overflow-x-auto overflow-y-auto bg-gray-100 p-4"
    >
      <Document
        file={url}
        onLoadSuccess={({ numPages: count }) => setNumPages(count)}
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
        {Array.from({ length: pages }, (_, i) => (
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
    </div>
  );
}

export default PaperViewer;

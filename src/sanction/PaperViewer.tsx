import { useState } from "react";
import { Document, Page, pdfjs } from "react-pdf";

pdfjs.GlobalWorkerOptions.workerSrc = `https://unpkg.com/pdfjs-dist@${pdfjs.version}/build/pdf.worker.min.mjs`;

type Props = { url: string; singlePage?: boolean };

export function PaperViewer({ url, singlePage = false }: Props) {
  const [numPages, setNumPages] = useState(0);
  const pages = singlePage ? 1 : numPages;

  return (
    <div className="flex h-full w-full justify-center overflow-x-hidden overflow-y-auto bg-gray-100 p-4">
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
              scale={1.15}
              className="max-w-full"
            />
          </div>
        ))}
      </Document>
    </div>
  );
}

export default PaperViewer;

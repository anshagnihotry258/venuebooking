import { useCallback, useEffect, useRef, useState } from "react";

const DEBOUNCE_MS = 400;
const PREVIOUS_URL_REVOKE_MS = 4000;

/**
 * 400ms setTimeout-debounced PDF generation for a single preview component.
 * All state stays inside this hook (called by LivePdfPreview), so regenerating
 * the PDF updates only the PDF pane — never the form, toolbar, or page lists.
 * 
 * Auto-refresh is always on (400ms debounce after typing). The Refresh Preview
 * button and Auto-refresh toggle have been removed; the PDF updates in place.
 */
export function usePdfPreview(generateBlob: () => Promise<Blob>, previewKey: string = "") {
  const [pdfUrl, setPdfUrl] = useState<string | null>(null);
  const [isGenerating, setIsGenerating] = useState(false);

  const generateRef = useRef(generateBlob);
  generateRef.current = generateBlob;

  const urlRef = useRef<string | null>(null);
  const debounceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const requestIdRef = useRef(0);
  const mountedRef = useRef(true);

  const clearDebounceTimer = useCallback(() => {
    if (debounceTimer.current !== null) {
      clearTimeout(debounceTimer.current);
      debounceTimer.current = null;
    }
  }, []);

  const generateNow = useCallback(async () => {
    clearDebounceTimer();
    const requestId = ++requestIdRef.current;
    setIsGenerating(true);
    try {
      const blob = await generateRef.current();
      if (!mountedRef.current || requestId !== requestIdRef.current) return;
      const url = URL.createObjectURL(blob);
      const prevUrl = urlRef.current;
      urlRef.current = url;
      setPdfUrl(url);
      // Revoke the previous blob only after PaperViewer has swapped to the new one
      if (prevUrl) {
        window.setTimeout(() => URL.revokeObjectURL(prevUrl), PREVIOUS_URL_REVOKE_MS);
      }
    } catch (err) {
      console.error("PDF generation error", err);
    } finally {
      if (mountedRef.current && requestId === requestIdRef.current) {
        setIsGenerating(false);
      }
    }
  }, [clearDebounceTimer]);

  // Debounced 400ms auto-refresh — fires after user stops typing
  useEffect(() => {
    clearDebounceTimer();
    const timer = setTimeout(() => {
      debounceTimer.current = null;
      void generateNow();
    }, DEBOUNCE_MS);
    debounceTimer.current = timer;

    return () => {
      clearTimeout(timer);
    };
  }, [previewKey, generateNow, clearDebounceTimer]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      clearDebounceTimer();
      if (urlRef.current) URL.revokeObjectURL(urlRef.current);
    };
  }, [clearDebounceTimer]);

  return {
    pdfUrl,
    isGenerating,
    refreshPreview: generateNow,
  };
}

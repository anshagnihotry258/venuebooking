import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { GripVertical } from "lucide-react";

import { cn } from "@/lib/utils";

/**
 * Responsive 50/50 side-by-side split pane with a draggable middle slider on desktop.
 * Double-click the slider handle to reset back to 50/50.
 */
export function SplitPane({
  left,
  right,
  initialLeftPercent = 50,
  minLeftPercent = 28,
  maxLeftPercent = 72,
  className,
}: {
  left: ReactNode;
  right: ReactNode;
  initialLeftPercent?: number;
  minLeftPercent?: number;
  maxLeftPercent?: number;
  className?: string;
}) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [leftPercent, setLeftPercent] = useState(initialLeftPercent);
  const [dragging, setDragging] = useState(false);

  const updateFromClientX = useCallback(
    (clientX: number) => {
      const el = containerRef.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      if (rect.width <= 0) return;
      const raw = ((clientX - rect.left) / rect.width) * 100;
      const clamped = Math.min(maxLeftPercent, Math.max(minLeftPercent, raw));
      setLeftPercent(clamped);
    },
    [minLeftPercent, maxLeftPercent],
  );

  useEffect(() => {
    if (!dragging) return;
    function onMove(e: PointerEvent) {
      updateFromClientX(e.clientX);
    }
    function onUp() {
      setDragging(false);
    }
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    document.body.style.userSelect = "none";
    document.body.style.cursor = "col-resize";
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      document.body.style.userSelect = "";
      document.body.style.cursor = "";
    };
  }, [dragging, updateFromClientX]);

  return (
    <div
      ref={containerRef}
      className={cn(
        "flex w-full flex-col gap-3 lg:flex-row lg:gap-0",
        className,
      )}
    >
      {/* Left Pane */}
      <div
        className="min-w-0 flex-1 lg:flex-none lg:h-full"
        style={{ flexBasis: `${leftPercent}%`, width: "100%" }}
      >
        {left}
      </div>

      {/* Draggable Slider Handle (Desktop only) */}
      <div
        role="separator"
        aria-orientation="vertical"
        aria-label="Resize panels"
        aria-valuemin={minLeftPercent}
        aria-valuemax={maxLeftPercent}
        aria-valuenow={Math.round(leftPercent)}
        title="Drag to resize · Double-click to reset to 50/50"
        onPointerDown={(e) => {
          e.preventDefault();
          setDragging(true);
        }}
        onDoubleClick={() => setLeftPercent(initialLeftPercent)}
        className={cn(
          "group hidden lg:flex w-3 shrink-0 cursor-col-resize items-center justify-center select-none transition-colors",
          dragging ? "bg-primary/15" : "hover:bg-primary/10",
        )}
      >
        <div
          className={cn(
            "flex h-12 w-2.5 items-center justify-center rounded-full border border-border bg-card shadow-sm transition-colors",
            dragging
              ? "border-primary bg-primary text-primary-foreground"
              : "text-muted-foreground group-hover:border-primary group-hover:text-primary",
          )}
        >
          <GripVertical className="size-3" />
        </div>
      </div>

      {/* Right Pane */}
      <div
        className="min-w-0 flex-1 lg:h-full"
        style={{ width: "100%" }}
      >
        {right}
      </div>
    </div>
  );
}

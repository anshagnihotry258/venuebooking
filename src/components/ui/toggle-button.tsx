import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { X, Menu, ChevronDown, ChevronUp } from "lucide-react";

const toggleButtonVariants = cva(
  "inline-flex items-center justify-center rounded-md border px-3 py-1.5 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:opacity-50 disabled:cursor-not-allowed",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground hover:bg-primary/90",
        secondary: "border-border bg-background hover:bg-muted text-foreground",
        outline: "border-2 border-border bg-transparent text-foreground hover:bg-muted",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

export interface ToggleButtonProps extends VariantProps<typeof toggleButtonVariants> {
  "aria-label": string;
  className?: string;
}

export function ToggleButton({
  "aria-label": ariaLabel,
  variant,
  className,
  ...props
}: ToggleButtonProps) {
  const [expanded, setExpanded] = React.useState(false);

  return (
    <button
      {...props}
      type="button"
      className={cn(toggleButtonVariants({ variant }), className)}
      aria-expanded={expanded}
      aria-label={ariaLabel}
      onClick={() => setExpanded((v) => !v)}
    >
      {expanded ? (
        <ChevronUp className="size-4" />
      ) : (
        <ChevronDown className="size-4" />
      )}
      <span className="ml-2">{expanded ? "V" : ">"}</span>
    </button>
  );
}
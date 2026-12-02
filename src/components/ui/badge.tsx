import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-medium",
  {
    variants: {
      tone: {
        neutral: "bg-[var(--surface-subtle)] text-[var(--ink-secondary)]",
        overdue: "bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]",
        immediate: "bg-[var(--status-immediate-bg)] text-[var(--status-immediate-fg)]",
        watch: "bg-[var(--status-watch-bg)] text-[var(--status-watch-fg)]",
        horizon: "bg-[var(--status-horizon-bg)] text-[var(--status-horizon-fg)]",
        active: "bg-[var(--status-active-bg)] text-[var(--status-active-fg)]",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

export function Badge({
  className,
  tone,
  children,
}: VariantProps<typeof badgeVariants> & {
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <span className={cn(badgeVariants({ tone }), className)}>{children}</span>
  );
}

import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-medium leading-tight",
  {
    variants: {
      tone: {
        neutral:
          "border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--ink-secondary)]",
        brass:
          "border-[var(--accent-brass-border)] bg-[var(--accent-brass-soft)] text-[var(--accent-brass)]",
        overdue:
          "border-[var(--status-overdue-border)] bg-[var(--status-overdue-bg)] text-[var(--status-overdue-fg)]",
        immediate:
          "border-[var(--status-immediate-border)] bg-[var(--status-immediate-bg)] text-[var(--status-immediate-fg)]",
        watch:
          "border-[var(--status-watch-border)] bg-[var(--status-watch-bg)] text-[var(--status-watch-fg)]",
        horizon:
          "border-[var(--status-horizon-border)] bg-[var(--status-horizon-bg)] text-[var(--status-horizon-fg)]",
        active:
          "border-[var(--status-active-border)] bg-[var(--status-active-bg)] text-[var(--status-active-fg)]",
      },
    },
    defaultVariants: {
      tone: "neutral",
    },
  },
);

const DOT_COLOR: Record<string, string> = {
  overdue: "bg-[var(--status-overdue-fg)]",
  immediate: "bg-[var(--status-immediate-fg)]",
  watch: "bg-[var(--status-watch-fg)]",
  horizon: "bg-[var(--status-horizon-fg)]",
  active: "bg-[var(--status-active-fg)]",
  brass: "bg-[var(--accent-brass)]",
  neutral: "bg-[var(--ink-muted)]",
};

export function Badge({
  className,
  tone = "neutral",
  dot = false,
  children,
}: VariantProps<typeof badgeVariants> & {
  className?: string;
  dot?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span className={cn(badgeVariants({ tone }), className)}>
      {dot ? (
        <span
          aria-hidden="true"
          className={cn(
            "h-1.5 w-1.5 shrink-0 rounded-full",
            DOT_COLOR[tone ?? "neutral"],
          )}
        />
      ) : null}
      {children}
    </span>
  );
}

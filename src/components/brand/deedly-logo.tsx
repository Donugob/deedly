import { cn } from "@/lib/utils";

interface DeedlyLogoProps {
  variant?: "full" | "compact" | "mark";
  theme?: "light" | "inverted";
  className?: string;
}

/**
 * Sovereign Chambers architectural brand mark:
 * A minimalist 4-bar sliced geometric "D" in Sovereign Brass & Emerald
 * (representing stacked legal deeds, ledger lines, and managed floors).
 */
export function DeedlyLogo({
  variant = "compact",
  theme = "light",
  className,
}: DeedlyLogoProps) {
  const isInverted = theme === "inverted";
  const topBarFill = isInverted ? "#E2BC6B" : "#C99A3B";
  const bodyBarFill = isInverted ? "#FFFFFF" : "#113A2F";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="28"
        height="28"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <path
          d="M4 4 H16 A12 12 0 0 1 25.49 8.65 H4 Z"
          fill={topBarFill}
        />
        <path
          d="M4 10.45 H26.64 A12 12 0 0 1 27.97 15.1 H4 Z"
          fill={bodyBarFill}
        />
        <path
          d="M4 16.9 H27.97 A12 12 0 0 1 26.64 21.55 H4 Z"
          fill={bodyBarFill}
        />
        <path
          d="M4 23.35 H25.49 A12 12 0 0 1 16 28 H4 Z"
          fill={bodyBarFill}
        />
      </svg>

      {variant !== "mark" ? (
        <span className="flex flex-col leading-none">
          <span
            className={cn(
              "font-display text-[19px] font-semibold tracking-[-0.015em]",
              isInverted ? "text-white" : "text-[var(--accent-chambers)]",
            )}
          >
            Deedly
          </span>
          {variant === "full" ? (
            <span
              className={cn(
                "mt-0.5 text-[11px] font-normal tracking-normal",
                isInverted ? "text-emerald-100/75" : "text-[var(--ink-muted)]",
              )}
            >
              Chambers Fiduciary Workspace
            </span>
          ) : null}
        </span>
      ) : null}
    </span>
  );
}

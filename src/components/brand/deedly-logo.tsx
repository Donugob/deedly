import { cn } from "@/lib/utils";

interface DeedlyLogoProps {
  variant?: "full" | "compact" | "mark";
  theme?: "light" | "inverted";
  className?: string;
}

/**
 * Sovereign Chambers geometric emblem:
 * An architectural deed column paired with an embossed brass notary seal.
 */
export function DeedlyLogo({
  variant = "compact",
  theme = "light",
  className,
}: DeedlyLogoProps) {
  const isInverted = theme === "inverted";

  return (
    <span className={cn("inline-flex items-center gap-2.5 select-none", className)}>
      <svg
        width="30"
        height="30"
        viewBox="0 0 32 32"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect
          width="32"
          height="32"
          rx="7"
          fill={isInverted ? "#194C3E" : "#113A2F"}
          stroke={isInverted ? "rgba(255,255,255,0.16)" : "none"}
        />
        {/* Crisp architectural Deed "D" pillar */}
        <path
          d="M9.5 8.5H15.2C19.5 8.5 22.5 11.45 22.5 16C22.5 20.55 19.5 23.5 15.2 23.5H9.5V8.5Z"
          stroke="#F6F7F5"
          strokeWidth="2.15"
          strokeLinejoin="round"
        />
        {/* Interior ledger hairline */}
        <path
          d="M12.75 12.25V19.75"
          stroke="#F6F7F5"
          strokeOpacity="0.45"
          strokeWidth="1.5"
          strokeLinecap="round"
        />
        {/* Embossed Seal Brass dot */}
        <circle cx="17.35" cy="16" r="2.2" fill="#C99A3B" />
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

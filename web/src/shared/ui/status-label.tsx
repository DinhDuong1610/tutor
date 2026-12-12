import { CircleCheck, CircleX, Clock, Minus, type LucideIcon } from "lucide-react";
import { cn } from "@/shared/lib/utils";

const TONES = {
  info: { Icon: Clock, className: "bg-accent text-primary" },
  success: { Icon: CircleCheck, className: "bg-success-surface text-success" },
  danger: { Icon: CircleX, className: "bg-destructive-surface text-destructive" },
  warning: { Icon: Clock, className: "bg-warning-surface text-warning" },
  neutral: { Icon: Minus, className: "bg-muted text-foreground" },
} as const satisfies Record<string, { Icon: LucideIcon; className: string }>;

export type StatusTone = keyof typeof TONES;

/**
 * Figma `StatusLabel` (AD03, AD04): a small pill with an icon and the state in words, so state is never
 * shown by color alone (`02`). The icon is decoration; the text carries the meaning.
 */
export function StatusLabel({ label, tone }: { label: string; tone: StatusTone }) {
  const { Icon, className } = TONES[tone];
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-sm font-medium whitespace-nowrap", className)}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {label}
    </span>
  );
}

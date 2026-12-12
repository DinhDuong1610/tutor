import type { ComponentProps } from "react";
import { cn } from "@/shared/lib/utils";

type Props = ComponentProps<"textarea"> & {
  id: string;
  label: string;
  /** Field message from the schema or the server. Written as text, not only a red border (NFR12). */
  error?: string;
  hint?: string;
  /** Live character count shown next to the hint when provided (04-trang-thai-cau-chu.md). */
  count?: number;
  maxCount?: number;
};

/** Multi-line input matching FormField tokens and accessibility rules (NFR12). */
export function TextareaField({ id, label, error, hint, count, maxCount, className, rows = 4, ...textarea }: Props) {
  const hintId = hint || maxCount !== undefined ? `${id}-hint` : undefined;
  const describedBy = [error ? `${id}-error` : null, hintId].filter(Boolean).join(" ") || undefined;

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy}
        className={cn(
          "w-full min-w-0 rounded-md border border-input bg-transparent px-3 py-2 text-base shadow-xs transition-[color,border-color] motion-reduce:transition-none selection:bg-primary selection:text-primary-foreground placeholder:text-muted-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring aria-invalid:border-destructive disabled:cursor-not-allowed disabled:opacity-50",
          className,
        )}
        {...textarea}
      />
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          Lỗi: {error}
        </p>
      ) : null}
      {hintId ? (
        <div id={hintId} className="flex flex-wrap items-baseline justify-between gap-2 text-sm text-muted-foreground">
          {hint ? <span>{hint}</span> : <span />}
          {count !== undefined && maxCount !== undefined ? (
            <span className="tabular-nums">{`${count.toLocaleString("vi-VN")}/${maxCount.toLocaleString("vi-VN")} ký tự`}</span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

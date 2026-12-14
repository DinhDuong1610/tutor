"use client";

import { Copy } from "lucide-react";
import { useState } from "react";
import { Button } from "@/shared/ui/button";

export function CopyReference({ value, label }: { value: string; label: string }) {
  const [message, setMessage] = useState("");
  const [showFull, setShowFull] = useState(false);

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <span className="inline-flex items-center gap-1 whitespace-nowrap">
        <span title={value} className="font-mono whitespace-nowrap select-text">
          {showFull || value.length <= 8 ? value : `${value.slice(0, 8)}…`}
        </span>
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          aria-label={`Sao chép ${label} ${value}`}
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value);
              setMessage("Đã sao chép.");
            } catch {
              setShowFull(true);
              setMessage("Không sao chép được. Chọn mã để sao chép thủ công.");
            }
          }}
        >
          <Copy aria-hidden="true" />
        </Button>
      </span>
      <span role="status" className="text-xs text-muted-foreground">{message}</span>
    </span>
  );
}

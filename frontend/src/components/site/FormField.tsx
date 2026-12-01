import type { ReactNode } from "react";

import { Label } from "@/components/ui/label";

export function FormField({
  id,
  label,
  error,
  hint,
  compact = false,
  children,
}: {
  id: string;
  label: string;
  error?: string | undefined;
  hint?: string | undefined;
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div className={compact ? "space-y-1" : "space-y-1.5"}>
      <Label htmlFor={id} className={compact ? "text-xs font-semibold text-foreground" : "text-sm font-semibold text-foreground"}>
        {label}
      </Label>
      {children}
      {error ? (
        <p
          id={`${id}-error`}
          className={compact ? "mt-0.5 text-[11px] font-medium leading-tight text-destructive" : "text-xs font-medium text-destructive"}
        >
          {error}
        </p>
      ) : hint ? (
        <p className={compact ? "mt-0.5 text-[11px] leading-tight text-muted-foreground" : "text-xs text-muted-foreground"}>
          {hint}
        </p>
      ) : null}
    </div>
  );
}

export function FormAlert({
  tone = "error",
  compact = false,
  children,
}: {
  tone?: "error" | "success";
  compact?: boolean;
  children: ReactNode;
}) {
  return (
    <div
      role={tone === "error" ? "alert" : "status"}
      className={
        (tone === "error"
          ? "rounded-xl border border-destructive/30 bg-destructive/10 text-destructive"
          : "rounded-xl border border-success/30 bg-success/10 text-foreground") +
        (compact ? " my-2 px-3 py-2 text-xs leading-tight" : " px-4 py-3 text-sm")
      }
    >
      {children}
    </div>
  );
}

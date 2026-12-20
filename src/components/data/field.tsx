"use client";

import { Input } from "@/components/ui/input";
import type { Column } from "@/lib/data/types";
import { cn } from "@/lib/utils";

/** Native select styled to match the inputs (reliable on phones and with keyboards). */
export function SelectField({ className, ...props }: React.ComponentProps<"select">) {
  return (
    <select
      {...props}
      className={cn(
        "h-11 w-full min-w-0 rounded-lg border border-input bg-background px-2.5 text-base text-foreground outline-none transition-colors sm:h-8 sm:text-sm",
        "focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-input/30",
        "aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20",
        className,
      )}
    />
  );
}

type TypedInputProps = {
  column: Column;
  value: string;
  onChange: (value: string) => void;
  id?: string;
  className?: string;
  autoFocus?: boolean;
  placeholder?: string;
  "aria-label"?: string;
  "aria-invalid"?: boolean;
  "aria-describedby"?: string;
  onKeyDown?: (event: React.KeyboardEvent<HTMLInputElement | HTMLSelectElement>) => void;
  onBlur?: () => void;
  onFocus?: (event: React.FocusEvent<HTMLInputElement | HTMLSelectElement>) => void;
};

/** An example of what to type, shown while the box is empty. */
export const TYPE_PLACEHOLDERS: Partial<Record<Column["type"], string>> = {
  number: "For example 42",
  currency: "For example 1250.00",
  email: "name@company.com",
  phone: "+92 300 1234567",
  url: "https://example.com",
};

/** The right input for a column's type. The value is always the raw text; parse it with `parseInput`. */
export function TypedInput({ column, value, onChange, className, ...rest }: TypedInputProps) {
  if (column.type === "boolean") {
    return (
      <SelectField {...rest} className={className} value={value} onChange={(event) => onChange(event.target.value)}>
        <option value="">(empty)</option>
        <option value="yes">Yes</option>
        <option value="no">No</option>
      </SelectField>
    );
  }
  const htmlType =
    column.type === "date" ? "date" : column.type === "email" ? "email" : column.type === "phone" ? "tel" : column.type === "url" ? "url" : "text";
  const inputMode = column.type === "number" || column.type === "currency" ? "decimal" : undefined;
  return (
    <Input
      {...rest}
      type={htmlType}
      inputMode={inputMode}
      placeholder={rest.placeholder ?? TYPE_PLACEHOLDERS[column.type]}
      value={value}
      onChange={(event) => onChange(event.target.value)}
      className={cn("h-11 sm:h-8", className)}
    />
  );
}

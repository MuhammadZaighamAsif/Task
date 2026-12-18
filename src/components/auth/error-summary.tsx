"use client";

import { AuthNotice } from "@/components/auth/auth-notice";
import { problemCountText, summarizeErrors } from "@/components/auth/field-errors";

/**
 * Lists every invalid field at the top of a form. Announced as an alert; each
 * entry is a link that moves focus to its field.
 */
export function FormErrorSummary({
  errors,
  fields,
}: {
  errors: Readonly<Record<string, string>>;
  fields: readonly { id: string; label: string }[];
}) {
  const items = summarizeErrors(
    errors,
    fields.map((f) => f.id),
  );
  if (items.length === 0) return null;

  return (
    <AuthNotice tone="error">
      <p className="font-medium">{problemCountText(items.length)}:</p>
      <ul className="mt-1.5 list-disc space-y-1 pl-5">
        {items.map((item) => {
          const label = fields.find((f) => f.id === item.id)?.label;
          return (
            <li key={item.id}>
              <a
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  document.getElementById(item.id)?.focus();
                }}
                className="rounded-sm underline underline-offset-4 outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {label ? `${label}: ` : ""}
                {item.message}
              </a>
            </li>
          );
        })}
      </ul>
    </AuthNotice>
  );
}

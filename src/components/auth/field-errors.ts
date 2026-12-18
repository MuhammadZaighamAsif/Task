export type ErrorSummaryItem = { id: string; message: string };

/**
 * Field errors in form order (not insertion order), so the summary reads top to
 * bottom like the form. Errors for unknown keys are kept at the end.
 */
export function summarizeErrors(errors: Readonly<Record<string, string>>, order: readonly string[]): ErrorSummaryItem[] {
  const known = order.flatMap((id) => (errors[id] ? [{ id, message: errors[id] }] : []));
  const extra = Object.entries(errors)
    .filter(([id, message]) => message && !order.includes(id))
    .map(([id, message]) => ({ id, message }));
  return [...known, ...extra];
}

export function problemCountText(count: number): string {
  return count === 1 ? "There is 1 problem with the form" : `There are ${count} problems with the form`;
}

export { cn } from "cn"

/** True for a plain object (not null, not an array): the shape JSON objects parse to. */
export function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** A `subscribe` for `useSyncExternalStore` when the value never changes after load (client-only checks). */
export const noopSubscribe = () => () => undefined;

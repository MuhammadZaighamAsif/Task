/**
 * Share links: a read-only public page for one spreadsheet, at /s/<token>.
 * The token is the whole secret, so it is long and random; this file holds the parts that are plain logic
 * (making and checking a token, building the link, paging) so they can be tested without a database.
 */

import { randomBytes } from "node:crypto";

/** 24 random bytes as base64url: 32 characters, 192 bits. */
export function newShareToken(): string {
  return randomBytes(24).toString("base64url");
}

/** The shape the database accepts (see the dataset_shares check). Anything else cannot be a link we made. */
export function isShareToken(value: unknown): value is string {
  return typeof value === "string" && /^[A-Za-z0-9_-]{24,64}$/.test(value);
}

export function sharePath(token: string): string {
  return `/s/${token}`;
}

/** Rows shown per page of a shared sheet. */
export const SHARE_PAGE_SIZE = 100;

/** `?page=` as a safe 1-based page number within [1, pages]. */
export function parsePage(value: string | string[] | undefined, pages: number): number {
  const raw = Array.isArray(value) ? value[0] : value;
  const n = Number.parseInt(raw ?? "1", 10);
  if (!Number.isFinite(n) || n < 1) return 1;
  return Math.min(n, Math.max(1, pages));
}

export function pageCount(rowCount: number, pageSize = SHARE_PAGE_SIZE): number {
  return Math.max(1, Math.ceil(rowCount / pageSize));
}

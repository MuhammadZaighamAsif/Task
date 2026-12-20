import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { SharedSheetView } from "@/components/data/shared-sheet-view";
import { SHARE_PAGE_SIZE, isShareToken, pageCount, parsePage } from "@/lib/data/share";
import { loadSharedRows, loadSharedSheet } from "@/lib/data/share-store";

// Always read live: the owner can stop sharing, or change the sheet, at any moment.
export const dynamic = "force-dynamic";

type Props = {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ page?: string | string[] }>;
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { token } = await params;
  const sheet = isShareToken(token) ? await loadSharedSheet(token).catch(() => null) : null;
  return { title: sheet ? `${sheet.name} (shared, read-only)` : "Shared spreadsheet" };
}

export default async function SharedSheetPage({ params, searchParams }: Props) {
  const { token } = await params;
  if (!isShareToken(token)) notFound();

  const sheet = await loadSharedSheet(token);
  if (!sheet) notFound();

  const pages = pageCount(sheet.rowCount);
  const page = parsePage((await searchParams).page, pages);
  const rows = await loadSharedRows(token, (page - 1) * SHARE_PAGE_SIZE, SHARE_PAGE_SIZE);

  return <SharedSheetView token={token} sheet={sheet} rows={rows} page={page} pages={pages} />;
}

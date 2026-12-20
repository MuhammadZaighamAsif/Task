import type { Column, RowData } from "./types";

export type SharedSheet = { name: string; columns: Column[]; rowCount: number; updatedAt: string };
export type SharedRow = { position: number; data: RowData };

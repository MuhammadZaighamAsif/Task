import { Calendar, DollarSign, Hash, Link2, Mail, Phone, ToggleLeft, Type, type LucideIcon } from "lucide-react";
import type { ColumnType } from "@/lib/data/types";

export const COLUMN_TYPE_ICONS: Record<ColumnType, LucideIcon> = {
  text: Type,
  number: Hash,
  currency: DollarSign,
  date: Calendar,
  boolean: ToggleLeft,
  email: Mail,
  phone: Phone,
  url: Link2,
};

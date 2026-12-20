import {
  CalendarCheck,
  ClipboardList,
  Package,
  Receipt,
  ShoppingCart,
  Truck,
  UserRound,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";

const SHEETS: readonly { icon: LucideIcon; label: string }[] = [
  { icon: Receipt, label: "Invoices" },
  { icon: Package, label: "Inventory" },
  { icon: ShoppingCart, label: "Orders" },
  { icon: Users, label: "Customer lists" },
  { icon: Wallet, label: "Expenses" },
  { icon: Truck, label: "Deliveries" },
  { icon: CalendarCheck, label: "Bookings" },
  { icon: UserRound, label: "Staff rosters" },
  { icon: ClipboardList, label: "Stock counts" },
];

function Pills({ hidden }: { hidden?: boolean }) {
  return (
    <ul className={hidden ? "sp-marquee-dup contents" : "contents"} aria-hidden={hidden || undefined}>
      {SHEETS.map(({ icon: Icon, label }) => (
        <li
          key={label}
          className="inline-flex shrink-0 items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-medium text-foreground shadow-card"
        >
          <Icon className="size-4 text-primary" aria-hidden="true" />
          {label}
        </li>
      ))}
    </ul>
  );
}

/** A slow, endless strip of the kinds of sheet small businesses keep. Pauses on hover; static and wrapped with reduced motion. */
export function SheetMarquee() {
  return (
    <section aria-labelledby="marquee-heading" className="border-b border-border">
      <div className="mx-auto w-full max-w-6xl px-4 pt-10 sm:px-6">
        <h2 id="marquee-heading" className="text-center text-sm font-medium text-muted-foreground">
          Built for the sheets small businesses actually run on
        </h2>
      </div>
      <div
        className="sp-marquee mt-5 overflow-hidden pb-10 [mask-image:linear-gradient(to_right,transparent,black_8%,black_92%,transparent)]"
      >
        <div className="sp-marquee-track">
          <Pills />
          <Pills hidden />
        </div>
      </div>
    </section>
  );
}

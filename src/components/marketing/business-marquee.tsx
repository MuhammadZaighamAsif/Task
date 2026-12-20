import {
  Armchair,
  Baby,
  BookOpen,
  Calculator,
  Camera,
  Car,
  Coffee,
  Croissant,
  Dumbbell,
  Flower2,
  Fuel,
  Gem,
  GraduationCap,
  Hammer,
  HeartPulse,
  Hotel,
  Laptop,
  Package,
  Paintbrush,
  PartyPopper,
  PawPrint,
  Pill,
  Plane,
  Printer,
  Scissors,
  Shirt,
  ShoppingBasket,
  Smartphone,
  Sofa,
  Sprout,
  Stethoscope,
  Store,
  Tractor,
  Truck,
  UtensilsCrossed,
  Warehouse,
  Wrench,
  type LucideIcon,
} from "lucide-react";

type Business = { icon: LucideIcon; label: string };

/** Kinds of business the product is built for. Types only: no customer names are claimed. */
const ROW_ONE: readonly Business[] = [
  { icon: Croissant, label: "Bakeries" },
  { icon: Pill, label: "Pharmacies" },
  { icon: Stethoscope, label: "Dental clinics" },
  { icon: UtensilsCrossed, label: "Restaurants" },
  { icon: Shirt, label: "Clothing stores" },
  { icon: Smartphone, label: "Mobile shops" },
  { icon: Warehouse, label: "Wholesalers" },
  { icon: Dumbbell, label: "Gyms" },
  { icon: Scissors, label: "Salons" },
  { icon: Car, label: "Car dealers" },
  { icon: GraduationCap, label: "Tutoring centres" },
  { icon: PartyPopper, label: "Event planners" },
  { icon: Truck, label: "Couriers" },
  { icon: Printer, label: "Print shops" },
  { icon: Armchair, label: "Furniture makers" },
  { icon: ShoppingBasket, label: "Grocery stores" },
  { icon: Coffee, label: "Cafés" },
  { icon: Hammer, label: "Hardware stores" },
];

const ROW_TWO: readonly Business[] = [
  { icon: Plane, label: "Travel agents" },
  { icon: Calculator, label: "Bookkeepers" },
  { icon: Laptop, label: "Freelancers" },
  { icon: Store, label: "Online sellers" },
  { icon: Tractor, label: "Farms" },
  { icon: Wrench, label: "Repair shops" },
  { icon: PawPrint, label: "Pet shops" },
  { icon: Gem, label: "Jewellers" },
  { icon: Flower2, label: "Florists" },
  { icon: Hotel, label: "Guest houses" },
  { icon: Camera, label: "Photographers" },
  { icon: Baby, label: "Daycares" },
  { icon: BookOpen, label: "Bookshops" },
  { icon: Sofa, label: "Interior designers" },
  { icon: HeartPulse, label: "Physiotherapists" },
  { icon: Package, label: "Distributors" },
  { icon: Fuel, label: "Fuel stations" },
  { icon: Paintbrush, label: "Studios" },
  { icon: Sprout, label: "Nurseries" },
];

/** Pills cycle through the card tones, so the rows read as a calm, varied band. */
const TONES = ["tone-blue", "tone-green", "tone-violet", "tone-amber", "tone-rose"] as const;

function Pills({ items, duplicate }: { items: readonly Business[]; duplicate?: boolean }) {
  return (
    <ul className={duplicate ? "sp-marquee-dup contents" : "contents"} aria-hidden={duplicate || undefined}>
      {items.map(({ icon: Icon, label }, index) => (
        <li
          key={label}
          className={`sp-tone ${TONES[index % TONES.length]} inline-flex shrink-0 items-center gap-2 rounded-full border py-1.5 pr-4 pl-1.5 text-sm font-medium whitespace-nowrap text-foreground`}
        >
          <span className="sp-tone-chip grid size-7 place-items-center rounded-full">
            <Icon className="size-3.5" aria-hidden="true" />
          </span>
          {label}
        </li>
      ))}
    </ul>
  );
}

function Row({ items, reverse }: { items: readonly Business[]; reverse?: boolean }) {
  return (
    <div className="sp-marquee overflow-hidden py-1.5 [mask-image:linear-gradient(to_right,transparent,black_7%,black_93%,transparent)]">
      <div className={reverse ? "sp-marquee-track sp-marquee-reverse" : "sp-marquee-track"}>
        <Pills items={items} />
        <Pills items={items} duplicate />
      </div>
    </div>
  );
}

/**
 * Two slow, endless rows of business types moving in opposite directions, right under the hero. Pauses on hover;
 * with reduced motion the rows sit still and wrap.
 */
export function BusinessMarquee() {
  return (
    <section aria-label="Kinds of business SheetPilot is built for" className="sp-page border-b border-border py-8">
      <Row items={ROW_ONE} />
      <Row items={ROW_TWO} reverse />
    </section>
  );
}

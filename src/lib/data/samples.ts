/**
 * Built-in sample datasets for people who want to try the product without a
 * file. They are generated deterministically (seeded, no Math.random) and are
 * deliberately a little messy (duplicates, missing emails, mixed capitalisation,
 * stray spaces, one odd amount) so the health check has something to find.
 */
import type { Column, RowData } from "./types";

export type SampleDataset = {
  id: string;
  name: string;
  description: string;
  sourceFilename: string;
  columns: Column[];
  rows: RowData[];
};

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pick<T>(random: () => number, list: readonly T[]): T {
  return list[Math.floor(random() * list.length)];
}

function isoDate(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// ---------------------------------------------------------------------------
// Customers & invoices
// ---------------------------------------------------------------------------

function customers(): SampleDataset {
  const random = rng(11);
  const first = ["Ayesha", "Bilal", "Hira", "Usman", "Sana", "Imran", "Zainab", "Farhan", "Maryam", "Omar", "Nida", "Hamza", "Rabia", "Talha", "Sadia", "Kamran", "Mehwish", "Daniyal", "Iqra", "Saad"];
  const last = ["Khan", "Malik", "Ahmed", "Raza", "Sheikh", "Qureshi", "Siddiqui", "Butt", "Chaudhry", "Hussain"];
  const cities = ["Karachi", "Lahore", "Islamabad", "Faisalabad", "Rawalpindi"];
  const plans: [string, number][] = [["Basic", 4500], ["Standard", 12000], ["Premium", 28000]];
  const statuses = ["Paid", "Paid", "Paid", "Unpaid", "Unpaid", "Overdue"];

  const rows: RowData[] = [];
  for (let i = 0; i < 52; i += 1) {
    const f = first[i % first.length];
    const l = last[(i * 3 + Math.floor(i / first.length)) % last.length];
    const [plan, base] = pick(random, plans);
    const month = 11 + Math.floor(random() * 3);
    const year = month > 12 ? 2027 : 2026;
    rows.push({
      name: `${f} ${l}`,
      email: `${f}.${l}${i + 1}@example.com`.toLowerCase(),
      phone: `03${Math.floor(random() * 5)}${Math.floor(1000000 + random() * 8999999)}`,
      city: pick(random, cities),
      plan,
      amount: base + Math.floor(random() * 6) * 500,
      due_date: isoDate(year, month > 12 ? month - 12 : month, 1 + Math.floor(random() * 28)),
      status: pick(random, statuses),
    });
  }

  // Deliberate mess for the health check.
  rows[3].email = null;
  rows[11].email = null;
  rows[19].email = null;
  rows[27].email = null;
  rows[8].email = "sana.at.example.com";
  rows[14].phone = "+92 300 1234567";
  rows[15].phone = "0321-5550142";
  rows[22].phone = null;
  rows[5].status = "paid";
  rows[9].status = "paid";
  rows[17].status = "PAID";
  rows[30].city = "karachi";
  rows[31].city = "lahore";
  rows[12].name = " Hira Malik ";
  rows[24].name = "Omar Siddiqui  ";
  rows[40].amount = 480000; // likely a typo
  rows[44].amount = null;
  rows[36].email = rows[2].email; // same email, different person
  rows.push({ ...rows[6] }, { ...rows[21] }, { ...rows[33] }); // exact copies
  rows.push({
    name: "Hamza Raza",
    email: "hamza.raza.new@example.com",
    phone: rows[10].phone,
    city: "Lahore",
    plan: "Basic",
    amount: 4500,
    due_date: "2026-12-20",
    status: "Unpaid",
  });

  return {
    id: "customers",
    name: "Customers & invoices",
    description: "About 55 customers with plans, amounts, due dates and payment status.",
    sourceFilename: "customers-and-invoices.xlsx",
    columns: [
      { key: "name", label: "Name", type: "text" },
      { key: "email", label: "Email", type: "email" },
      { key: "phone", label: "Phone", type: "phone" },
      { key: "city", label: "City", type: "text" },
      { key: "plan", label: "Plan", type: "text" },
      { key: "amount", label: "Amount", type: "currency", currency: "PKR" },
      { key: "due_date", label: "Due date", type: "date" },
      { key: "status", label: "Status", type: "text" },
    ],
    rows,
  };
}

// ---------------------------------------------------------------------------
// Inventory
// ---------------------------------------------------------------------------

function inventory(): SampleDataset {
  const random = rng(29);
  const products: [string, string][] = [
    ["USB-C cable 1m", "Electronics"], ["Wireless mouse", "Electronics"], ["Phone charger 20W", "Electronics"], ["Bluetooth speaker", "Electronics"],
    ["Power bank 10000mAh", "Electronics"], ["HDMI cable 2m", "Electronics"], ["LED desk lamp", "Electronics"], ["Webcam 1080p", "Electronics"],
    ["A4 paper ream", "Stationery"], ["Ballpoint pens (box)", "Stationery"], ["Sticky notes", "Stationery"], ["Stapler", "Stationery"],
    ["Whiteboard markers", "Stationery"], ["Notebook A5", "Stationery"], ["Desk organiser", "Stationery"], ["File folders (pack)", "Stationery"],
    ["Office chair", "Furniture"], ["Standing desk", "Furniture"], ["Bookshelf", "Furniture"], ["Filing cabinet", "Furniture"],
    ["Footrest", "Furniture"], ["Monitor stand", "Furniture"], ["Coffee beans 1kg", "Pantry"], ["Green tea (box)", "Pantry"],
    ["Sugar 1kg", "Pantry"], ["Paper cups (pack)", "Pantry"], ["Hand soap", "Cleaning"], ["Sanitiser 500ml", "Cleaning"],
    ["Floor cleaner", "Cleaning"], ["Trash bags (roll)", "Cleaning"], ["Microfibre cloths", "Cleaning"], ["Paper towels", "Cleaning"],
    ["Label printer", "Electronics"], ["Barcode scanner", "Electronics"], ["Receipt paper (box)", "Stationery"], ["Packing tape", "Stationery"],
    ["Bubble wrap roll", "Stationery"], ["Shipping boxes (10)", "Stationery"], ["Extension cord", "Electronics"], ["Surge protector", "Electronics"],
  ];
  const suppliers = ["TechSource", "OfficeHub", "HomeWorks", "FreshSupply", "CleanCo"];
  const supplierFor: Record<string, string> = {
    Electronics: "TechSource",
    Stationery: "OfficeHub",
    Furniture: "HomeWorks",
    Pantry: "FreshSupply",
    Cleaning: "CleanCo",
  };

  const rows: RowData[] = products.map(([product, category], i) => {
    const reorder = 5 + Math.floor(random() * 4) * 5;
    const stock = Math.floor(random() * 80);
    const price = category === "Furniture" ? 180 + Math.floor(random() * 40) * 10 : 3 + Math.floor(random() * 60) * 2.5;
    return {
      sku: `SKU-${1001 + i}`,
      product,
      category,
      stock,
      reorder_level: reorder,
      unit_price: price,
      supplier: supplierFor[category] ?? pick(random, suppliers),
    };
  });

  rows[2].stock = 3; // below reorder level
  rows[2].reorder_level = 15;
  rows[13].stock = 0;
  rows[13].reorder_level = 20;
  rows[9].category = "stationery";
  rows[11].category = "stationery";
  rows[4].supplier = null;
  rows[18].supplier = null;
  rows[26].supplier = null;
  rows[7].unit_price = 9500; // likely a typo
  rows[21].product = " Monitor stand";
  rows.push({ ...rows[20] }); // exact copy

  return {
    id: "inventory",
    name: "Inventory",
    description: "About 40 products with stock levels, reorder points, prices and suppliers.",
    sourceFilename: "inventory.xlsx",
    columns: [
      { key: "sku", label: "SKU", type: "text" },
      { key: "product", label: "Product", type: "text" },
      { key: "category", label: "Category", type: "text" },
      { key: "stock", label: "Stock", type: "number" },
      { key: "reorder_level", label: "Reorder level", type: "number" },
      { key: "unit_price", label: "Unit price", type: "currency", currency: "PKR" },
      { key: "supplier", label: "Supplier", type: "text" },
    ],
    rows,
  };
}

// ---------------------------------------------------------------------------
// Monthly expenses
// ---------------------------------------------------------------------------

function expenses(): SampleDataset {
  const random = rng(47);
  const vendors: [string, string, number][] = [
    ["City Rentals", "Rent", 85000], ["K-Electric", "Utilities", 14000], ["PTCL", "Utilities", 4200], ["OfficeHub", "Supplies", 6500],
    ["Foodpanda Business", "Meals", 3800], ["Daraz", "Supplies", 9200], ["Google Workspace", "Software", 5400], ["Careem", "Travel", 2600],
    ["Meezan Bank", "Fees", 1500], ["Zoom", "Software", 3300],
  ];
  const people = ["Ayesha", "Bilal", "Hira"];
  const rows: RowData[] = [];
  for (let i = 0; i < 30; i += 1) {
    const [vendor, category, base] = vendors[i % vendors.length];
    rows.push({
      date: isoDate(2026, 10 + Math.floor(i / 10), 1 + ((i * 3) % 28)),
      vendor,
      category,
      amount: Math.round(base * (0.9 + random() * 0.25)),
      paid_by: pick(random, people),
      receipt: random() > 0.25,
    });
  }
  rows[6].category = "software";
  rows[16].paid_by = null;
  rows[22].amount = 1_250_000;
  rows[9].vendor = "Zoom ";

  return {
    id: "expenses",
    name: "Monthly expenses",
    description: "30 expenses with vendors, categories, who paid and whether there is a receipt.",
    sourceFilename: "monthly-expenses.xlsx",
    columns: [
      { key: "date", label: "Date", type: "date" },
      { key: "vendor", label: "Vendor", type: "text" },
      { key: "category", label: "Category", type: "text" },
      { key: "amount", label: "Amount", type: "currency", currency: "PKR" },
      { key: "paid_by", label: "Paid by", type: "text" },
      { key: "receipt", label: "Receipt", type: "boolean" },
    ],
    rows,
  };
}

export const SAMPLE_DATASETS: readonly SampleDataset[] = [customers(), inventory(), expenses()];

export function getSample(id: string): SampleDataset | null {
  return SAMPLE_DATASETS.find((s) => s.id === id) ?? null;
}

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

// ---------------------------------------------------------------------------
// Sales orders (long enough to scroll)
// ---------------------------------------------------------------------------

function salesOrders(): SampleDataset {
  const random = rng(61);
  const items: [string, string, number][] = [
    ["Wireless earbuds", "Audio", 6500], ["Phone case", "Accessories", 1200], ["Smart watch", "Wearables", 18500], ["Laptop sleeve", "Accessories", 2800],
    ["Bluetooth speaker", "Audio", 9200], ["Screen protector", "Accessories", 700], ["Fitness band", "Wearables", 7400], ["Power bank", "Accessories", 4600],
    ["Gaming mouse", "Computing", 5200], ["Mechanical keyboard", "Computing", 12800],
  ];
  const regions = ["North", "South", "East", "West"];
  const channels = ["Website", "Daraz", "Instagram", "Walk-in"];
  const reps = ["Ayesha", "Bilal", "Hira", "Usman"];
  const statuses = ["Delivered", "Delivered", "Delivered", "Shipped", "Pending", "Returned"];

  const rows: RowData[] = [];
  for (let i = 0; i < 160; i += 1) {
    const [product, category, price] = pick(random, items);
    const quantity = 1 + Math.floor(random() * 4);
    rows.push({
      order_id: `ORD-${3001 + i}`,
      order_date: isoDate(2026, 1 + Math.floor(random() * 11), 1 + Math.floor(random() * 28)),
      product,
      category,
      quantity,
      total: price * quantity,
      region: pick(random, regions),
      channel: pick(random, channels),
      sales_rep: pick(random, reps),
      status: pick(random, statuses),
    });
  }

  rows[7].status = "delivered";
  rows[21].status = "DELIVERED";
  rows[34].region = "north";
  rows[48].sales_rep = null;
  rows[63].sales_rep = null;
  rows[77].channel = null;
  rows[90].quantity = 0;
  rows[104].total = 2_450_000; // likely a typo
  rows[118].product = " Power bank";
  rows.push({ ...rows[12] }, { ...rows[55] }); // exact copies

  return {
    id: "sales-orders",
    name: "Sales orders",
    description: "About 160 orders with products, regions, channels and delivery status. Long enough to scroll.",
    sourceFilename: "sales-orders.xlsx",
    columns: [
      { key: "order_id", label: "Order ID", type: "text" },
      { key: "order_date", label: "Order date", type: "date" },
      { key: "product", label: "Product", type: "text" },
      { key: "category", label: "Category", type: "text" },
      { key: "quantity", label: "Quantity", type: "number" },
      { key: "total", label: "Total", type: "currency", currency: "PKR" },
      { key: "region", label: "Region", type: "text" },
      { key: "channel", label: "Channel", type: "text" },
      { key: "sales_rep", label: "Sales rep", type: "text" },
      { key: "status", label: "Status", type: "text" },
    ],
    rows,
  };
}

// ---------------------------------------------------------------------------
// Team directory
// ---------------------------------------------------------------------------

function team(): SampleDataset {
  const random = rng(73);
  const first = ["Ali", "Sara", "Hassan", "Mahnoor", "Taimoor", "Areeba", "Danish", "Laiba", "Fahad", "Noor", "Shahzaib", "Hania", "Rehan", "Amna", "Junaid"];
  const last = ["Khan", "Iqbal", "Nawaz", "Baig", "Javed", "Mirza", "Zafar", "Anwar"];
  const roles: [string, string, number][] = [
    ["Engineering", "Software engineer", 220000], ["Engineering", "QA engineer", 150000], ["Sales", "Account executive", 140000],
    ["Sales", "Sales manager", 260000], ["Marketing", "Content marketer", 120000], ["Finance", "Accountant", 135000],
    ["Operations", "Operations lead", 190000], ["Support", "Support agent", 85000],
  ];
  const statuses = ["Active", "Active", "Active", "Active", "On leave", "Probation"];

  const rows: RowData[] = [];
  for (let i = 0; i < 36; i += 1) {
    const f = first[i % first.length];
    const l = last[(i * 5 + Math.floor(i / first.length)) % last.length];
    const [department, role, base] = pick(random, roles);
    rows.push({
      name: `${f} ${l}`,
      email: `${f}.${l}${i + 1}@company.example`.toLowerCase(),
      department,
      role,
      salary: base + Math.floor(random() * 8) * 5000,
      hire_date: isoDate(2021 + Math.floor(random() * 5), 1 + Math.floor(random() * 12), 1 + Math.floor(random() * 28)),
      status: pick(random, statuses),
    });
  }

  rows[4].email = null;
  rows[13].email = null;
  rows[9].email = "noor.mirza.company.example";
  rows[6].department = "engineering";
  rows[18].department = "sales";
  rows[22].status = "active";
  rows[11].name = " Sara Iqbal ";
  rows[27].salary = 9_800_000; // likely a typo
  rows[30].salary = null;
  rows.push({ ...rows[8] }); // exact copy

  return {
    id: "team",
    name: "Team directory",
    description: "About 35 employees with department, role, salary, hire date and status.",
    sourceFilename: "team-directory.xlsx",
    columns: [
      { key: "name", label: "Name", type: "text" },
      { key: "email", label: "Email", type: "email" },
      { key: "department", label: "Department", type: "text" },
      { key: "role", label: "Role", type: "text" },
      { key: "salary", label: "Salary", type: "currency", currency: "PKR" },
      { key: "hire_date", label: "Hire date", type: "date" },
      { key: "status", label: "Status", type: "text" },
    ],
    rows,
  };
}

// ---------------------------------------------------------------------------
// Sales leads
// ---------------------------------------------------------------------------

function leads(): SampleDataset {
  const random = rng(89);
  const companies = ["Nova Textiles", "Bright Dental", "Skyline Realty", "Urban Bites", "Alpha Logistics", "Green Leaf Organics", "Pixel Studio", "Metro Gym", "Crescent Travels", "Zenith Tutors"];
  const contacts = ["Adeel", "Bushra", "Faisal", "Gul", "Humaira", "Irfan", "Jawad", "Kiran", "Luqman", "Mariam"];
  const sources = ["Referral", "Website", "LinkedIn", "Cold call", "Event"];
  const stages = ["New", "Contacted", "Meeting set", "Proposal sent", "Won", "Lost"];

  const rows: RowData[] = [];
  for (let i = 0; i < 40; i += 1) {
    const company = companies[i % companies.length];
    const contact = contacts[(i * 7 + Math.floor(i / companies.length)) % contacts.length];
    rows.push({
      company: i < companies.length ? company : `${company} ${Math.floor(i / companies.length) + 1}`,
      contact,
      email: `${contact}@${company.toLowerCase().replace(/[^a-z]/g, "")}.example`.toLowerCase(),
      source: pick(random, sources),
      stage: pick(random, stages),
      deal_value: 25000 + Math.floor(random() * 40) * 5000,
      next_follow_up: isoDate(2026, 12, 1 + Math.floor(random() * 28)),
    });
  }

  rows[3].email = null;
  rows[10].email = null;
  rows[16].email = "kiran.at.pixelstudio.example";
  rows[5].stage = "won";
  rows[20].stage = "LOST";
  rows[8].source = "linkedin";
  rows[14].deal_value = null;
  rows[25].deal_value = 52_000_000; // likely a typo
  rows[31].next_follow_up = null;
  rows[2].company = "Skyline Realty ";
  rows.push({ ...rows[7] }); // exact copy

  return {
    id: "leads",
    name: "Sales leads",
    description: "About 40 leads with source, pipeline stage, deal value and next follow-up date.",
    sourceFilename: "sales-leads.xlsx",
    columns: [
      { key: "company", label: "Company", type: "text" },
      { key: "contact", label: "Contact", type: "text" },
      { key: "email", label: "Email", type: "email" },
      { key: "source", label: "Source", type: "text" },
      { key: "stage", label: "Stage", type: "text" },
      { key: "deal_value", label: "Deal value", type: "currency", currency: "PKR" },
      { key: "next_follow_up", label: "Next follow-up", type: "date" },
    ],
    rows,
  };
}

export const SAMPLE_DATASETS: readonly SampleDataset[] = [customers(), inventory(), expenses(), salesOrders(), team(), leads()];

export function getSample(id: string): SampleDataset | null {
  return SAMPLE_DATASETS.find((s) => s.id === id) ?? null;
}

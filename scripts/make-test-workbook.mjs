// Builds a workbook with several tabs for trying out imports: node scripts/make-test-workbook.mjs [output.xlsx]
// Default output: test-files/sheetpilot-multi-tab-test.xlsx
import ExcelJS from "exceljs";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";

const out = process.argv[2] ?? "test-files/sheetpilot-multi-tab-test.xlsx";
mkdirSync(dirname(out), { recursive: true });

// Same data every time: a tiny seeded generator instead of Math.random.
let seed = 7;
const next = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
const pick = (list) => list[Math.floor(next() * list.length)];
const between = (lo, hi) => lo + Math.floor(next() * (hi - lo + 1));

const FIRST = ["Ayesha", "Bilal", "Chand", "Dawood", "Eman", "Farhan", "Gul", "Hina", "Imran", "Javeria", "Kashif", "Laiba", "Mubashir", "Nadia", "Omar", "Parveen", "Qasim", "Rabia", "Saad", "Tahira"];
const LAST = ["Khan", "Raza", "Ahmed", "Siddiqui", "Malik", "Sheikh", "Butt", "Chaudhry", "Iqbal", "Hussain"];
const CITIES = ["Lahore", "Karachi", "Islamabad", "Rawalpindi", "Faisalabad", "Multan", "Peshawar", "Quetta"];
const PRODUCTS = [
  ["Notebook A5", 180],
  ["Gel pen (box)", 450],
  ["Desk lamp", 2400],
  ["USB hub", 3200],
  ["Wireless mouse", 1800],
  ["Water bottle", 950],
];
const HEADER_FILL = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
const HEADER_FONT = { bold: true, color: { argb: "FFFFFFFF" } };

function styleHeader(row) {
  row.eachCell((cell) => {
    cell.fill = HEADER_FILL;
    cell.font = HEADER_FONT;
    cell.alignment = { vertical: "middle", horizontal: "left" };
  });
}

const wb = new ExcelJS.Workbook();

// 1. Customers: clean table, coloured header, frozen row, South Asian digit grouping, Yes/No, dates.
const customers = wb.addWorksheet("Customers", { views: [{ state: "frozen", ySplit: 1 }] });
customers.columns = [
  { header: "Name", width: 24 },
  { header: "Email", width: 30 },
  { header: "Phone", width: 16 },
  { header: "City", width: 14 },
  { header: "Joined", width: 14, style: { numFmt: "dd-mmm-yyyy" } },
  { header: "Active", width: 8 },
  { header: "Balance (Rs.)", width: 16 },
];
styleHeader(customers.getRow(1));
const customerNames = [];
for (let i = 0; i < 40; i += 1) {
  const name = `${FIRST[i % FIRST.length]} ${pick(LAST)}`;
  customerNames.push(name);
  const email = `${name.toLowerCase().replace(" ", ".")}${i}@example.com`;
  const phone = `03${between(0, 4)}${between(10000000, 99999999)}`;
  const joined = new Date(Date.UTC(2025, between(0, 11), between(1, 28)));
  const balance = between(0, 2500000);
  // Written the way a lakh/crore sheet shows it: 12,34,567
  const grouped = String(balance).replace(/\B(?=(\d{2})*\d{3}$)/g, ",");
  customers.addRow([name, email, phone, pick(CITIES), joined, next() > 0.25 ? "Yes" : "No", `Rs. ${grouped}`]);
}

// 2. Orders: formulas (Total = Qty x Price) with their calculated results, and a hyperlink.
const orders = wb.addWorksheet("Orders", { views: [{ state: "frozen", ySplit: 1 }] });
orders.columns = [
  { header: "Order ID", width: 12 },
  { header: "Customer", width: 24 },
  { header: "Product", width: 18 },
  { header: "Qty", width: 6 },
  { header: "Unit price", width: 12, style: { numFmt: "#,##0" } },
  { header: "Total", width: 12, style: { numFmt: "#,##0" } },
  { header: "Order date", width: 14, style: { numFmt: "yyyy-mm-dd" } },
  { header: "Status", width: 12 },
  { header: "Tracking", width: 28 },
];
styleHeader(orders.getRow(1));
for (let i = 0; i < 60; i += 1) {
  const [product, price] = pick(PRODUCTS);
  const qty = between(1, 12);
  const row = i + 2;
  const status = pick(["Paid", "Paid", "Paid", "Pending", "Refunded"]);
  const added = orders.addRow([
    `ORD-${1000 + i}`,
    pick(customerNames),
    product,
    qty,
    price,
    { formula: `D${row}*E${row}`, result: qty * price },
    new Date(Date.UTC(2026, between(0, 11), between(1, 28))),
    status,
    { text: `track/${1000 + i}`, hyperlink: `https://example.com/track/${1000 + i}` },
  ]);
  if (status === "Refunded") added.getCell(8).font = { color: { argb: "FFC00000" }, bold: true };
}

// 3. Inventory: a Category cell merged down several rows, as people often do by hand.
const inventory = wb.addWorksheet("Inventory");
inventory.addRow(["Category", "SKU", "Item", "In stock", "Reorder at", "Price"]);
styleHeader(inventory.getRow(1));
inventory.columns.forEach((c) => (c.width = 16));
const groups = [
  ["Stationery", [["ST-001", "Notebook A5", 140, 40, 180], ["ST-002", "Gel pen (box)", 22, 30, 450], ["ST-003", "Sticky notes", 90, 25, 120]]],
  ["Electronics", [["EL-001", "USB hub", 15, 10, 3200], ["EL-002", "Wireless mouse", 8, 12, 1800], ["EL-003", "Desk lamp", 31, 10, 2400], ["EL-004", "Webcam", 4, 6, 5600]]],
  ["Kitchen", [["KI-001", "Water bottle", 60, 20, 950], ["KI-002", "Lunch box", 18, 15, 780]]],
];
let rowNumber = 2;
for (const [category, items] of groups) {
  const start = rowNumber;
  for (const [sku, item, stock, reorder, price] of items) {
    inventory.addRow([category, sku, item, stock, reorder, price]);
    rowNumber += 1;
  }
  inventory.mergeCells(start, 1, rowNumber - 1, 1);
}

// 4. Summary: a title and notes above the header row, like a report someone prepared by hand.
const summary = wb.addWorksheet("Summary");
summary.addRow(["Sales summary: 2026"]);
summary.getRow(1).font = { bold: true, size: 16 };
summary.mergeCells("A1:D1");
summary.addRow(["Prepared by: Finance team"]);
summary.addRow([]);
summary.addRow(["Month", "Region", "Sales", "Target"]);
styleHeader(summary.getRow(4));
const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
months.forEach((month) => summary.addRow([month, pick(["North", "South", "Central"]), between(800000, 2400000), 1500000]));
summary.columns.forEach((c) => (c.width = 14));

// 5. Scratch: hidden on purpose; it should be listed as hidden and left unticked.
const scratch = wb.addWorksheet("Scratch (hidden)", { state: "hidden" });
scratch.addRow(["Temp", "Calc"]);
for (let i = 1; i <= 8; i += 1) scratch.addRow([`row ${i}`, i * 3]);

// 6. Empty notes: no data at all, so it is skipped.
wb.addWorksheet("Empty notes");

// 7. Numbers only: no header row, so it cannot be imported and the picker says why.
const numbers = wb.addWorksheet("Only numbers");
for (let i = 0; i < 5; i += 1) numbers.addRow([between(1, 99), between(1, 99), between(1, 99)]);

await wb.xlsx.writeFile(out);
console.log(`Wrote ${out}`);

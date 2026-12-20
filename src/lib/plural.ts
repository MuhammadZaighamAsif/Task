/** "1 row" / "12 rows": the count (with thousands separators) and the matching word form. */
export function plural(count: number, one: string, many: string = `${one}s`): string {
  return `${count.toLocaleString("en-US")} ${count === 1 ? one : many}`;
}

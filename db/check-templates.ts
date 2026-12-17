import { db } from "./client.js";
import { shiftTemplates } from "./schema.js";

async function main() {
  const rows = await db.select().from(shiftTemplates);
  rows.sort((a, b) => a.name.localeCompare(b.name));

  console.log("id | name | start–end | type");
  console.log("─".repeat(70));
  for (const r of rows) {
    console.log(
      `${r.id.slice(0, 8)} | ${r.name} | ${r.startTime}–${r.endTime} | ${r.type ?? "NULL"}`
    );
  }
  console.log(`\nВсего: ${rows.length}`);

  console.log("\nПроверка критерия ТК (больше половины в 22:00–06:00 → night):");
  let bad = 0;
  for (const r of rows) {
    const expected = isNightByDuration(r.startTime, r.endTime) ? "night" : "day";
    const ok = r.type === expected;
    if (!ok) bad++;
    console.log(`  ${ok ? "✓" : "✗"} ${r.name}: type=${r.type}, ожидалось=${expected}`);
  }
  if (bad === 0) console.log("\n✅ Бэкфилл корректен для всех шаблонов.");
  else console.log(`\n⚠ Расхождений: ${bad}. Пришли вывод — поправлю бэкфилл.`);

  process.exit(0);
}

function isNightByDuration(start: string, end: string): boolean {
  const toMin = (t: string) => {
    const [h, m] = t.split(":").map(Number);
    return h * 60 + m;
  };
  let s = toMin(start);
  let e = toMin(end);
  if (e <= s) e += 1440;
  let night = 0;
  for (let t = s; t < e; t++) {
    const h = Math.floor((t % 1440) / 60);
    if (h >= 22 || h < 6) night++;
  }
  return night * 2 > e - s;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
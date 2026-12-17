import { db } from "../db/client.js";
import { sql } from "drizzle-orm";

async function main() {
  await db.execute(sql`ALTER TABLE organizations ALTER COLUMN require_shift_approval SET DEFAULT false`);
  await db.execute(sql`UPDATE organizations SET require_shift_approval = false`);
  console.log("✅ require_shift_approval: default=false, все организации переведены на false");
  process.exit(0);
}

main().catch((e) => {
  console.error("❌ Ошибка обновления БД:", e);
  process.exit(1);
});

import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import { admins, adminSettings, tenants } from "../../../shared/schema.js";
import { eq } from "drizzle-orm";
import bcrypt from "bcryptjs";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
const db = drizzle(pool);

async function main() {
  const adminEmail = process.env.ADMIN_EMAIL ?? "admin@whatsdash.com";
  const adminPassword = process.env.ADMIN_PASSWORD ?? "admin1234";
  const tenantEmail = "acme@example.com";

  if (!process.env.DATABASE_URL) throw new Error("DATABASE_URL is not set");

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const tenantHash = await bcrypt.hash("demo1234", 10);

  const existingAdmin = await db.select().from(admins).where(eq(admins.email, adminEmail));
  if (existingAdmin.length === 0) {
    await db.insert(admins).values({ email: adminEmail, passwordHash: adminHash, role: "SUPERADMIN" });
    console.log(`✅ Admin created: ${adminEmail}`);
  } else {
    console.log(`ℹ️  Admin already exists: ${adminEmail}`);
  }

  await db.insert(adminSettings)
    .values({ id: 1, adminEmail, defaultModel: "openai/gpt-4o-mini" })
    .onConflictDoUpdate({
      target: adminSettings.id,
      set: { adminEmail, updatedAt: new Date() },
    });
  console.log(`✅ Admin settings upserted (defaultModel: openai/gpt-4o-mini)`);

  const existingTenant = await db.select().from(tenants).where(eq(tenants.email, tenantEmail));
  if (existingTenant.length === 0) {
    await db.insert(tenants).values({
      name: "Acme Corp",
      email: tenantEmail,
      passwordHash: tenantHash,
      plan: "PRO",
      status: "ACTIVE",
      paymentVerified: true,
      tokensUsed: 0,
      messagesUsed: 0,
    });
    console.log(`✅ Demo tenant created: ${tenantEmail}`);
  } else {
    console.log(`ℹ️  Demo tenant already exists: ${tenantEmail}`);
  }

  console.log(`\n✅ Seed successful.`);
  console.log(`   Admin email:  ${adminEmail}  /  ${adminPassword}`);
  console.log(`   Tenant email: ${tenantEmail}  /  demo1234`);

  await pool.end();
}

main().catch((e) => {
  console.error("❌ Seed failed:", e);
  process.exit(1);
});

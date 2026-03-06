import { drizzle } from "drizzle-orm/node-postgres";
import { eq, desc, count, sql, and, gte, lte, isNull, isNotNull, or } from "drizzle-orm";
import pg from "pg";

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
export const db = drizzle(pool);
export { eq, desc, count, sql, and, gte, lte, isNull, isNotNull, or };

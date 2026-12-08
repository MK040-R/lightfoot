import "dotenv/config";
import { defineConfig } from "prisma/config";

// The CLI (migrate, seed) uses the direct connection. The app at runtime uses
// DATABASE_URL (Supabase pooler) through @prisma/adapter-pg, see src/lib/db/client.ts.
export default defineConfig({
  schema: "prisma/schema.prisma",
  migrations: {
    path: "prisma/migrations",
    seed: "tsx prisma/seed.ts",
  },
  datasource: {
    url: process.env.DIRECT_URL ?? process.env.DATABASE_URL,
  },
});

import { execSync } from "node:child_process";

/** Database tests need TEST_DATABASE_URL (a throwaway Postgres). Migrations are applied once. */
export default function setup() {
  const url = process.env.TEST_DATABASE_URL;
  if (!url) {
    console.warn("\n[tests] TEST_DATABASE_URL not set: database tests are skipped.\n");
    return;
  }
  execSync("npx prisma migrate deploy", { stdio: "inherit", env: { ...process.env, DATABASE_URL: url, DIRECT_URL: url } });
}

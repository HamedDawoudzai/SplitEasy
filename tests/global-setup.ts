import { execSync } from "node:child_process";
import { rmSync } from "node:fs";

// Build a fresh SQLite database for the API tests by applying the committed
// migrations, which also checks that the migrations match the schema.
export default function setup() {
  for (const suffix of ["", "-journal"]) rmSync(`prisma/test.db${suffix}`, { force: true });
  execSync("npx prisma migrate deploy", {
    env: { ...process.env, DATABASE_URL: "file:./test.db", CHECKPOINT_DISABLE: "1" },
    stdio: "pipe",
  });
}

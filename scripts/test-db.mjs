import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { config } from "dotenv";

config({ path: ".env", quiet: true });
config({ path: ".env.test", override: true, quiet: true });

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

if (!testDatabaseUrl) {
  console.error(
    "Set TEST_DATABASE_URL in .env.test to a dedicated test database, then retry.",
  );
  process.exit(1);
}

const prismaCli = fileURLToPath(
  new URL("../node_modules/prisma/build/index.js", import.meta.url),
);

const result = spawnSync(
  process.execPath,
  [prismaCli, "migrate", "deploy"],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      DATABASE_URL: testDatabaseUrl,
      DIRECT_URL: testDatabaseUrl,
    },
  },
);

process.exit(result.status ?? 1);

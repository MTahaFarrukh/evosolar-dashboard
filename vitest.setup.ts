import { config } from "dotenv";

config({ path: ".env", quiet: true });
config({ path: ".env.test", override: true, quiet: true });

const testDatabaseUrl = process.env.TEST_DATABASE_URL?.trim();

if (testDatabaseUrl) {
  process.env.DATABASE_URL = testDatabaseUrl;
  process.env.DIRECT_URL = testDatabaseUrl;
}

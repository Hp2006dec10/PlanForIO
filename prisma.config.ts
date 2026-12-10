import "dotenv/config";
import { defineConfig, env } from "prisma/config";

const cliUrl = new URL(process.env.DIRECT_URL || env("DATABASE_URL"));
if (cliUrl.hostname.endsWith(".pooler.supabase.com") && cliUrl.port === "6543") {
  cliUrl.port = "5432";
  cliUrl.searchParams.delete("pgbouncer");
}

export default defineConfig({
  schema: "./prisma/schema.prisma",
  datasource: {
    url: cliUrl.toString(),
  },
});

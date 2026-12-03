// Local CLI only. Node 24 can load the shared TypeScript validation schema.
import { readFile } from "node:fs/promises";
import postgres from "postgres";
import { establishmentSchema } from "../lib/onboarding/config.ts";

const [file, ...extra] = process.argv.slice(2);
if (!file || extra.length) throw new Error("Expected one establishment JSON file");
const config = establishmentSchema.parse(JSON.parse(await readFile(file, "utf8")));
if (!process.env.GF_LOCAL_DB_PASSWORD) throw new Error("Local database owner password required");
const db = postgres({
  host: "127.0.0.1", port: 54322, database: "postgres", username: "postgres",
  password: process.env.GF_LOCAL_DB_PASSWORD, max: 1, connect_timeout: 4,
});
try {
  await db.begin(async tx => {
    await tx`insert into public.tenants (id, slug, name, active)
      values (${config.id}, ${config.slug}, ${config.name}, ${config.active})
      on conflict (id) do update set slug = excluded.slug, name = excluded.name,
        active = excluded.active`;
    await tx`insert into public.establishment_presentations (tenant_id, presentation)
      values (${config.id}, ${tx.json(config.profile)})
      on conflict (tenant_id) do update set presentation = excluded.presentation`;
    await tx`insert into public.tenant_settings (tenant_id) values (${config.id})
      on conflict (tenant_id) do nothing`;
  });
  console.log(config.slug, config.active ? "active" : "suspended");
} finally {
  await db.end();
}

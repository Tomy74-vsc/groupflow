// Local CLI only. Node 24 can load the shared TypeScript validation schema.
import { randomUUID } from "node:crypto";
import { isAbsolute, join } from "node:path";
import { readFile, rename, rm, writeFile } from "node:fs/promises";
import postgres from "postgres";
import { establishmentSchema, publicProjection } from "../lib/onboarding/config.ts";

const [file, operation, ...extra] = process.argv.slice(2);
if (!file || extra.length || (operation && !["--publish", "--withdraw"].includes(operation)))
  throw new Error("Expected an establishment JSON file and optional --publish or --withdraw");
const input = JSON.parse(await readFile(file, "utf8"));
if (!process.env.GF_LOCAL_DB_PASSWORD) throw new Error("Local database owner password required");
const directory = process.env.GF_PUBLICATION_DIR;

const db = postgres({
  host: "127.0.0.1", port: 54322, database: "postgres", username: "postgres",
  password: process.env.GF_LOCAL_DB_PASSWORD, max: 1, connect_timeout: 4,
});
try {
  if (operation === "--withdraw") {
    const id = establishmentSchema.shape.id.parse(input.id);
    await db.begin(async tx => {
      const [tenant] = await tx`select id from public.tenants where id = ${id} for update`;
      if (!tenant) throw new Error("Unknown establishment");
      await tx`delete from inquiry_private.publications where tenant_id = ${id}`;
    });
    console.log("Publication withdrawn");
  } else {
    await provision(establishmentSchema.parse(input));
  }
} finally {
  await db.end();
}

async function provision(config) {
  if (operation === "--publish" && (!config.active || !directory || !isAbsolute(directory)))
    throw new Error("Publication requires an active establishment and an absolute server manifest directory");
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
    if (operation === "--publish") {
      const revision = randomUUID();
      await tx`insert into inquiry_private.publications (tenant_id, revision) values (${config.id}, ${revision})
        on conflict (tenant_id) do update set revision = excluded.revision`;
      const path = join(directory, config.slug + ".json");
      const staging = path + "." + revision;
      try {
        await writeFile(staging, JSON.stringify(publicProjection(config, revision)), { mode: 0o600, flag: "wx" });
        await rename(staging, path);
      } finally { await rm(staging, { force: true }); }
    }
  });
  console.log(config.slug, config.active ? "active" : "suspended");
}

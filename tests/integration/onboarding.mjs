import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtemp, readFile, writeFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import postgres from "postgres";

export async function provisionFixtures(status) {
  const url = new URL(status.DB_URL);
  assert.equal(url.hostname, "127.0.0.1");
  assert.equal(url.port, "54322");
  const sql = postgres(url.href, { max: 1 });
  const temp = await mkdtemp(join(tmpdir(), "gf08-"));
  const venues = await Promise.all(["cedar-room", "blue-kettle"].map(async slug =>
    JSON.parse(await readFile("fixtures/onboarding/" + slug + ".json", "utf8"))));
  async function apply(config, success = true) {
    const file = join(temp, "config.json");
    await writeFile(file, JSON.stringify(config));
    const result = spawnSync(process.execPath, ["scripts/provision-establishment.mjs", file], {
      env: { PATH: process.env.PATH, GF_LOCAL_DB_PASSWORD: decodeURIComponent(url.password) },
      stdio: "ignore",
    });
    assert.equal(result.status, success ? 0 : 1);
  }
  async function snapshot() {
    return [...await sql`select t.id,t.name,t.slug,t.active,p.presentation,s.notification_email
      from public.tenants t join public.establishment_presentations p on p.tenant_id=t.id
      join public.tenant_settings s on s.tenant_id=t.id order by t.slug`];
  }
  async function close() { await sql.end(); await rm(temp, {recursive:true,force:true}); }
  try {
    assert.equal((await snapshot()).length, 0);
    for (const venue of venues) await apply(venue);
    const initial = await snapshot();
    assert.equal(initial.length, 2);
    for (const {profile, ...tenant} of venues) {
      assert.deepEqual(initial.find(row => row.id === tenant.id), {...tenant, presentation:profile, notification_email:null});
    }
    const [a,b] = venues;
    await apply(a);
    await apply({...b, slug:a.slug, name:"Must roll back"}, false);
    await apply({...b, slug:"sleeping-orchard"}, false);
    await apply({...b, profile:{...b.profile,image:"https://example.invalid/image"}}, false);
    await apply({...b, profile:{...b.profile,groupSettings:{...b.profile.groupSettings,maxGuests:0}}}, false);
    assert.deepEqual(await snapshot(), initial);
    console.log("PASS two CLI creations, repeat apply, invalid input and slug collision without mutation");
    return { venues, apply, snapshot, initial, close };
  } catch (error) { await close(); throw error; }
}

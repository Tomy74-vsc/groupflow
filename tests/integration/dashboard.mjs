// Run against the local Supabase stack and a local Next server configured with its publishable key.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync, spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3107";
const config = JSON.parse(execFileSync("supabase", ["status","-o","json"], {encoding:"utf8",stdio:["ignore","pipe","ignore"]}));
const db = new URL(config.DB_URL);
assert.equal(db.hostname,"127.0.0.1");
assert.equal(db.port,"54322");
assert.equal(config.API_URL,"http://127.0.0.1:54321");
assert.match(db.protocol, /^postgres(ql)?:$/);
const sql = postgres(db.href,{max:1});
const north = randomUUID(), south = randomUUID(), other = randomUUID();
const email = randomUUID() + "@example.invalid", password = randomUUID();
const publicKey = config.PUBLISHABLE_KEY || config.ANON_KEY;
const admin = createClient(config.API_URL, config.SECRET_KEY || config.SERVICE_ROLE_KEY, {
  auth:{persistSession:false, autoRefreshToken:false}
});
const server = spawn(process.execPath, ["node_modules/next/dist/bin/next","dev","--webpack","-H","127.0.0.1","-p","3107"], {
  stdio:"ignore", env:{ PATH:process.env.PATH, HOME:process.env.HOME, NEXT_TELEMETRY_DISABLED:"1",
    NEXT_PUBLIC_SUPABASE_URL:config.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:publicKey }
});
let browser, user;
let stage = "local setup";
async function session(context) {
  const chunks = (await context.cookies(origin)).filter(c => /^sb-.+-auth-token(?:\.\d+)?$/.test(c.name))
    .sort((a,b) => a.name.localeCompare(b.name, "en", {numeric:true}));
  const value = chunks.map(c => c.value).join("");
  assert.ok(value.startsWith("base64-"));
  return JSON.parse(Buffer.from(value.slice(7),"base64url").toString());
}
try {
  for (let i=0; i<60; i++) {
    assert.equal(server.exitCode,null);
    if (await fetch(origin + "/dashboard/login").then(r=>r.ok).catch(()=>false)) break;
    await delay(500);
  }
  browser = await chromium.launch({channel:"chrome"});
  const created = await admin.auth.admin.createUser({email,password,email_confirm:true});
  assert.ok(!created.error && created.data.user);
  user = created.data.user.id;
  await sql.begin(async tx => {
    await tx`insert into public.tenants(id,name,slug) values (${north},'Juniper Hall',${north}),(${south},'Plum Hall',${south})`;
    await tx`insert into public.memberships(tenant_id,user_id) values (${north},${user})`;
    await tx`insert into public.inquiries(tenant_id,contact_email,party_size,requested_date)
      select ${north},'guest@example.invalid',10+i,'2027-01-15'::date+i from generate_series(1,11) i`;
    await tx`insert into public.inquiries(tenant_id,id,contact_email,party_size,requested_date)
      values (${south},${other},'other@example.invalid',9,'2027-02-01')`;
  });
  stage = "dashboard login and navigation";
  const page = await browser.newPage();
  await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  const api = origin + "/dashboard/data";
  const read = query => page.request.get(api+"?"+new URLSearchParams(query));
  const write = data => page.request.post(api,{headers:{Origin:origin},data});
  stage = "signed-out read";
  assert.equal((await read({tenant:north})).status(),401);
  stage = "signed-out same-origin write";
  assert.equal((await write({tenant:north,inquiry:other,kind:"note",value:"Denied"})).status(),401);
  stage = "sign-in and establishment selection";
  await page.goto(origin + "/dashboard/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button",{name:"Sign in"}).click();
  await page.getByRole("link",{name:"Juniper Hall"}).click();
  stage = "first inbox navigation";
  await page.getByRole("link",{name:"Next"}).click();
  await page.getByRole("link",{name:"Previous"}).waitFor();
  stage = "near-expiry SSR cookie rotation";
  const before = await session(page.context());
  const wait = before.expires_at * 1000 - Date.now() - 60000;
  assert.ok(wait > 0 && wait < 150000);
  await delay(wait);
  const renewed = await read({tenant:north});
  assert.equal(renewed.status(),200);
  assert.ok((await renewed.headersArray()).some(h => h.name.toLowerCase() === "set-cookie"));
  const after = await session(page.context());
  assert.ok(after.expires_at > before.expires_at && after.refresh_token !== before.refresh_token && after.access_token !== before.access_token);
  console.log("PASS near-expiry dashboard read rotated the real Auth session cookie");
  stage = "pagination and permitted writes";
  const first = await (await read({tenant:north})).json();
  const last = await (await read({tenant:north,page:"2"})).json();
  assert.equal(first.rows.length,10);
  assert.equal(last.rows.length,1);
  assert.equal(new Set([...first.rows,...last.rows].map(r=>r.id)).size,11);
  const inquiry = last.rows[0].id;
  await page.getByRole("link",{name:last.rows[0].requested_date}).click();
  await page.getByLabel("Inquiry status").selectOption("in_progress");
  await page.getByRole("button",{name:"Save status"}).click();
  await page.getByText("Status updated.",{exact:true}).waitFor();
  await page.getByLabel("New note",{exact:false}).fill("Synthetic note");
  await page.getByRole("button",{name:"Add note"}).click();
  await page.getByText("Synthetic note",{exact:true}).waitFor();
  assert.equal(await page.getByRole("link",{name:/Reply to/}).getAttribute("href"),"mailto:guest@example.invalid");
  assert.deepEqual((await (await read({tenant:north,status:"in_progress"})).json()).rows.map(r=>r.id),[inquiry]);
  assert.equal((await sql`select status from public.inquiries where id=${inquiry}`)[0].status,"in_progress");
  assert.equal((await sql`select body from public.inquiry_notes where inquiry_id=${inquiry}`)[0].body,"Synthetic note");
  stage = "denied writes and suspension";
  assert.equal((await write({tenant:north,inquiry,kind:"status",previous:"new",value:"closed"})).status(),409);
  assert.equal((await read({tenant:south})).status(),403);
  assert.equal((await read({tenant:north,inquiry:other})).status(),404);
  for (const tenant of [north,south]) {
    for (const action of [{kind:"note",value:"Denied"},{kind:"status",previous:"new",value:"closed"}]) {
      const result = await write({tenant,inquiry:other,...action});
      assert.equal(result.status(),tenant === south ? 403 : action.kind === "note" ? 404 : 409);
    }
  }
  assert.equal((await sql`select status from public.inquiries where id=${other}`)[0].status,"new");
  assert.equal((await sql`select id from public.inquiry_notes where inquiry_id=${other}`).length,0);
  await sql`update public.tenants set active=false where id=${north}`;
  assert.equal((await read({tenant:north})).status(),403);
  assert.equal((await write({tenant:north,inquiry,kind:"note",value:"Denied"})).status(),403);
  assert.equal((await sql`select body from public.inquiry_notes where inquiry_id=${inquiry}`).length,1);
  assert.equal((await sql`select status from public.inquiries where id=${inquiry}`)[0].status,"in_progress");
  console.log("PASS local dashboard navigation, membership, mutations, filtering, pagination and denied writes");
} catch {
  console.error("FAIL",stage); // Avoid logging session data or local credentials.
  process.exitCode = 1;
} finally {
  server.kill();
  await browser?.close();
  await sql`delete from public.tenants where id in (${north},${south})`;
  if (user) await admin.auth.admin.deleteUser(user);
  await sql.end();
}

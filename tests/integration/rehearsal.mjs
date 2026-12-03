import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { appendFile, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import postgres from "postgres";
import { chromium } from "playwright";
import { audit, canonical, installOnHost, isolatedSites } from "../browser/install-link.mjs";
import { emailLink } from "./mailpit.mjs";

const app = "http://localhost:3000";
const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }));
const dbUrl = new URL(status.DB_URL);
assert.equal(dbUrl.hostname, "127.0.0.1");
assert.equal(dbUrl.port, "54322");
assert.equal(status.API_URL, "http://127.0.0.1:54321");
const db = postgres(dbUrl.href, { max: 1 });
const directory = await mkdtemp(join(tmpdir(), "gf12-"));
const inputDir = await mkdtemp(join(tmpdir(), "gf12-owner-"));
const publicKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
const inviteKey = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
const admin = createClient(status.API_URL, inviteKey, { auth: { persistSession: false, autoRefreshToken: false } });
const retrySecret = randomUUID(), intakePass = randomUUID(), workerPass = randomUUID();
const accounts = [];
const operators = new Map();
const venues = await Promise.all(["cedar-room", "blue-kettle"].map(async slug => ({
  ...JSON.parse(await readFile("fixtures/onboarding/" + slug + ".json", "utf8")), id: randomUUID(), slug: slug + "-groups",
})));
const messages = [];
const provider = createServer(async (req, res) => {
  if (req.method !== "POST" || req.url !== "/emails") return res.writeHead(404).end();
  const bytes = [];
  for await (const part of req) bytes.push(part);
  messages.push({ key: req.headers["idempotency-key"], ...JSON.parse(Buffer.concat(bytes).toString()) });
  res.writeHead(200, { "Content-Type": "application/json" }).end('{"id":"synthetic-delivery"}');
});

let stage = "setup", server, browser, rolesCreated = false;
function apply(venue, operation, file = join(inputDir, venue.slug + ".json")) {
  execFileSync(process.execPath, ["scripts/provision-establishment.mjs", file, ...(operation ? [operation] : [])], {
    stdio: "ignore", env: { PATH: process.env.PATH, GF_LOCAL_DB_PASSWORD: decodeURIComponent(dbUrl.password), GF_PUBLICATION_DIR: directory },
  });
}
async function checkHidden(base) {
  assert.equal((await fetch(base)).status, 404);
  assert.equal((await fetch(base + "/inquiry", { method: "POST", headers: { "Content-Type": "application/json" }, body: "{}" })).status, 404);
}
async function rehearse(venue, other) {
  const member = randomUUID() + "@example.invalid", operator = randomUUID() + "@example.invalid";
  const guest = "guest-" + venue.slug + "@example.invalid", restaurant = "desk-" + venue.slug + "@example.invalid";
  const pass = randomUUID();
  const start = performance.now();
  stage = venue.slug + " / owner configuration and active private draft";
  apply(venue);
  const base = app + "/r/" + venue.slug;
  await checkHidden(base);
  const account = await admin.auth.admin.createUser({ email: operator, password: pass, email_confirm: true });
  assert.ok(!account.error && account.data.user);
  accounts.push(account.data.user.id);
  await db`insert into public.memberships(tenant_id,user_id,role) values (${venue.id},${account.data.user.id},'operator')`;
  await db`update public.tenant_settings set notification_email=${restaurant} where tenant_id=${venue.id}`;
  const staff = await browser.newContext({ serviceWorkers: "block" });
  const visitors = await browser.newContext({ serviceWorkers: "block" });
  await isolatedSites(staff, app, venue.slug);
  const host = await isolatedSites(visitors, app, venue.slug);
  const op = await staff.newPage(), visitor = await visitors.newPage();
  stage = venue.slug + " / authorized operator and invitation";
  await op.goto(app + "/dashboard/login");
  await op.getByLabel("Email").fill(operator);
  await op.getByLabel("Password").fill(pass);
  await op.getByRole("button", { name: "Sign in" }).click();
  await op.getByRole("link", { name: venue.name }).waitFor();
  const view = app + "/onboarding/" + venue.id + "/view";
  assert.equal((await (await staff.request.get(view)).json()).installation, null);
  assert.equal((await staff.request.get(app + "/onboarding/" + other.id + "/view")).status(), 403);
  await op.goto(app + "/auth");
  await op.getByLabel("Tenant ID").fill(venue.id);
  await op.getByLabel("Invitee email").fill(member);
  await op.getByRole("button", { name: "Invite member" }).click();
  await op.getByText("Invitation sent.").waitFor();
  const team = await browser.newContext({ serviceWorkers: "block" });
  await isolatedSites(team, app, venue.slug);
  const inbox = await team.newPage();
  await inbox.goto(await emailLink("invite", member));
  await inbox.getByRole("button", { name: "Continue to set password" }).click();
  await inbox.getByLabel("New password").fill(randomUUID());
  await inbox.getByRole("button", { name: "Save password" }).click();
  await inbox.waitForURL(app + "/auth/tenants");
  const memberships = await (await team.request.get(app + "/auth/tenants")).json();
  assert.deepEqual(memberships, [{ tenant_id: venue.id, role: "member" }]);
  assert.equal((await team.request.get(view)).status(), 403);
  const [enrolled] = await db`select user_id from public.memberships where tenant_id=${venue.id} and role='member'`;
  accounts.push(enrolled.user_id);

  stage = venue.slug + " / explicit publication";
  apply(venue, "--publish");
  assert.equal((await (await staff.request.get(view)).json()).installation.href, canonical + "/r/" + venue.slug);
  for (const width of [375, 1280]) {
    stage = venue.slug + " / " + width + " / copy, paste and follow";
    await installOnHost(op, visitor, app, venue, width, host);
    if (width === 375) {
      const seconds = (performance.now() - start) / 1000;
      console.log("INSTALL", venue.slug, seconds.toFixed(2), "seconds through first usable installed link");
      if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, venue.slug + "=" + seconds.toFixed(2) + "\n");
      assert.ok(seconds < 900);
    }
    stage = venue.slug + " / " + width + " / receipt and notification";
    await visitor.getByLabel("Email", { exact: true }).fill(guest);
    await visitor.getByLabel("Guests", { exact: true }).fill("10");
    await visitor.getByLabel("Requested date").fill("2099-06-01");
    await visitor.getByRole("checkbox").check();
    await visitor.getByRole("button", { name: "Send inquiry" }).click();
    await visitor.getByText("Your inquiry was received.").waitFor();
    await audit(visitor, venue.slug + "-" + width + "-receipt");
    const previous = messages.length;
    for (let i = 0; i < 2; i++) {
      const delivered = await fetch(app + "/api/notifications/retry", { method: "POST", headers: { Authorization: "Bearer " + retrySecret } });
      assert.equal(delivered.status, 204);
    }
    const sent = messages.slice(previous);
    assert.deepEqual(sent.map(m => m.to + "/" + m.subject).sort(), [
      guest + "/Group inquiry received", restaurant + "/New group dining inquiry",
    ].sort());
    assert.ok(sent.every(m => m.key.startsWith(venue.id + "/")));
    stage = venue.slug + " / dashboard and tenant isolation";
    await inbox.setViewportSize({ width, height: 900 });
    await inbox.goto(app + "/dashboard");
    await inbox.getByRole("link", { name: venue.name }).click();
    await inbox.getByRole("heading", { name: venue.name + " inbox" }).waitFor();
    await inbox.getByRole("link", { name: /Inquiry for/ }).first().click();
    await inbox.getByRole("link", { name: /Reply to/ }).waitFor();
    assert.equal(await inbox.getByRole("link", { name: /Reply to/ }).getAttribute("href"), "mailto:" + guest);
    assert.equal((await team.request.get(app + "/dashboard/data?tenant=" + other.id)).status(), 403);
  }
  const inquiries = await db`select contact_email from public.inquiries where tenant_id=${venue.id}`;
  assert.deepEqual(inquiries.map(row => row.contact_email), [guest, guest]);
  operators.set(venue.id, staff);
  await Promise.all([visitors.close(), team.close()]);
  console.log("PASS", venue.slug, "full rehearsal", ((performance.now() - start) / 1000).toFixed(2), "seconds");
}

async function verifyLifecycle(venue, other) {
  const base = app + "/r/" + venue.slug;
  const view = app + "/onboarding/" + venue.id + "/view";
  const staff = operators.get(venue.id);
  const privateState = async () => [...await db`select t.slug,t.name,t.active,p.presentation,s.notification_email
    from public.tenants t join public.establishment_presentations p on p.tenant_id=t.id
    join public.tenant_settings s on s.tenant_id=t.id where t.id=${venue.id}`];
  const [otherPublication] = await db`select revision from inquiry_private.publications where tenant_id=${other.id}`;
  const [previous] = await db`select revision from inquiry_private.publications where tenant_id=${venue.id}`;
  assert.ok(otherPublication && previous);
  assert.equal((await staff.request.get(app + "/onboarding/" + other.id + "/view")).status(), 403);
  stage = venue.slug + " / stale active configuration and unknown ID on withdrawal";
  // Change private data and suspend after the owner's input file was prepared.
  await db`update public.tenants set active=false, name='Private updated name' where id=${venue.id}`;
  await db`update public.establishment_presentations set presentation=jsonb_set(presentation,'{monogram}','"UP"')
    where tenant_id=${venue.id}`;
  const before = await privateState();
  apply(venue, "--withdraw");
  assert.deepEqual(await privateState(), before);
  await checkHidden(base);
  const unknown = randomUUID();
  const file = join(inputDir, "unknown.json");
  await writeFile(file, JSON.stringify({ ...venue, id: unknown, slug: "unknown-room" }));
  assert.throws(() => apply(venue, "--withdraw", file), { status: 1 });
  assert.equal((await db`select id from public.tenants where id=${unknown}`).length, 0);
  // Explicitly restore the private configuration. The old file stays inert.
  apply(venue);
  await checkHidden(base);
  assert.equal((await (await staff.request.get(view)).json()).installation, null);
  stage = venue.slug + " / republish and slug round trip";
  apply(venue, "--publish");
  const [published] = await db`select revision from inquiry_private.publications where tenant_id=${venue.id}`;
  assert.notEqual(published.revision, previous.revision);
  assert.equal((await fetch(base)).status, 200);
  const renamed = venue.slug + "-renamed";
  await db`update public.tenants set slug=${renamed} where id=${venue.id}`;
  await checkHidden(base);
  await checkHidden(app + "/r/" + renamed);
  apply(venue);
  await checkHidden(base);
  apply(venue, "--publish");
  assert.equal((await (await staff.request.get(view)).json()).installation.href, canonical + "/r/" + venue.slug);
  assert.deepEqual((await db`select revision from inquiry_private.publications where tenant_id=${other.id}`)[0], otherPublication);
  console.log("PASS", venue.slug, "withdrawal, unknown ID, republication, rename round trip, unaffected neighbor");
}

try {
  // The input files exist before either clock starts.
  for (const venue of venues) await writeFile(join(inputDir, venue.slug + ".json"), JSON.stringify(venue));
  await db.begin(async tx => {
    await tx`create role gf12_intake login in role groupflow_intake password ${tx.unsafe("'" + intakePass + "'")}`;
    await tx`create role gf12_worker login in role groupflow_delivery password ${tx.unsafe("'" + workerPass + "'")}`;
  });
  rolesCreated = true;
  provider.listen(3111, "127.0.0.1");
  await once(provider, "listening");
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3000"], {
    stdio: "ignore", env: { PATH: process.env.PATH, NEXT_TELEMETRY_DISABLED: "1",
      NEXT_PUBLIC_SUPABASE_URL: status.API_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, SUPABASE_SECRET_KEY: inviteKey,
      INQUIRY_DATABASE_URL: "postgres://gf12_intake:" + intakePass + "@127.0.0.1:54322/postgres",
      INQUIRY_HOSTNAME: "fixture.invalid", INQUIRY_SITE_KEY: "fixture", INQUIRY_SECRET: "fixture",
      GF_PUBLIC_ORIGIN: canonical, GF_PUBLICATION_DIR: directory, NOTIFICATION_FROM: "from@example.invalid", RESEND_API_KEY: "fixture",
      DELIVERY_DATABASE_URL: "postgres://gf12_worker:" + workerPass + "@127.0.0.1:54322/postgres",
      NOTIFICATION_RETRY_SECRET: retrySecret,
      NODE_OPTIONS: "--require=./tests/integration/inquiry-verifier.cjs --require=./tests/integration/rehearsal-transport.cjs",
    },
  });
  for (let i = 0; i < 60; i++) {
    assert.equal(server.exitCode, null);
    if (await fetch(app + "/auth").then(r => r.ok).catch(() => false)) break;
    await delay(400);
  }
  browser = await chromium.launch({ executablePath: process.env.CHROMIUM_PATH });
  console.log("Chromium", browser.version());
  for (const venue of venues) await rehearse(venue, venues.find(v => v !== venue));
  for (const venue of venues) await verifyLifecycle(venue, venues.find(v => v !== venue));
} catch (error) {
  // Only the repository file and line, never a request, cookie or credential.
  const frame = error.stack?.split("\n").find(line => /tests\/(integration|browser)\//.test(line));
  console.error("FAIL", stage, frame?.match(/tests\/[\w/.-]+:\d+:\d+/)?.[0] ?? "");
  if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, "failed_stage=" + stage + "\n");
  process.exitCode = 1;
} finally {
  await browser?.close();
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
  provider.closeAllConnections();
  if (provider.listening) await new Promise(resolve => provider.close(resolve));
  for (const venue of venues) await db`delete from public.tenants where id=${venue.id}`;
  for (const account of accounts) await admin.auth.admin.deleteUser(account);
  if (rolesCreated) { await db`drop role gf12_intake`; await db`drop role gf12_worker`; }
  await db.end();
  await rm(directory, { recursive: true, force: true });
  await rm(inputDir, { recursive: true, force: true });
}

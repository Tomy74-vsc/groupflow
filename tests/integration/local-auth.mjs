import { provisionFixtures } from "./onboarding.mjs";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { setTimeout as delay } from "node:timers/promises";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const app = "http://localhost:3000";
const api = "http://127.0.0.1:54321";
const mail = "http://127.0.0.1:54324";
let tenant, fixtures;
const run = randomUUID();
const member = `member-${run}@example.invalid`;
const operator = `operator-${run}@example.invalid`;
const password = () => `Synthetic-${randomUUID()}`;
let stage = "local setup";
let server;
let browser;

async function check(name, fn) {
  stage = name;
  await fn();
  console.log("PASS", name);
}

async function emailLink(operation) {
  const subject = operation === "invite" ? "Accept your GroupFlow invitation" : "Reset your GroupFlow password";
  for (let attempt = 0; attempt < 25; attempt++) {
    const inbox = await (await fetch(mail + "/api/v1/messages")).json();
    const match = inbox.messages.find(m => m.Subject === subject && m.To.some(to => to.Address === member));
    if (match) {
      const message = await (await fetch(mail + "/api/v1/message/" + encodeURIComponent(match.ID))).json();
      const href = /href="([^"]+)"/i.exec(message.HTML)?.[1];
      const link = new URL(href.replaceAll("&amp;", "&"));
      assert.equal(link.origin, app);
      assert.equal(link.pathname, "/auth/confirm");
      assert.equal(link.searchParams.get("type"), operation);
      assert.ok(link.searchParams.get("token_hash"));
      return link.href;
    }
    await delay(400);
  }
  throw Error("Local mail timeout");
}

async function submit(page, button, destination) {
  const currentStage = stage;
  stage = currentStage + " / " + button;
  await Promise.all([
    page.waitForURL(app + destination),
    page.getByRole("button", { name: button, exact: true }).click(),
  ]);
  stage = currentStage;
}

async function login(page, email, pass, success = true) {
  await page.goto(app + "/auth");
  const form = page.locator("form").filter({ has: page.getByRole("button", { name: "Sign in", exact: true }) });
  await form.getByLabel("Email", { exact: true }).fill(email);
  await form.getByLabel("Password", { exact: true }).fill(pass);
  await submit(page, "Sign in", success ? "/auth/tenants" : "/auth?status=failed");
}

async function membership(context, expectedRole) {
  const response = await context.request.get(app + "/auth/tenants/" + tenant);
  if (!expectedRole) return assert.equal(response.status(), 401);
  assert.equal(response.status(), 200);
  assert.deepEqual(await response.json(), { tenantId: tenant, role: expectedRole });
}

async function signOut(page) {
  await page.goto(app + "/auth");
  await Promise.all([
    page.waitForResponse(r => r.request().method() === "POST" && r.url() === app + "/auth"),
    page.getByRole("button", { name: "Sign out", exact: true }).click(),
  ]);
  await page.waitForLoadState();
  await membership(page.context(), null);
}

async function confirm(page, link, success) {
  await page.goto(link);
  assert.ok(await page.getByRole("button", { name: "Continue to set password" }).isVisible());
  await submit(page, "Continue to set password", success ? "/auth/password" : "/auth?status=failed");
}

try {
  // Read generated local credentials in memory. Never inherit a target URL or key.
  const status = JSON.parse(execFileSync("supabase", ["status", "-o", "json"], {
    encoding: "utf8", stdio: ["ignore", "pipe", "ignore"],
  }));
  assert.equal(status.API_URL, api);
  fixtures = await provisionFixtures(status);
  const [cedar, kettle] = fixtures.venues;
  tenant = cedar.id;
  const view = id => app + "/onboarding/" + id + "/view";
  const publicKey = status.PUBLISHABLE_KEY || status.ANON_KEY;
  const secretKey = status.SECRET_KEY || status.SERVICE_ROLE_KEY;
  assert.ok(publicKey && secretKey);
  server = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "--webpack", "-H", "127.0.0.1", "-p", "3000"], {
    stdio: "ignore",
    env: { ...process.env, NEXT_TELEMETRY_DISABLED: "1", NEXT_PUBLIC_SUPABASE_URL: api,
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: publicKey, SUPABASE_SECRET_KEY: secretKey },
  });
  for (let attempt = 0; attempt < 60; attempt++) {
    assert.equal(server.exitCode, null);
    if (await fetch(app + "/auth").then(r => r.ok).catch(() => false)) break;
    await delay(500);
  }
  browser = await chromium.launch({ channel: "chrome" });
  const context = async () => {
    const ctx = await browser.newContext({ javaScriptEnabled: false });
    await ctx.route("**/*", route => new URL(route.request().url()).origin === app ? route.continue() : route.abort());
    return ctx;
  };
  const sdkOptions = { auth: { autoRefreshToken: false, persistSession: false } };
  const admin = createClient(api, secretKey, sdkOptions);
  const publicClient = createClient(api, publicKey, sdkOptions);
  const operatorPass = password();
  const firstPass = password();
  const replacement = password();
  await check("public registration disabled", async () => {
    const { error } = await publicClient.auth.signUp({ email: `signup-${run}@example.invalid`, password: password() });
    assert.equal(error?.code, "signup_disabled");
  });
  const staff = await context();
  const op = await staff.newPage();
  await check("synthetic operator login and authorized invitation", async () => {
    const { data, error } = await admin.auth.admin.createUser({ email: operator, password: operatorPass, email_confirm: true });
    assert.ok(!error && data.user);
    const enrolled = await admin.from("memberships").insert({ tenant_id: tenant, user_id: data.user.id, role: "operator" });
    assert.ok(!enrolled.error);
    await login(op, operator, operatorPass);
    await membership(staff, "operator");
    await op.goto(app + "/auth");
    await op.getByLabel("Tenant ID").fill(tenant);
    await op.getByLabel("Invitee email").fill(member);
    await submit(op, "Invite member", "/auth?status=invited");
  });
  await check("operator previews, cross-tenant denial, suspension and real cookie rotation", async () => {
    assert.equal((await staff.request.get(view(kettle.id))).status(), 403);
    assert.equal((await (await staff.request.get(view(cedar.id))).json()).name, cedar.name);
    const other = await context();
    assert.equal((await other.request.get(view(cedar.id))).status(), 401);
    const otherEmail = "blue-" + run + "@example.invalid", pass = password();
    const account = await admin.auth.admin.createUser({ email:otherEmail,password:pass,email_confirm:true });
    assert.ok(account.data.user && !account.error);
    const enrolled = await admin.from("memberships").insert({tenant_id:kettle.id,user_id:account.data.user.id,role:"operator"});
    assert.ok(!enrolled.error);
    await login(await other.newPage(), otherEmail, pass);
    assert.equal((await (await other.request.get(view(kettle.id))).json()).name, kettle.name);
    assert.equal((await other.request.get(view(cedar.id))).status(), 403);
    await other.close();
    await fixtures.apply({...cedar, active:false});
    const suspended = await fixtures.snapshot();
    assert.equal((await staff.request.get(view(tenant))).status(), 403);
    assert.deepEqual(await fixtures.snapshot(), suspended);
    await fixtures.apply(cedar);
    const session = async () => {
      const chunks = (await staff.cookies(app)).filter(c => /^sb-.+-auth-token(?:\.\d+)?$/.test(c.name))
        .sort((a,b) => a.name.localeCompare(b.name,"en",{numeric:true}));
      return JSON.parse(Buffer.from(chunks.map(c => c.value).join("").slice(7),"base64url"));
    };
    const before = await session();
    const wait = before.expires_at * 1000 - Date.now() - 59000;
    assert.ok(wait < 150000);
    await delay(Math.max(0,wait));
    const renewed = await staff.request.get(view(tenant));
    assert.equal(renewed.status(), 200);
    assert.ok((await renewed.headersArray()).some(h => h.name.toLowerCase() === "set-cookie"));
    const after = await session();
    assert.ok(after.expires_at > before.expires_at && after.refresh_token !== before.refresh_token);
    assert.deepEqual(await fixtures.snapshot(), fixtures.initial);
  });
  await staff.close();
  const recipient = await context();
  const page = await recipient.newPage();
  let invite;
  let recovery;
  await check("Mailpit invitation accepted and first password set", async () => {
    invite = await emailLink("invite");
    await confirm(page, invite, true);
    await page.getByLabel("New password").fill(firstPass);
    await submit(page, "Save password", "/auth/tenants");
    await membership(recipient, "member");
    assert.equal((await recipient.request.get(view(tenant))).status(), 403);
    assert.deepEqual(await fixtures.snapshot(), fixtures.initial);
    await signOut(page);
  });
  await check("consumed invitation denied without a session", async () => {
    await confirm(page, invite, false);
    await membership(recipient, null);
  });
  await check("password login persists on a new page and logout clears access", async () => {
    await login(page, member, firstPass);
    const nextPage = await recipient.newPage();
    const response = await nextPage.goto(app + "/auth/tenants/" + tenant);
    assert.equal(response.status(), 200);
    assert.equal((await response.json()).role, "member");
    await signOut(nextPage);
  });
  await check("Mailpit recovery and replacement password", async () => {
    await page.goto(app + "/auth");
    await page.getByLabel("Account email").fill(member);
    await submit(page, "Send recovery link", "/auth?status=requested");
    recovery = await emailLink("recovery");
    await confirm(page, recovery, true);
    await page.getByLabel("New password").fill(replacement);
    await submit(page, "Save password", "/auth/tenants");
    await signOut(page);
  });
  await check("consumed and invalid recovery links denied", async () => {
    await confirm(page, recovery, false);
    await membership(recipient, null);
    const invalid = new URL(recovery);
    invalid.searchParams.set("token_hash", randomUUID());
    await confirm(page, invalid.href, false);
    await membership(recipient, null);
  });
  await check("old password denied and replacement password accepted", async () => {
    await login(page, member, firstPass, false);
    await membership(recipient, null);
    await login(page, member, replacement);
    await membership(recipient, "member");
    await signOut(page);
  });
} catch {
  // Playwright and SDK errors may include credentials or the full email URL.
  console.error("FAIL", stage);
  process.exitCode = 1;
} finally {
  await fixtures?.close();
  await browser?.close();
  server?.kill();
}

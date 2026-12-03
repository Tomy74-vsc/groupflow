// Run against the local Supabase stack and a local Next server configured with its publishable key.
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { execFileSync } from "node:child_process";
import postgres from "postgres";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3107";
const config = JSON.parse(execFileSync("supabase", ["status","-o","json"], {encoding:"utf8",stdio:["ignore","pipe","ignore"]}));
const db = new URL(config.DB_URL);
assert.equal(db.hostname,"127.0.0.1");
assert.equal(db.port,"54322");
assert.equal(config.API_URL,"http://127.0.0.1:54321");
const sql = postgres(db.href,{max:1});
const north = randomUUID(), south = randomUUID(), user = randomUUID(), other = randomUUID();
const email = user + "@example.invalid", password = randomUUID();
const browser = await chromium.launch({executablePath:process.env.CHROMIUM_PATH || "/usr/bin/chromium"});
try {
  await sql.begin(async tx => {
    await tx`insert into public.tenants(id,name,slug) values (${north},'Juniper Hall',${north}),(${south},'Plum Hall',${south})`;
    await tx`insert into auth.users(instance_id,id,aud,role,email,encrypted_password,email_confirmed_at,created_at,updated_at,
      confirmation_token,recovery_token,email_change,email_change_token_new,raw_app_meta_data,raw_user_meta_data)
      values ('00000000-0000-0000-0000-000000000000',${user},'authenticated','authenticated',${email},
      extensions.crypt(${password},extensions.gen_salt('bf')),now(),now(),now(),'','','','','{"provider":"email","providers":["email"]}','{}')`;
    await tx`insert into public.memberships(tenant_id,user_id) values (${north},${user})`;
    await tx`insert into public.inquiries(tenant_id,contact_email,party_size,requested_date)
      select ${north},'guest@example.invalid',10+i,'2027-01-15'::date+i from generate_series(1,11) i`;
    await tx`insert into public.inquiries(tenant_id,id,contact_email,party_size,requested_date)
      values (${south},${other},'other@example.invalid',9,'2027-02-01')`;
  });
  const page = await browser.newPage();
  const api = origin + "/dashboard/data";
  const read = query => page.request.get(api+"?"+new URLSearchParams(query));
  const write = data => page.request.post(api,{headers:{Origin:origin},data});
  assert.equal((await read({tenant:north})).status(),401);
  await page.goto(origin + "/dashboard/login");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button",{name:"Sign in"}).click();
  await page.getByRole("link",{name:"Juniper Hall"}).click();
  await page.getByRole("link",{name:"Next"}).click();
  await page.getByRole("link",{name:"Previous"}).waitFor();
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
  assert.equal((await read({tenant:south})).status(),403);
  assert.equal((await read({tenant:north,inquiry:other})).status(),404);
  for (const tenant of [north,south]) {
    for (const action of [{kind:"note",value:"Denied"},{kind:"status",previous:"new",value:"closed"}]) {
      const result = await write({tenant,inquiry:other,...action});
      assert.ok([403,404,409].includes(result.status()));
    }
  }
  assert.equal((await sql`select status from public.inquiries where id=${other}`)[0].status,"new");
  assert.equal((await sql`select id from public.inquiry_notes where inquiry_id=${other}`).length,0);
  await sql`update public.tenants set active=false where id=${north}`;
  assert.equal((await read({tenant:north})).status(),403);
  assert.equal((await write({tenant:north,inquiry,kind:"note",value:"Denied"})).status(),403);
  assert.equal((await sql`select body from public.inquiry_notes where inquiry_id=${inquiry}`).length,1);
  console.log("PASS local dashboard navigation, membership, mutations, filtering, pagination and denied writes");
} finally {
  await browser.close();
  await sql`delete from public.tenants where id in (${north},${south})`;
  await sql`delete from auth.users where id=${user}`;
  await sql.end();
}

import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createServer } from "node:http";
import { setTimeout as delay } from "node:timers/promises";
import postgres from "postgres";

const endpoint = "http://127.0.0.1:3110/api/notifications/retry";
const db = postgres({ host: "127.0.0.1", port: 54322, database: "postgres", user: "postgres", password: "postgres" });
const [a,b] = [randomUUID(),randomUUID()];
const seen = [];
const entered = Promise.withResolvers();
const release = Promise.withResolvers();
const provider = createServer(async (req,res) => {
  const chunks = [];
  for await (const part of req) chunks.push(part);
  seen.push({key:req.headers["idempotency-key"], bytes:Buffer.concat(chunks).toString()});
  if (seen.length === 1) {
    entered.resolve();
    await release.promise;
    // Acceptance was recorded but the worker receives no confirmation.
    res.writeHead(503).end();
  } else {
    res.writeHead(200, {"Content-Type":"application/json"}).end('{"id":"fixture"}');
  }
});
const secret = randomUUID();
const password = randomUUID();
const invoke = () => fetch(endpoint, {method:"POST", headers:{Authorization:"Bearer " + secret},
  signal:AbortSignal.timeout(25000)});
let app;
let createdRole = false;
let stage = "disposable database";
async function admit(slug,key) {
  const [row] = await db`select inquiry_private.submit(${slug},${key},'guest@example.invalid',8,
    '2030-02-02',${key},true) as outcome`;
  assert.equal(row.outcome,"accepted");
}
try {
  assert.equal((await db`select count(*)::int as n from public.email_outbox`)[0].n,0);
  await db`create role gf10_worker login in role groupflow_delivery password ${db.unsafe("'" + password + "'")}`;
  createdRole = true;
  await db`insert into public.tenants (id,slug,name) values
    (${a},'lifecycle-a','Fixture A'),(${b},'lifecycle-b','Fixture B')`;
  provider.listen(3111,"127.0.0.1");
  await once(provider,"listening");
  app = spawn(process.execPath, ["node_modules/next/dist/bin/next","dev","--webpack","-H","127.0.0.1","-p","3110"], {
    stdio:"ignore", env:{ PATH:process.env.PATH, NEXT_TELEMETRY_DISABLED:"1",
      NODE_OPTIONS:"--require=./tests/integration/notification-transport.cjs",
      DELIVERY_DATABASE_URL:`postgres://gf10_worker:${password}@127.0.0.1:54322/postgres`,
      NOTIFICATION_RETRY_SECRET:secret, NOTIFICATION_FROM:"from@example.invalid",RESEND_API_KEY:"fixture",
      GF10_LOOPBACK_TRANSPORT:"1" },
  });
  stage = "retry endpoint authorization";
  for (let i=0;i<60;i++) {
    if (await fetch(endpoint,{method:"POST"}).then(r=>r.status===401).catch(()=>false)) break;
    assert.equal(app.exitCode,null);
    await delay(250);
  }
  assert.equal((await fetch(endpoint,{method:"POST"})).status,401);
  const ambiguous = randomUUID();
  await admit("lifecycle-a",ambiguous);
  const pending = invoke();
  stage = "provider handoff";
  await Promise.race([entered.promise, pending.then(() => { throw Error("Missing fixture handoff"); })]);
  const suspend = db`update public.tenants set active=false where id=${a}`.execute();
  stage = "suspension waits for an existing handoff";
  try {
    let blocked = false;
    for (let i=0;i<80 && !blocked;i++) {
      [{blocked}] = await db`select exists(select from pg_stat_activity
        where datname=current_database() and query like 'update public.tenants set active=false%'
        and cardinality(pg_blocking_pids(pid))>0) as blocked`;
      if (!blocked) await delay(20);
    }
    assert.ok(blocked);
  } finally { release.resolve(); }
  await suspend;
  assert.equal((await pending).status,204);
  stage = "suspended and active establishments";
  await admit("lifecycle-b",randomUUID());
  assert.equal((await invoke()).status,204);
  assert.equal((await invoke()).status,204);
  assert.deepEqual(seen.map(x=>x.key.split("/")[0]),[a,b]);
  await db`update public.tenants set active=true where id=${a}`;
  await admit("lifecycle-a",ambiguous);
  const fresh = randomUUID();
  await admit("lifecycle-a",fresh);
  await db`update public.tenants set active=false where id=${a}`;
  assert.equal((await invoke()).status,204);
  assert.equal(seen.length,2);
  await db`update public.tenants set active=true where id=${a}`;
  assert.equal((await invoke()).status,204);
  assert.equal((await invoke()).status,204);
  assert.deepEqual(seen.map(x=>x.key.split("/")[0]),[a,b,a]);
  assert.equal(new Set(seen.map(x=>x.key)).size,3);
  stage = "terminal rows, fencing and redaction";
  const rows = await db`select i.request_key,o.status,o.attempts,o.recipient,d.payload,d.token
    from public.email_outbox o join public.inquiries i on (i.tenant_id,i.id)=(o.tenant_id,o.inquiry_id)
    join inquiry_private.delivery d on (d.tenant_id,d.outbox_id)=(o.tenant_id,o.id)
    where o.tenant_id in (${a},${b})`;
  assert.equal(rows.length,3);
  for (const row of rows) {
    assert.equal(row.status,row.request_key===ambiguous ? "failed" : "sent");
    assert.deepEqual([row.attempts,row.recipient,row.payload,row.token],[1,null,null,null]);
  }
  console.log("PASS retry POST, in-flight suspension, two tenants, held intent, ambiguous replay denial and redaction");
} catch {
  console.error("FAIL",stage);
  process.exitCode=1;
} finally {
  release.resolve();
  if (app && app.exitCode===null && app.signalCode===null) {
    const exited = once(app,"exit");
    app.kill();
    await exited;
  }
  provider.closeAllConnections();
  if (provider.listening) await new Promise(resolve=>provider.close(resolve));
  await db`delete from public.tenants where id in (${a},${b})`;
  if (createdRole) await db`drop role gf10_worker`;
  await db.end();
}

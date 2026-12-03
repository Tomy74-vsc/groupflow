import { createClient } from "@/lib/supabase/server";
import { tenantAccessWithClient } from "@/lib/supabase/tenant-auth";
import { change, pageSize, parseQuery } from "@/lib/dashboard/query";

const json = (data: unknown, status = 200) => Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });
const fields = "id, party_size, requested_date, status";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const client = await createClient();
  if (!params.size) {
    const { data: { user } } = await client.auth.getUser();
    if (!user) return json(null, 401);
    const tenants = await client.from("tenants").select("id,name").order("name").order("id");
    return tenants.error ? json(null, 503) : json({ tenants: tenants.data });
  }
  const query = parseQuery(params);
  if (!query) return json(null, 400);
  const access = await tenantAccessWithClient(client, query.tenant);
  if (!access.ok) return json(null, access.status);
  const venue = await client.from("tenants").select("name").eq("id", query.tenant).maybeSingle();
  if (venue.error || !venue.data) return json(null, venue.error ? 503 : 403);
  const name = venue.data.name;
  if (query.inquiry) {
    const detail = await client.from("inquiries").select(`${fields}, contact_email`).eq("tenant_id", query.tenant).eq("id", query.inquiry).maybeSingle();
    if (detail.error || !detail.data) return json(null, detail.error ? 503 : 404);
    const notes = await client.from("inquiry_notes").select("id, body").eq("tenant_id", query.tenant)
      .eq("inquiry_id", query.inquiry).order("created_at", { ascending: false }).order("id").limit(20);
    return notes.error ? json(null, 503) : json({ name, detail: detail.data, notes: notes.data });
  }
  let rows = client.from("inquiries").select(fields).eq("tenant_id", query.tenant);
  if (query.status) rows = rows.eq("status", query.status);
  const start = (query.page - 1) * pageSize;
  const result = await rows.order("created_at", { ascending: false }).order("id").range(start, start + pageSize);
  return result.error ? json(null, 503) : json({ name, rows: result.data.slice(0, pageSize), more: query.page < 999 && result.data.length > pageSize });
}

export async function POST(request: Request) {
  // Next normalizes loopback aliases in request.url. Host retains the browser-facing authority.
  const expectedOrigin = new URL(request.url).protocol + "//" + request.headers.get("host");
  if (request.headers.get("origin") !== expectedOrigin) return json(null, 403);
  if (request.headers.get("content-type") !== "application/json") return json(null, 415);
  const reader = request.body?.getReader();
  if (!reader) return json(null, 400);
  const chunks: Uint8Array[] = [];
  let bytes = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    bytes += value.byteLength;
    if (bytes > 8192) {
      await reader.cancel();
      return json(null, 413);
    }
    chunks.push(value);
  }
  let body: unknown;
  try { body = JSON.parse(Buffer.concat(chunks).toString("utf8")); }
  catch { return json(null, 400); }
  const parsed = change.safeParse(body);
  if (!parsed.success) return json(null, 400);
  const input = parsed.data;
  const client = await createClient();
  const access = await tenantAccessWithClient(client, input.tenant);
  if (!access.ok) return json(null, access.status);
  const row = client.from("inquiries");
  if (input.kind === "status") {
    const result = await row.update({ status: input.value }).eq("tenant_id", input.tenant)
      .eq("id", input.inquiry).eq("status", input.previous).select("id").maybeSingle();
    return json(null, result.error ? 503 : result.data ? 200 : 409);
  }
  const target = await row.select("id").eq("tenant_id", input.tenant).eq("id", input.inquiry).maybeSingle();
  if (target.error || !target.data) return json(null, target.error ? 503 : 404);
  const note = await client.from("inquiry_notes").insert({ tenant_id: input.tenant, inquiry_id: input.inquiry, body: input.value });
  return json(null, note.error ? 503 : 201);
}

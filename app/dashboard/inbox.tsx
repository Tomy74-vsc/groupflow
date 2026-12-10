"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { labels, statuses, type Result, type Status } from "@/lib/dashboard/query";

function Badge({ status }: { status: Status }) {
  return <span data-slot="badge" data-status={status}>{labels[status]}</span>;
}
function Table({ children }: { children: ReactNode }) {
  return <div data-slot="table-container"><table data-slot="table">{children}</table></div>;
}
const errors: Record<number, string> = { 400: "Invalid filters or form values.", 401: "Sign in to see your inquiries.",
  403: "Access to this establishment is unavailable.", 404: "Inquiry unavailable.", 409: "The inquiry changed. Reload before trying again." };
const errorText = (code: number) => errors[code] || "Unable to load or save inquiries. Please try again.";

export function Inbox() {
  const params = useSearchParams();
  return <View key={params.toString()} query={params.toString()} />;
}

function View({ query }: { query: string }) {
  const [data, setData] = useState<Result>();
  const [error, setError] = useState(0);
  const [revision, refresh] = useState(0);
  const [failure, setFailure] = useState<{kind: "status" | "note"; code: number}>();
  const alert = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (failure) alert.current?.focus(); }, [failure]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const params = new URLSearchParams(query);
  const tenant = params.get("tenant");
  const page = Number(params.get("page") ?? 1);
  function href(updates: Record<string, string | null>) {
    const next = new URLSearchParams(query);
    for (const [key, value] of Object.entries(updates)) {
      if (value === null) next.delete(key); else next.set(key, value);
    }
    return "/dashboard?" + next.toString();
  }
  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      const response = await fetch("/dashboard/data?" + query, { signal: controller.signal, cache: "no-store" });
      if (response.ok) setData(await response.json()); else setError(response.status);
    }
    load().catch(() => { if (!controller.signal.aborted) setError(503); });
    return () => controller.abort();
  }, [query, revision]);

  async function save(event: FormEvent<HTMLFormElement>, kind: "note" | "status") {
    event.preventDefault();
    if (!data || !("detail" in data) || busy) return;
    const form = event.currentTarget;
    const value = new FormData(form).get("value");
    setBusy(true);
    setMessage("");
    setFailure(undefined);
    try {
      const response = await fetch("/dashboard/data", { method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ tenant, inquiry: data.detail.id, kind, value, ...(kind === "status" && { previous: data.detail.status }) }) });
      if (!response.ok) { setFailure({kind, code:response.status}); return; }
      if (kind === "note") form.reset();
      setMessage(kind === "note" ? "Note added." : "Status updated.");
      refresh(current => current + 1);
    } catch { setFailure({kind, code:503}); } finally { setBusy(false); }
  }
  function feedback(kind: "note" | "status") {
    if (failure?.kind !== kind) return null;
    return <div><p ref={alert} role="alert" tabIndex={-1}>{errorText(failure.code)}</p>
      {failure.code === 409 && <button type="button" onClick={async () => {
        try {
          const response = await fetch("/dashboard/data?" + query, {cache:"no-store"});
          if (!response.ok) { setFailure({kind, code:response.status}); return; }
          setData(await response.json());
          setFailure(undefined);
          setMessage("Current status loaded.");
        } catch { setFailure({kind, code:503}); }
      }}>Refresh status</button>}</div>;
  }
  if (error) return <section><p role="alert">{errorText(error)}</p>
    {error === 401 ? <Link href="/dashboard/login">Sign in</Link> : <Link href="/dashboard">Choose an establishment</Link>}</section>;
  if (!data) return <p role="status">Loading inquiries…</p>;
  if ("tenants" in data) return <section><h2>Your establishments</h2>
    {data.tenants.length ? <ul>{data.tenants.map(t => <li key={t.id}><Link href={href({tenant:t.id})}>{t.name}</Link></li>)}</ul> : <p>No active establishments.</p>}</section>;
  return <section>
    <nav aria-label="Establishment"><Link href="/dashboard">Establishments</Link> / {data.name}</nav>
    {"rows" in data ? <>
      <h2>{data.name} inbox</h2>
      <nav aria-label="Filter by status">{(["all", ...statuses] as const).map(s =>
        <Link key={s} aria-current={(params.get("status") ?? "all") === s ? "page" : undefined}
          href={href({status:s === "all" ? null : s, page:null})}>{s === "all" ? "All" : labels[s]}</Link>)}</nav>
      {data.rows.length ? <Table><caption>Group dining requests</caption><thead><tr><th scope="col">Requested date</th><th scope="col">Guests</th><th scope="col">Status</th></tr></thead>
        <tbody>{data.rows.map(row => <tr key={row.id}><td><Link aria-label={`Inquiry for ${row.requested_date ?? "Flexible date"}, ${row.party_size} guests, reference ${row.id}`} href={href({inquiry:row.id})}>{row.requested_date ?? "Flexible date"}</Link></td><td>{row.party_size}</td><td><Badge status={row.status}/></td></tr>)}</tbody></Table> : <p>No matching inquiries.</p>}
      <nav aria-label="Pagination">{page > 1 && <Link href={href({page:String(page-1)})}>Previous</Link>} Page {page} {data.more && <Link href={href({page:String(page+1)})}>Next</Link>}</nav>
    </> : <>
      <Link href={href({inquiry:null})}>Back to inquiries</Link>
      <h2>Inquiry for {data.detail.requested_date ?? "Flexible date"}</h2>
      <p>{data.detail.party_size} guests · <Badge status={data.detail.status}/></p>
      <a href={"mailto:" + encodeURIComponent(data.detail.contact_email).replace("%40", "@")}>Reply to {data.detail.contact_email}</a>
      <form onSubmit={e => save(e, "status")}><label>Inquiry status<select key={data.detail.status} name="value" defaultValue={data.detail.status}>{statuses.map(s => <option key={s} value={s}>{labels[s]}</option>)}</select></label><button disabled={busy}>Save status</button>{feedback("status")}</form>
      <h3>Internal notes</h3>
      <form onSubmit={e => save(e, "note")}><label>New note (500 characters maximum)<textarea required maxLength={500} name="value"/></label><button disabled={busy}>Add note</button>{feedback("note")}</form>
      <p role="status">{message}</p>
      {data.notes.length ? <><p>Latest notes (up to 20)</p><ul>{data.notes.map(n => <li key={n.id}>{n.body}</li>)}</ul></> : <p>No notes yet.</p>}
    </>}
  </section>;
}

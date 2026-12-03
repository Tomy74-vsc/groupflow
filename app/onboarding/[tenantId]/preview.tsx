"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { Branding, PublicGroupPage } from "@/app/r/[slug]/public-settings";
import { GroupDiningShell } from "@/app/r/[slug]/group-dining-shell";

type View = {
  name: string; initials: string; description: string; palette: Branding["palette"];
  sans: boolean; tableImage: boolean; groups: Extract<PublicGroupPage, {status: "active"}>["groupSettings"];
};

export function Preview({ tenantId }: { tenantId: string }) {
  const [view, setView] = useState<View | null | undefined>(undefined);
  useEffect(() => {
    const abort = new AbortController();
    fetch(`/onboarding/${encodeURIComponent(tenantId)}/view`, { cache: "no-store", signal: abort.signal })
      .then(async response => response.ok ? await response.json() : null)
      .then(result => { if (!abort.signal.aborted) setView(result); })
      .catch(() => { if (!abort.signal.aborted) setView(null); });
    return () => abort.abort();
  }, [tenantId]);
  if (!view) return <main><h1>Operator preview</h1><p role="status">
    {view === undefined ? "Loading preview…" : "Preview unavailable."}
  </p></main>;
  return <GroupDiningShell banner="Operator preview" page={{
    status: "active", branding: { name: view.name, palette: view.palette },
    description: view.description, groupSettings: view.groups,
  }} presentation={{
    surface: "", typography: view.sans ? "font-sans" : "font-serif",
    navigation: <span aria-hidden="true" className="rounded-full border px-3 py-2 font-semibold">{view.initials}</span>,
    action: null,
    artwork: view.tableImage && <Image src="/onboarding/table.jpg" alt="Two plates set for a shared meal" width={780} height={420} className="h-auto w-full rounded" />,
  }} />;
}

"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import type { Branding, PublicGroupPage } from "@/app/r/[slug]/public-settings";
import { GroupDiningShell } from "@/app/r/[slug]/group-dining-shell";

type Installation = { href: string; html: string };
type View = {
  installation: Installation | null;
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
  }}><Integration installation={view.installation} /></GroupDiningShell>;
}

function Integration({ installation }: { installation: Installation | null }) {
  const [message, setMessage] = useState("");
  async function copy(value: string, success: string) {
    try {
      await navigator.clipboard.writeText(value);
      setMessage(success);
    } catch { setMessage("Copie indisponible. Sélectionnez le texte et copiez-le manuellement."); }
  }
  return <section lang="fr" aria-labelledby="integration-title" className="mb-8 rounded-lg bg-white p-6 sm:p-8">
    <h2 id="integration-title" className="font-serif text-3xl">Intégration</h2>
    {installation ? <>
      <p className="mt-3">La page groupe est publiée. Ajoutez un bouton distinct à côté de votre réservation habituelle.</p>
      <div className="mt-5 grid gap-5 sm:grid-cols-2">
        {([
          ["Lien public", installation.href, "Copier le lien", "Lien copié."],
          ["Code HTML", installation.html, "Copier le HTML", "HTML copié."],
        ] as const).map(([label, value, button, success]) => <div key={label}>
          <label className="block font-semibold">{label}
            <textarea readOnly value={value} rows={3} className="mt-1 block w-full rounded border bg-white p-2 text-sm font-normal" />
          </label>
          <button type="button" className="mt-2 rounded border border-current px-4 py-2 font-semibold focus-visible:outline-2"
            onClick={() => copy(value, success)}>{button}</button>
        </div>)}
      </div>
      <p role="status" className="mt-2">{message}</p>
    </> : <p className="mt-3">Le lien public est indisponible pour cet établissement.</p>}
  </section>;
}

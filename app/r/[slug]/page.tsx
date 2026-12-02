import { notFound } from "next/navigation";
import { getPublicGroupPage } from "./public-settings";

import { GroupDiningShell } from "./group-dining-shell";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const page = getPublicGroupPage((await params).slug);
  return { title: page?.status === "active" ? `${page.branding.name} | Group dining` : "Group dining unavailable" };
}

export default async function GroupPage({ params }: Props) {
  const page = getPublicGroupPage((await params).slug);
  if (!page) notFound();
  if (page.status === "inactive") {
    return (
      <main className="mx-auto max-w-2xl px-6 py-24">
        <h1 className="font-serif text-4xl">Group dining is paused</h1>
        <p className="mt-4">This establishment’s group dining page is currently inactive.</p>
      </main>
    );
  }

  return <GroupDiningShell page={page} />;
}

import { configuration, action, activeIntake } from "@/lib/inquiry/server";
import { InquiryForm } from "./inquiry/form";
import { notFound } from "next/navigation";
import { getPublicGroupPage } from "./public-settings";

import { GroupDiningShell } from "./group-dining-shell";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const page = getPublicGroupPage((await params).slug);
  return { title: page?.status === "active" ? `${page.branding.name} | Group dining` : "Group dining unavailable" };
}

export default async function GroupPage({ params }: Props) {
  const { slug } = await params;
  const page = getPublicGroupPage(slug);
  if (!page) notFound();
  if (page.status === "inactive") {
    return (
      <main className="mx-auto max-w-2xl px-6 py-24">
        <h1 className="font-serif text-4xl">Group dining is paused</h1>
        <p className="mt-4">This establishment’s group dining page is currently inactive.</p>
      </main>
    );
  }

  const config = configuration(slug);
  const enabled = config && await activeIntake(slug, config.url);
  return <GroupDiningShell page={page} inquiryEnabled={enabled}>
    {config && !enabled && <p role="status">Group inquiries are currently unavailable.</p>}
    {config && enabled && <InquiryForm slug={slug} siteKey={config.siteKey} action={action} />}
  </GroupDiningShell>;
}

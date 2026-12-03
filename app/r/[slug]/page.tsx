import { action, resolveGroupPage } from "@/lib/inquiry/server";
import { InquiryForm } from "./inquiry/form";
import { notFound } from "next/navigation";
import { cache } from "react";

export const dynamic = "force-dynamic";
const resolve = cache(resolveGroupPage);

import { GroupDiningShell } from "./group-dining-shell";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props) {
  const { page } = await resolve((await params).slug);
  return { title: page?.status === "active" ? `${page.branding.name} | Group dining` : "Group dining unavailable" };
}

export default async function GroupPage({ params }: Props) {
  const { slug } = await params;
  const { page, admission } = await resolve(slug);
  if (!page) notFound();
  if (page.status === "inactive") {
    return (
      <main className="mx-auto max-w-2xl px-6 py-24">
        <h1 className="font-serif text-4xl">Group dining is paused</h1>
        <p className="mt-4">This establishment’s group dining page is currently inactive.</p>
      </main>
    );
  }

  return <GroupDiningShell page={page} inquiryEnabled={Boolean(admission)}>
    {slug === process.env.INQUIRY_SLUG && !admission && <p role="status">Group inquiries are currently unavailable.</p>}
    {admission && <InquiryForm slug={slug} siteKey={admission.siteKey} action={action} />}
  </GroupDiningShell>;
}

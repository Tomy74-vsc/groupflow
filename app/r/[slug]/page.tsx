import { notFound } from "next/navigation";
import { getPublicGroupPage, type Branding } from "./public-settings";

const palettes = {
  juniper: "bg-[#e7eddd] text-[#213e30]",
  mulberry: "bg-[#f3e4ec] text-[#54233f]",
  marine: "bg-[#dcecf0] text-[#153f50]",
} satisfies Record<Branding["palette"], string>;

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

  const { branding, description, groupSettings } = page;
  return (
    <div className={`min-h-screen ${palettes[branding.palette]}`}>
      <a href="#group-details" className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:bg-white focus:p-3 focus:outline-2">
        Skip to group details
      </a>
      <main className="mx-auto max-w-6xl px-6 py-12 sm:px-12 lg:py-24">
        <p className="border-b border-current pb-4 text-sm font-semibold uppercase tracking-widest">Group dining</p>
        <div className="grid gap-12 py-14 md:grid-cols-[3fr_2fr] md:gap-16 lg:py-24">
          <header>
            <h1 className="text-balance font-serif text-6xl leading-tight lg:text-8xl">{branding.name}</h1>
            <p className="mt-6 max-w-prose text-lg leading-relaxed">{description}</p>
          </header>
          <section id="group-details" tabIndex={-1} aria-labelledby="details-title" className="scroll-m-4 rounded-lg bg-white p-6 focus-visible:outline-2 sm:p-8">
            <h2 id="details-title" className="font-serif text-3xl">Plan your gathering</h2>
            <dl className="mt-6 space-y-4">
              <div><dt className="text-sm">Party size</dt><dd className="font-semibold">{groupSettings.minGuests}–{groupSettings.maxGuests} guests</dd></div>
              <div><dt className="text-sm">Minimum notice</dt><dd className="font-semibold">{groupSettings.minimumNoticeDays} days</dd></div>
              <div><dt className="text-sm">Dining style</dt><dd className="font-semibold">{groupSettings.diningStyle}</dd></div>
            </dl>
          </section>
        </div>
        <p className="border-t border-current pt-4 text-sm">Fictional establishment · Preview only</p>
      </main>
    </div>
  );
}

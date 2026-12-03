import type { ReactNode } from "react";
import type { Branding, PublicGroupPage } from "./public-settings";

const palettes = {
  juniper: "bg-[#e7eddd] text-[#213e30]",
  mulberry: "bg-[#f3e4ec] text-[#54233f]",
  marine: "bg-[#dcecf0] text-[#153f50]",
} satisfies Record<Branding["palette"], string>;

export function GroupDiningShell({ page, banner = "Group dining", children, presentation, inquiryEnabled }: {
  page: Extract<PublicGroupPage, { status: "active" }>;
  banner?: string;
  inquiryEnabled?: boolean;
  children?: ReactNode;
  presentation?: {
    surface: string;
    typography: string;
    navigation: ReactNode;
    action: ReactNode;
    artwork: ReactNode;
  };
}) {
  const { branding, description, groupSettings } = page;
  return (
    <div className={`min-h-screen ${presentation?.surface || palettes[branding.palette]}`}>
      <a href="#group-details" className="sr-only focus:not-sr-only focus:absolute focus:m-2 focus:bg-white focus:p-3 focus:outline-2">
        Skip to group details
      </a>
      <main className={presentation ? "mx-auto max-w-6xl px-5 py-5 sm:px-12" : "mx-auto max-w-6xl px-6 py-12 sm:px-12 lg:py-24"}>
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-current pb-4">
          <p className="text-sm font-semibold uppercase tracking-widest">{banner}</p>
          {presentation?.navigation}
        </div>
        <div className={presentation ? "grid items-start gap-6 py-8 md:grid-cols-[3fr_2fr] md:gap-16 md:py-12" : "grid gap-12 py-14 md:grid-cols-[3fr_2fr] md:gap-16 lg:py-24"}>
          <header>
            <h1 className={`text-balance break-words text-6xl leading-tight lg:text-8xl ${presentation?.typography ?? "font-serif"}`}>{branding.name}</h1>
            <p className="mt-6 max-w-prose text-lg leading-relaxed">{description}</p>
            {presentation?.action}
          </header>
          <section id="group-details" tabIndex={-1} aria-labelledby="details-title" className="scroll-m-4 rounded-lg bg-white p-6 focus-visible:outline-2 sm:p-8">
            {presentation?.artwork}
            <h2 id="details-title" className={`font-serif text-3xl ${presentation ? "mt-4" : ""}`}>Plan your gathering</h2>
            <dl className="mt-6 space-y-4">
              <div><dt className="text-sm">Party size</dt><dd className="font-semibold">{groupSettings.minGuests}–{groupSettings.maxGuests} guests</dd></div>
              <div><dt className="text-sm">Minimum notice</dt><dd className="font-semibold">{groupSettings.minimumNoticeDays} {groupSettings.minimumNoticeDays === 1 ? "day" : "days"}</dd></div>
              <div><dt className="text-sm">Dining style</dt><dd className="font-semibold">{groupSettings.diningStyle}</dd></div>
            </dl>
          </section>
        </div>
        {children}
        <p className="border-t border-current pt-4 text-sm">{inquiryEnabled ? branding.name : "Fictional establishment · Preview only"}</p>
      </main>
    </div>
  );
}

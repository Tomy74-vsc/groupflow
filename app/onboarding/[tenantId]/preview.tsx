import Image from "next/image";
import type { z } from "zod";
import type { establishmentSchema } from "@/lib/onboarding/config";
import { GroupDiningShell } from "@/app/r/[slug]/group-dining-shell";

export function EstablishmentPreview({ venue }: { venue: z.infer<typeof establishmentSchema> }) {
  const { profile, name } = venue;
  return <GroupDiningShell banner="Operator preview" page={{
    status: "active", branding: { name, palette: profile.palette },
    description: profile.description, groupSettings: profile.groupSettings,
  }} presentation={{
    surface: "", typography: profile.typography === "sans" ? "font-sans" : "font-serif",
    navigation: <span aria-hidden="true" className="rounded-full border px-3 py-2 font-semibold">{profile.monogram}</span>,
    action: null,
    artwork: profile.image === "table" && <Image src="/onboarding/table.jpg" alt="Two plates set for a shared meal" width={780} height={420} className="h-auto w-full rounded" />,
  }} />;
}

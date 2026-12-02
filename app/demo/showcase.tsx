"use client";

import { useState } from "react";
import Image from "next/image";
import { GroupDiningShell } from "../r/[slug]/group-dining-shell";
import type { PublicGroupPage } from "../r/[slug]/public-settings";
import { approvedImage, demoBrand } from "./brand";
import { DemoInquiry } from "./demo-inquiry";
import styles from "./showcase.module.css";

type Venue = Extract<PublicGroupPage, { status: "active" }>;

export function Showcase({ venues }: { venues: Venue[] }) {
  const [index, setIndex] = useState(0);
  const venue = venues[index];
  const brand = demoBrand(venue.branding.palette);
  const image = approvedImage(brand.image);
  return (
    <GroupDiningShell page={venue} banner="GroupFlow · Fictional product demo" presentation={{
      surface: brand.surface + " " + brand.content,
      typography: brand.typography,
      navigation: <label className="flex items-center gap-2 text-sm font-semibold">Venue
        <select className="min-h-11 rounded border border-current px-2" value={index} onChange={event => setIndex(Number(event.target.value))}>
          {venues.map((option, i) => <option key={option.branding.name} value={i}>{option.branding.name}</option>)}
        </select>
      </label>,
      action: <a href="#flow-title" className={brand.accent + " mt-6 inline-flex min-h-11 items-center rounded px-5 font-semibold"}>Try a group inquiry ↓</a>,
      artwork: <div className={styles.art + " " + styles[brand.art]}>
        {image ? <Image fill src={image.src} alt={image.alt} style={{ objectFit: "cover", objectPosition: image.crop }} /> :
          <div className={styles.setting} aria-hidden="true"><i /><b /><span /></div>}
      </div>,
    }}>
      <section aria-labelledby="demo-title" className="mb-12 grid gap-6 border-t border-current pt-8 md:grid-cols-[2fr_3fr]">
        <div>
          <h2 id="demo-title" className="font-serif text-4xl">From guest to host</h2>
          <p className="mt-4 max-w-sm">Try a sample group inquiry, then see how it arrives in the restaurant’s inbox. Everything stays in this page and clears on refresh.</p>
        </div>
        <DemoInquiry key={index} settings={venue.groupSettings} accent={brand.accent} />
      </section>
    </GroupDiningShell>
  );
}

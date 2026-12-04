"use client";

import Image from "next/image";
import { useState, type ReactNode } from "react";
import type { Offer, Room, SectionContent, ShowcaseConfig } from "./config";
import { EventInquiry } from "./event-inquiry";
import s from "./discovery.module.css";

function Section({ id, title, description, children }: {
  id: string; title: string; description: string; children: ReactNode;
}) {
  return <section id={id} tabIndex={-1} aria-labelledby={id + "-titre"} className={s.section}>
    <header className={s.intro}><h2 id={id + "-titre"}>{title}</h2><p>{description}</p></header>
    {children}
  </section>;
}

type SelectionProps = { selected?: string; onChoose: (id: string) => void };

function Choice({ id, name, selected, onChoose }: SelectionProps & { id: string; name: string }) {
  const active = selected === id;
  return <button type="button" className={s.choice} aria-label={`Choisir · ${name}`} aria-pressed={active} onClick={() => onChoose(id)}>
    <span aria-hidden="true">{active ? "✓" : "+"}</span>Choisir
  </button>;
}

function RoomGallery({ rooms, ...selection }: { rooms: readonly Room[] } & SelectionProps) {
  return <div className={s.gallery}>{rooms.map(room => <article key={room.id}>
    <Image src={room.photo} alt={room.alt} width={room.width} height={room.height} loading="lazy" unoptimized />
    <h3>{room.name}</h3>
    <p className={s.layout}>{room.layout}</p>
    <p>{room.story}</p>
    <Choice id={room.id} name={room.name} {...selection} />
  </article>)}</div>;
}

const price = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 2 });

function OfferList({ offers, ...selection }: { offers: readonly Offer[] } & SelectionProps) {
  return offers.map(offer => <article key={offer.id} className={s.menuRow}>
    <h3>{offer.name}</h3><p>{offer.menu}</p>
    <div><p className={s.price}>{price.format(offer.priceHT)} € HT <span> / {price.format(offer.priceHT * 1.2)} € TTC</span></p>
      <Choice id={offer.id} name={offer.name} {...selection} /></div>
  </article>);
}

function Faq({ title, description, items }: SectionContent<{ question: string; answer: string }>) {
  return <section aria-labelledby="pratique-titre" className={s.section}>
    <div className={s.intro}><h2 id="pratique-titre">{title}</h2><p>{description}</p></div>
    <dl className={s.faq}>{items.map(item =>
      <div key={item.question}><dt>{item.question}</dt><dd>{item.answer}</dd></div>)}</dl>
  </section>;
}

export function Discovery({ rooms, offers, faq, inquiry }: Omit<ShowcaseConfig, "hero">) {
  const [roomId, setRoom] = useState<string>();
  const [offerId, setOffer] = useState<string>();
  const inquiryLink = <a className={s.next} href="#demande">Rejoindre la demande simulée ↓</a>;
  return <>
    {!!rooms?.items.length && <Section id="espaces" title={rooms.title} description={rooms.description}>
      <RoomGallery rooms={rooms.items} selected={roomId} onChoose={setRoom} />
      {offers?.items.length ? <a className={s.next} href="#offres">Découvrir les offres ↓</a> : inquiryLink}
    </Section>}
    {!!offers?.items.length && <Section id="offres" title={offers.title} description={offers.description}>
      <OfferList offers={offers.items} selected={offerId} onChoose={setOffer} />
      {inquiryLink}
    </Section>}
    {!!faq?.items.length && <Faq {...faq} />}
    <Section id="demande" {...inquiry}>
      <EventInquiry rooms={rooms?.items ?? []} offers={offers?.items ?? []} roomId={roomId} offerId={offerId} setRoom={setRoom} setOffer={setOffer} />
      <a className={s.next} href="#maison">Retour à la maison</a>
    </Section>
  </>;
}

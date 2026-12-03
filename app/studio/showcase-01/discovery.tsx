"use client";

import Image from "next/image";
import { useState } from "react";
import { offers, rooms, type OfferId, type RoomId } from "./catalogue";
import s from "./discovery.module.css";

function Choice({ name, active, onChoose }: { name: string; active: boolean; onChoose: () => void }) {
  const label = active ? "Sélectionné" : "Choisir";
  return <button type="button" className={s.choice} aria-label={`${label} · ${name}`} aria-pressed={active} onClick={onChoose}>
    <span aria-hidden="true">{active ? "✓" : "+"}</span>{label}
  </button>;
}

export function Discovery() {
  const [roomId, setRoom] = useState<RoomId>();
  const [offerId, setOffer] = useState<OfferId>();
  const roomName = rooms.find(room => room.id === roomId)?.name;
  const offerName = offers.find(offer => offer.id === offerId)?.name;

  return <>
    <section id="espaces" tabIndex={-1} aria-labelledby="espaces-titre" className={s.section}>
      <header className={s.intro}>
        <h2 id="espaces-titre">Les espaces</h2>
        <p>Deux façons de recevoir. Les capacités ci-dessous correspondent aux configurations fictives de la démonstration.</p>
      </header>
      <div className={s.gallery}>{rooms.map(room => <article key={room.id}>
        <Image src={`/showcase-01/${room.photo}`} alt={room.alt} width={room.width} height={room.height} loading="lazy" unoptimized />
        <h3>{room.name}</h3>
        <p className={s.layout}>{room.layout}</p>
        <p>{room.story}</p>
        <Choice name={room.name} active={roomId === room.id} onChoose={() => setRoom(room.id)} />
      </article>)}</div>
      <a className={s.next} href="#offres">Découvrir les offres ↓</a>
    </section>
    <section id="offres" tabIndex={-1} aria-labelledby="offres-titre" className={s.section}>
      <header className={s.intro}><h2 id="offres-titre">Les offres</h2>
        <p>Menus indicatifs, par personne. Ces tarifs fictifs utilisent une hypothèse de taxe de 20 % pour la simulation.</p>
      </header>
      {offers.map(offer => <article key={offer.id} className={s.menuRow}>
        <h3>{offer.name}</h3><p>{offer.menu}</p>
        <div><p className={s.price}>{offer.priceHT} € HT <span> / {offer.priceHT * 1.2} € TTC</span></p>
          <Choice name={offer.name} active={offerId === offer.id} onChoose={() => setOffer(offer.id)} /></div>
      </article>)}
      <a className={s.next} href="#demande">Rejoindre la demande simulée ↓</a>
    </section>
    <section aria-labelledby="pratique-titre" className={s.section}>
      <div className={s.intro}><h2 id="pratique-titre">Questions pratiques</h2><p>Équipements et accès imaginés pour cette maison fictive.</p></div>
      <dl className={s.faq}>
        <div><dt>De quoi dispose la maison ?</dt><dd>Dans ce scénario, la salle dispose d’un écran mobile pour une présentation. Le salon accueille les petits groupes autour d’une table ronde.</dd></div>
        <div><dt>Comment accéder aux espaces ?</dt><dd>La visite fictive commence dans une cour de plain-pied. Un vestibule dessert les deux espaces. La maison n’a pas d’adresse de visite.</dd></div>
      </dl>
    </section>
    <section id="demande" tabIndex={-1} aria-labelledby="demande-titre" className={s.section}>
      <header className={s.intro}><h2 id="demande-titre">Votre événement</h2><p>Vous êtes dans une simulation. Aucune demande n’est envoyée à la maison.</p></header>
      <div role="status" aria-atomic="true"><dl className={s.selection}>
        <div><dt>Espace</dt><dd>{roomName ?? "À définir"}</dd></div>
        <div><dt>Offre</dt><dd>{offerName ?? "À définir"}</dd></div>
      </dl></div>
      <div className={s.links}><a href="#espaces">Choisir un espace</a><a href="#offres">Choisir une offre</a><a href="#maison">Retour à la maison</a></div>
    </section>
  </>;
}

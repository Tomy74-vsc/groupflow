"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import type { Room, Offer } from "./config";
import discovery from "./discovery.module.css";
import s from "./event-inquiry.module.css";

const empty = {
  occasion: "Privé", date: "", time: "", flexible: false, guests: "", budget: "",
  contact: "", email: "", phone: "", company: "", needs: "",
};
type Draft = typeof empty;
type Field = keyof Draft;
type Errors = Partial<Record<Field, string>>;
type Selection = { roomId?: string; offerId?: string };
type Props = Selection & {
  rooms: readonly Room[];
  offers: readonly Offer[];
  setRoom: (id?: string) => void;
  setOffer: (id?: string) => void;
};

function validate(d: Draft) {
  const errors: Errors = {};
  if (!d.flexible) {
    if (!d.date) errors.date = "Choisissez une date ou cochez « Date flexible ».";
    if (!d.time) errors.time = "Précisez une heure.";
    if (d.date && d.time && !(new Date(d.date + "T" + d.time).getTime() > Date.now()))
      errors.date = "Choisissez une date et une heure à venir.";
  }
  if (!/^\d+$/.test(d.guests) || +d.guests < 1 || +d.guests > 500)
    errors.guests = "Indiquez un nombre entier de 1 à 500.";
  if (d.budget && (!/^\d{1,6}$/.test(d.budget) || +d.budget < 1))
    errors.budget = "Indiquez un budget entier de 1 à 999 999 € ou laissez ce champ vide.";
  if (d.contact.trim().length < 2) errors.contact = "Indiquez un nom fictif de 2 caractères minimum.";
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.email.trim())) errors.email = "Indiquez une adresse fictive au format nom@example.com.";
  if (d.needs.length > 500) errors.needs = "Limitez vos besoins à 500 caractères.";
  return errors;
}

export function EventInquiry({ rooms, offers, roomId, offerId, setRoom, setOffer }: Props) {
  const [draft, setDraft] = useState(empty);
  const [errors, setErrors] = useState<Errors>({});
  const [step, setStep] = useState<"draft" | "review" | "busy" | "receipt">("draft");
  const [selection, setSelection] = useState<Selection>({});
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  const previous = useRef(step);
  useEffect(() => {
    if (previous.current !== step) heading.current?.focus();
    previous.current = step;
    if (step === "busy") {
      const timer = window.setTimeout(() => setStep("receipt"), 450);
      return () => window.clearTimeout(timer);
    }
  }, [step]);

  const chosen = step === "draft" || step === "review" ? { roomId, offerId } : selection;
  const room = rooms.find(r => r.id === chosen.roomId);
  const offer = offers.find(o => o.id === chosen.offerId);
  let capacityNote: string | undefined;
  if (room) {
    if (!offer) {
      capacityNote = `Configuration à confirmer : ${room.seated} assis ou ${room.standing} debout.`;
      if (+draft.guests > Math.max(room.seated, room.standing))
        capacityNote += " Ce groupe dépasse les deux configurations présentées.";
    } else if (+draft.guests > room[offer.capacity]) {
      capacityNote = "Ce groupe dépasse la configuration présentée. Le lieu aurait à confirmer une autre configuration.";
    }
  }
  const schedule = draft.flexible ? "Date flexible" : draft.date.split("-").reverse().join("/") + " à " + draft.time;
  function update<K extends Field>(key: K, value: Draft[K]) {
    setDraft(old => ({ ...old, [key]: value }));
    setErrors(old => ({ ...old, [key]: undefined, ...(key === "flexible" ? { date: undefined, time: undefined } : {}) }));
  }
  function review(event: FormEvent) {
    event.preventDefault();
    const issues = validate(draft);
    setErrors(issues);
    const first = Object.keys(issues)[0];
    if (first) document.getElementById("event-" + first)?.focus();
    else {
      setStep("review");
    }
  }
  function simulate() {
    if (locked.current) return;
    locked.current = true;
    setSelection({ roomId, offerId });
    setStep("busy");
  }
  function field(key: Exclude<Field, "flexible">, label: string, type = "text", maxLength?: number) {
    const id = "event-" + key;
    const props = {
      id, value: draft[key], maxLength, "aria-invalid": !!errors[key],
      "aria-describedby": errors[key] ? id + "-error" : undefined,
      required: ["contact", "email", "guests", "date", "time"].includes(key),
      onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => update(key, e.target.value),
    };
    return <div className={s.field}><label htmlFor={id}>{label}</label>
      {key === "needs" ? <textarea {...props} rows={3} /> :
        <input {...props} type={type} inputMode={key === "budget" || key === "guests" ? "numeric" : undefined} />}
      {errors[key] && <span className={s.error} id={id + "-error"}>{errors[key]}</span>}
    </div>;
  }
  function line(label: string, value: ReactNode) {
    return <div><dt>{label}</dt><dd>{value}</dd></div>;
  }

  if (step === "draft") return <div className={s.layout}>
    <aside className={s.aside}>
      <h3 ref={heading} tabIndex={-1}>Vos préférences</h3>
      <div role="status" aria-atomic="true"><dl className={s.details}>
        {line("Espace", room?.name ?? "À définir")}{line("Offre", offer?.name ?? "À définir")}
      </dl></div>
      <div className={discovery.links}>{rooms.length > 0 && <a href="#espaces">Choisir un espace</a>}{offers.length > 0 && <a href="#offres">Choisir une offre</a>}</div>
      {(room || offer) && <button className={s.link} onClick={() => {
        setRoom();
        setOffer();
        heading.current?.focus();
      }}>Effacer les préférences</button>}
    </aside>
    <form method="dialog" noValidate autoComplete="off" onSubmit={review} className={s.panel}>
      <noscript>Activez JavaScript pour essayer cette simulation locale.</noscript>
      <h3>Le projet</h3>
      <p>Utilisez des coordonnées inventées. Tout s’efface à l’actualisation.</p>
      <button type="button" className={s.link} onClick={() => {
        setDraft({ ...empty, occasion: draft.occasion, flexible: true, guests: "18", contact: "Camille Exemple",
          email: "camille@example.com", company: draft.occasion === "Professionnel" ? "Atelier Exemple" : "" });
        setErrors({});
      }}>Remplir avec un exemple fictif</button>
      <fieldset className={s.occasion}><legend>Occasion</legend>{["Privé", "Professionnel"].map(value =>
        <label key={value}><input type="radio" name="occasion" checked={draft.occasion === value}
          onChange={() => update("occasion", value)} />{value}</label>)}</fieldset>
      <label className={s.check}><input type="checkbox" checked={draft.flexible} onChange={e => update("flexible", e.target.checked)} />Date flexible</label>
      <div className={s.grid}>
        {!draft.flexible && <>{field("date", "Date", "date")}{field("time", "Heure", "time")}</>}
        {field("guests", "Invités (1 à 500)")}{field("budget", "Budget global (€ · facultatif)")}
      </div>
      {capacityNote && <p className={s.note}>{capacityNote}</p>}
      <h3>Votre contact fictif</h3>
      <div className={s.grid}>{field("contact", "Nom fictif", "text", 100)}{field("email", "E-mail fictif", "email", 254)}
        {field("phone", "Téléphone (facultatif)", "tel", 32)}
        {draft.occasion === "Professionnel" && field("company", "Entreprise (facultatif)", "text", 120)}
      </div>
      {field("needs", "Besoins (facultatif · 500 caractères maximum)", "text", 500)}
      <button className={s.primary} type="submit">Relire ma demande</button>
    </form>
  </div>;

  const receipt = step === "receipt";
  return <div className={s.result}>
    <h3 ref={heading} tabIndex={-1}>{receipt ? "Votre reçu fictif" : step === "busy" ? "Simulation en cours…" : "Récapitulatif"}</h3>
    {step === "busy" ? <p>Préparation du reçu dans cette page.</p> : <>
      {receipt && <p>Suivi fictif · Demande simulée. Aucun envoi ni enregistrement.</p>}
      <dl className={s.details}>
        {line("Occasion", draft.occasion)}{line("Rendez-vous souhaité", schedule)}{line("Invités", draft.guests)}
        {line("Espace", room?.name ?? "À définir")}{line("Offre", offer?.name ?? "À définir")}
        {draft.budget && line("Budget souhaité", draft.budget + " €")}
        {!receipt && <>{line("Contact fictif", draft.contact + " · " + draft.email)}
          {draft.phone && line("Téléphone", draft.phone)}{draft.occasion === "Professionnel" && draft.company && line("Entreprise", draft.company)}
          {draft.needs && line("Besoins", draft.needs)}</>}
      </dl>
      {capacityNote && <p className={s.note}>{capacityNote}</p>}
      <p>Maison fictive. Disponibilité, capacité et tarifs restent à confirmer.</p>
      {receipt ? <div className={s.previews}>
        <article><h4>Accusé organisateur</h4><small>Aperçu non envoyé</small><p>{draft.contact}, votre demande simulée concerne {draft.guests} invités. Une demande ne vaut pas réservation.</p></article>
        <article><h4>Alerte restaurateur</h4><small>Aperçu non envoyé</small><p>Projet {draft.occasion.toLowerCase()} · {draft.guests} invités · {schedule}. Préférence d’espace : {room?.name ?? "à définir"}.</p></article>
      </div> : <button className={s.primary} type="button" onClick={simulate}>Simuler la demande</button>}
      <button type="button" className={s.link} onClick={() => { locked.current = false; setStep("draft"); }}>Retour au brouillon</button>
    </>}
  </div>;
}

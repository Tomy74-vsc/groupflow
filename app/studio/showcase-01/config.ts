import type { ShowcaseConfig } from "@/components/showcase/config";

const rooms = [
  {
    id: "voutes", name: "Salle des voûtes", photo: "/showcase-01/maison-aurele-hero.webp",
    width: 1360, height: 907, alt: "Longue table éclairée aux bougies entre les arches de pierre.",
    story: "Les conversations courent le long de la tablée. Pour un anniversaire, on dresse le couvert sous les arches. Pour un cocktail d’équipe, on libère le centre de la salle.",
    seated: 36, standing: 80,
    layout: "36 assis en banquet · 80 debout en cocktail",
  },
  {
    id: "grenat", name: "Salon grenat", photo: "/showcase-01/salon-grenat.webp",
    width: 1024, height: 683, alt: "Fauteuils de velours grenat autour d’une table ronde, près de la fenêtre.",
    story: "Derrière la porte, le velours et la lumière des lampes invitent à s’attarder. Une table ronde pour un dîner de famille ou un déjeuner de travail.",
    seated: 8, standing: 12,
    layout: "8 assis autour de la table · 12 debout en réception",
  },
] as const;

const offers = [
  {
    id: "diner", name: "Dîner sous les voûtes",
    menu: "Poireau rôti, noisettes et crème citronnée. Risotto de petit épeautre aux champignons. Poire pochée à la vanille.",
    capacity: "seated", priceHT: 65,
  },
  {
    id: "aperitif", name: "Apéritif de maison",
    menu: "Gougères au comté, tartelettes aux oignons confits et bouchées de polenta. Infusion pétillante de pomme et de verveine.",
    capacity: "standing", priceHT: 30,
  },
] as const;

export const showcase01 = {
  hero: {
    brand: "Maison Aurèle",
    eyebrow: "Les Heures dorées",
    title: "Le soir prend",
    emphasis: "une autre allure.",
    description: "Sous les voûtes, un lieu à privatiser pour les grandes occasions et les dîners qui se prolongent.",
    action: "Parler de mon événement",
    photo: "/showcase-01/maison-aurele-hero.webp",
    alt: "Une table dressée à la lueur des bougies, sous les voûtes de la maison.",
    credit: "Maison Aurèle · Scène fictive",
  },
  rooms: {
    title: "Les espaces",
    description: "Deux façons de recevoir. Les capacités ci-dessous correspondent aux configurations fictives de la démonstration.",
    items: rooms,
  },
  offers: {
    title: "Les offres",
    description: "Menus indicatifs, par personne. Ces tarifs fictifs utilisent une hypothèse de taxe de 20 % pour la simulation.",
    items: offers,
  },
  faq: {
    title: "Questions pratiques",
    description: "Équipements et accès imaginés pour cette maison fictive.",
    items: [
      { question: "De quoi dispose la maison ?", answer: "Dans ce scénario, la salle dispose d’un écran mobile pour une présentation. Le salon accueille les petits groupes autour d’une table ronde." },
      { question: "Comment accéder aux espaces ?", answer: "La visite fictive commence dans une cour de plain-pied. Un vestibule dessert les deux espaces. La maison n’a pas d’adresse de visite." },
    ],
  },
  inquiry: {
    title: "Votre événement",
    description: "Simulez une demande avec des coordonnées fictives. Rien n’est envoyé et aucune réservation n’est effectuée.",
  },
} satisfies ShowcaseConfig;

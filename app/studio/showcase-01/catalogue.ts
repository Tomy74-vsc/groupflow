export const rooms = [
  {
    id: "voutes", name: "Salle des voûtes", photo: "maison-aurele-hero.webp",
    width: 1360, height: 907, alt: "Longue table éclairée aux bougies entre les arches de pierre.",
    story: "Les conversations courent le long de la tablée. Pour un anniversaire, on dresse le couvert sous les arches. Pour un cocktail d’équipe, on libère le centre de la salle.",
    seated: 36, standing: 80,
    layout: "36 assis en banquet · 80 debout en cocktail",
  },
  {
    id: "grenat", name: "Salon grenat", photo: "salon-grenat.webp",
    width: 1024, height: 683, alt: "Fauteuils de velours grenat autour d’une table ronde, près de la fenêtre.",
    story: "Derrière la porte, le velours et la lumière des lampes invitent à s’attarder. Une table ronde pour un dîner de famille ou un déjeuner de travail.",
    seated: 8, standing: 12,
    layout: "8 assis autour de la table · 12 debout en réception",
  },
] as const;

export const offers = [
  {
    id: "diner", name: "Dîner sous les voûtes",
    menu: "Poireau rôti, noisettes et crème citronnée. Risotto de petit épeautre aux champignons. Poire pochée à la vanille.",
    priceHT: 65,
  },
  {
    id: "aperitif", name: "Apéritif de maison",
    menu: "Gougères au comté, tartelettes aux oignons confits et bouchées de polenta. Infusion pétillante de pomme et de verveine.",
    priceHT: 30,
  },
] as const;

export type RoomId = typeof rooms[number]["id"];
export type OfferId = typeof offers[number]["id"];

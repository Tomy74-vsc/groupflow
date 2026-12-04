import type { ShowcaseConfig } from "../../components/showcase/config";
import { showcase01 } from "../../app/studio/showcase-01/config";

// Same synthetic artwork and theme, a longer story and a reduced inventory.
export const longCopy: ShowcaseConfig = {
  hero: {
    ...showcase01.hero,
    brand: "La maison des tables partagées et des histoires imaginaires",
    title: "Le temps de se retrouver autour de la grande table",
    emphasis: "pour une soirée de récits et de découvertes.",
    description: "Une présentation entièrement fictive pour les groupes qui souhaitent partager un long dîner, découvrir les préparatifs et prendre le temps de raconter leur histoire.",
    credit: "Illustration synthétique de la salle des voûtes, utilisée pour cet exemple de présentation.",
  },
  rooms: {
    ...showcase01.rooms,
    items: [{
      ...showcase01.rooms.items[0],
      id: "grande-table",
      name: "La grande table de la bibliothèque des correspondances",
    }],
  },
  offers: { title: "Menus à venir", description: "", items: [] },
  inquiry: showcase01.inquiry,
};

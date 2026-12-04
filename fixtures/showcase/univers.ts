import type { ShowcaseConfig } from "@/components/showcase/config";
import { showcase01 } from "@/app/studio/showcase-01/config";

const verriere = "/showcase-univers/verriere.webp";
const comptoir = "/showcase-univers/comptoir.webp";

export const univers = {
  "cinematic-night": showcase01,
  "organic-editorial": {
    theme: "editorial",
    hero: {
      brand: "Maison Sève", eyebrow: "La table de saison",
      title: "À l’ombre", emphasis: "de l’olivier.",
      description: "Un déjeuner de famille ou une journée d’équipe autour de la même table, du jardin jusqu’à l’assiette.",
      action: "Composer mon déjeuner", photo: verriere, dimensions: { width: 800, height: 1200 },
      alt: "Une table en lin et des céramiques sous un olivier, près d’une fenêtre en arche.",
      credit: "Maison Sève · Scène fictive",
    },
    rooms: {
      title: "La salle du jardin", description: "Le matin, on ouvre les fenêtres. À midi, les plats passent de main en main.",
      items: [{
        id: "jardin", name: "La tablée de l’olivier", photo: verriere, width: 800, height: 1200,
        alt: "Branches d’olivier au-dessus de la grande table nappée de lin.",
        story: "Les bancs longent une table unique. En retirant quelques couverts, on réserve une extrémité au buffet.",
        seated: 24, standing: 32, layout: "24 assis en tablée · 32 debout au buffet",
      }],
    },
    offers: {
      title: "Au fil du marché", description: "Menu indicatif par personne, avec une hypothèse de TVA de 20 %.",
      items: [{ id: "marche", name: "Le déjeuner du jardin", menu: "Fenouil au citron, volaille aux herbes et abricots rôtis au romarin.", capacity: "seated", priceHT: 38 }],
    },
    inquiry: { ...showcase01.inquiry, title: "Votre déjeuner" },
  },
  "contemporary-social": {
    theme: "social",
    hero: {
      brand: "Halle Cadence", eyebrow: "Cantine & comptoir",
      title: "Tous à", emphasis: "la Halle.",
      description: "À midi pour un banquet, le soir pour un pot d’équipe. La halle se privatise à votre rythme.",
      action: "Préparer ma tablée", photo: comptoir, dimensions: { width: 1600, height: 533 },
      alt: "Comptoir carrelé bleu, chaises orange et tables en inox sous une verrière industrielle.",
      credit: "Halle Cadence · Scène fictive",
    },
    rooms: {
      title: "Côté halle", description: "On se retrouve au comptoir avant de rejoindre les grandes tables.",
      items: [{
        id: "nef", name: "La grande nef", photo: comptoir, width: 1600, height: 533,
        alt: "Rangées de tables et de chaises orange devant le bar bleu.",
        story: "La nef s’ouvre d’un seul tenant. Les tables s’assemblent pour déjeuner et se décalent pour l’apéritif.",
        seated: 48, standing: 75, layout: "48 assis en banquet · 75 debout au comptoir",
      }],
    },
    offers: {
      title: "Au comptoir", description: "Deux formats par personne. Hypothèse fictive de TVA de 20 %.",
      items: [
        { id: "banquet", name: "Service à table", menu: "Œufs mimosa, gratin de saison à partager et mousse au chocolat noir.", capacity: "seated", priceHT: 32 },
        { id: "afterwork", name: "Après le travail", menu: "Croquettes de maïs, pickles maison et citronnade au gingembre.", capacity: "standing", priceHT: 22 },
      ],
    },
    inquiry: { ...showcase01.inquiry, title: "Votre tablée" },
  },
} satisfies Record<string, ShowcaseConfig>;

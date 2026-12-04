export interface Room {
  id: string;
  name: string;
  photo: string;
  width: number;
  height: number;
  alt: string;
  story: string;
  seated: number;
  standing: number;
  layout: string;
}

export interface Offer {
  id: string;
  name: string;
  menu: string;
  priceHT: number;
  capacity: "seated" | "standing";
}

export interface SectionContent<T> {
  title: string;
  description: string;
  items: readonly T[];
}

export interface ShowcaseConfig {
  theme?: "editorial" | "social";
  hero: {
    brand: string;
    eyebrow: string;
    title: string;
    emphasis: string;
    description: string;
    action: string;
    photo: string;
    alt: string;
    credit: string;
    dimensions?: { width: number; height: number };
  };
  rooms?: SectionContent<Room>;
  offers?: SectionContent<Offer>;
  faq?: SectionContent<{ question: string; answer: string }>;
  inquiry: { title: string; description: string };
}

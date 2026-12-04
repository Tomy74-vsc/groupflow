import Image from "next/image";
import type { ShowcaseConfig } from "./config";
import { Discovery } from "./discovery";
import { Navigation, type Destination } from "./navigation";
import styles from "./showcase.module.css";
import tokens from "./tokens.module.css";
import { cn } from "../../lib/utils";

function Hero({ hero, destinations }: Pick<ShowcaseConfig, "hero"> & { destinations: Destination[] }) {
  return <div className={styles.hero} id="maison" tabIndex={-1}>
    <Image className={styles.art} src={hero.photo} alt={hero.alt} {...(hero.dimensions ?? { fill: true })} preload unoptimized />
    <header className={styles.header}>
      <span className={styles.brand}>{hero.brand}</span>
      <Navigation destinations={destinations} />
    </header>
    <div className={styles.copy}>
      <p className={styles.eyebrow}>{hero.eyebrow}</p>
      <h1>{hero.title} <em>{hero.emphasis}</em></h1>
      <p className={styles.offer}>{hero.description}</p>
      <a className={styles.cta} href="#demande">{hero.action} <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 15 15 3M5 3h10v10" /></svg></a>
    </div>
    <span className={styles.credit}>{hero.credit}</span>
  </div>;
}

export function Showcase({ config }: { config: ShowcaseConfig }) {
  const { hero, rooms, offers, faq, inquiry } = config;
  const destinations: Destination[] = [];
  if (rooms?.items.length) destinations.push({ id: "espaces", label: rooms.title });
  if (offers?.items.length) destinations.push({ id: "offres", label: offers.title });
  destinations.push({ id: "demande", label: hero.action });

  return <main className={cn(tokens.theme, styles.showcase)} data-universe={config.theme} lang="fr">
    <a className={styles.skip} href="#demande">Aller à la demande simulée</a>
    <Hero hero={hero} destinations={destinations} />
    <Discovery rooms={rooms} offers={offers} faq={faq} inquiry={inquiry} />
  </main>;
}

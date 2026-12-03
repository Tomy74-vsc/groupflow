import Image from "next/image";
import type { Metadata } from "next";
import { Discovery } from "./discovery";
import { Navigation } from "./navigation";
import styles from "./showcase.module.css";

export const metadata: Metadata = {
  title: "Maison Aurèle · Les Heures dorées",
  description: "Une soirée sous les voûtes de Maison Aurèle. Présentation fictive.",
};

export default function Showcase01() {
  return <main className={styles.showcase} lang="fr">
    <a className={styles.skip} href="#demande">Aller à la demande simulée</a>
    <div className={styles.hero} id="maison" tabIndex={-1}>
      <Image className={styles.art} src="/showcase-01/maison-aurele-hero.webp" alt="Une table dressée à la lueur des bougies, sous les voûtes de la maison." fill preload unoptimized />
      <header className={styles.header}>
        <span className={styles.brand}>Maison Aurèle</span>
        <Navigation />
      </header>
      <div className={styles.copy}>
        <p className={styles.eyebrow}>Les Heures dorées</p>
        <h1>Le soir prend <em>une autre allure.</em></h1>
        <p className={styles.offer}>Sous les voûtes, un lieu à privatiser pour les grandes occasions et les dîners qui se prolongent.</p>
        <a className={styles.cta} href="#demande">Parler de mon événement <svg width="18" height="18" viewBox="0 0 18 18" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M3 15 15 3M5 3h10v10" /></svg></a>
      </div>
      <span className={styles.credit}>Maison Aurèle · Scène fictive</span>
    </div>
    <Discovery />
  </main>;
}

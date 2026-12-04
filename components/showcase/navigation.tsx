"use client";

import { useRef } from "react";
import styles from "./showcase.module.css";

export type Destination = { id: string; label: string };

export function Navigation({ destinations }: { destinations: readonly Destination[] }) {
  const disclosure = useRef<HTMLDetailsElement>(null);
  const links = destinations.map(({ id, label }) => <a key={id} href={`#${id}`}>{label}</a>);

  return <nav aria-label="Navigation de la maison">
    <div className={styles.desktopLinks}>{links}</div>
    <details ref={disclosure} className={styles.menu} onKeyDown={event => {
      if (event.key === "Escape" && disclosure.current?.open) {
        disclosure.current.open = false;
        disclosure.current.querySelector("summary")?.focus();
      }
    }}>
      <summary>Menu <span aria-hidden="true">☰</span></summary>
      <div className={styles.panel} onClick={event => {
        if (event.target instanceof HTMLAnchorElement && disclosure.current) disclosure.current.open = false;
      }}>{links}</div>
    </details>
  </nav>;
}

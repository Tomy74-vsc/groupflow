import { Suspense } from "react";
import { Inbox } from "./inbox";
import styles from "./dashboard.module.css";

export default function Dashboard() {
  return <main className={styles.dashboard}>
    <header><p>GroupFlow · Restaurant workspace</p><h1>Group inquiries</h1></header>
    <Suspense fallback={<p role="status">Loading inquiries…</p>}><Inbox /></Suspense>
  </main>;
}

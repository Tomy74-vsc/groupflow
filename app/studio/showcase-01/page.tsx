import type { Metadata } from "next";
import { Showcase } from "@/components/showcase/showcase";
import { showcase01 } from "./config";

export const metadata: Metadata = {
  title: "Maison Aurèle · Les Heures dorées",
  description: "Une soirée sous les voûtes de Maison Aurèle. Présentation fictive.",
};

export default function Showcase01() {
  return <Showcase config={showcase01} />;
}

import { notFound } from "next/navigation";
import { Showcase } from "@/components/showcase/showcase";
import { univers } from "@/fixtures/showcase/univers";

type Props = { params: Promise<{ slug: string }> };
export const dynamicParams = false;

export function generateStaticParams() {
  return Object.keys(univers).map(slug => ({ slug }));
}

async function getConfig({ params }: Props) {
  const { slug } = await params;
  if (!Object.hasOwn(univers, slug)) notFound();
  return univers[slug as keyof typeof univers];
}

export async function generateMetadata(props: Props) {
  const { hero } = await getConfig(props);
  return { title: hero.brand + " · " + hero.eyebrow, description: hero.description };
}

export default async function Universe(props: Props) {
  return <Showcase config={await getConfig(props)} />;
}

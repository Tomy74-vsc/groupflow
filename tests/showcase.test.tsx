import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import { Showcase } from "../components/showcase/showcase";
import { longCopy } from "../fixtures/showcase/long-copy";

it("renders the long-copy fixture and only links to available sections before hydration", () => {
  const html = renderToStaticMarkup(<Showcase config={longCopy} />);
  expect(html).toContain(longCopy.hero.title);
  expect(html).toContain("La grande table de la bibliothèque des correspondances");
  expect(html).not.toContain("Menus à venir");
  expect(html).not.toContain('href="#offres"');
  expect(html).not.toContain('id="pratique-titre"');
  expect(html).toContain('href="#espaces"');
  expect(html).toContain('href="#demande"');
  expect(html).toContain('method="dialog"');
  expect(html).toContain("<noscript>");
});

it("keeps the inquiry reachable when all discovery sections are absent", () => {
  const html = renderToStaticMarkup(<Showcase config={{ hero: longCopy.hero, inquiry: longCopy.inquiry }} />);
  expect(html).not.toContain('href="#espaces"');
  expect(html).not.toContain('href="#offres"');
  expect(html).toContain('id="demande"');
  expect(html).toContain("Relire ma demande");
});

it("formats fractional offer prices to the cent in French", () => {
  const html = renderToStaticMarkup(<Showcase config={{
    ...longCopy,
    offers: { title: "Menu", description: "", items: [
      { id: "menu", name: "Menu fictif", menu: "Assiette de saison", priceHT: 24.9, capacity: "seated" },
    ] },
  }} />);
  expect(html).toContain("24,9 € HT");
  expect(html).toContain("29,88 € TTC");
});

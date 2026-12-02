import { renderToStaticMarkup } from "react-dom/server";
import { expect, it } from "vitest";
import Home from "../app/page";

it("renders the public landing page without Supabase configuration", () => {
  const html = renderToStaticMarkup(<Home />);
  expect(html).toMatch(/<h1[^>]*>GroupFlow<\/h1>/);
  expect(html).toContain("Group booking and inquiry management.");
});

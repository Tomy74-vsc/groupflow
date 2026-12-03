import { getPublicGroupPage } from "../r/[slug]/public-settings";
import { Showcase } from "./showcase";

export const metadata = { title: "Fictional product demo | GroupFlow" };

export default function DemoPage() {
  const venues = ["moss-and-millet", "plum-parlour"].map(slug => {
    const page = getPublicGroupPage(slug);
    if (page?.status !== "active") throw new Error("Missing active demo fixture");
    return page;
  });
  return <Showcase venues={venues} />;
}

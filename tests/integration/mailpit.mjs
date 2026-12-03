import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";
const app = "http://localhost:3000";
const mail = "http://127.0.0.1:54324";

export async function emailLink(operation, recipient) {
  const subject = operation === "invite" ? "Accept your GroupFlow invitation" : "Reset your GroupFlow password";
  for (let attempt = 0; attempt < 25; attempt++) {
    const inbox = await (await fetch(mail + "/api/v1/messages")).json();
    const match = inbox.messages.find(m => m.Subject === subject && m.To.some(to => to.Address === recipient));
    if (match) {
      const message = await (await fetch(mail + "/api/v1/message/" + encodeURIComponent(match.ID))).json();
      const href = /href="([^"]+)"/i.exec(message.HTML)?.[1];
      const link = new URL(href.replaceAll("&amp;", "&"));
      assert.equal(link.origin, app);
      assert.equal(link.pathname, "/auth/confirm");
      assert.equal(link.searchParams.get("type"), operation);
      assert.ok(link.searchParams.get("token_hash"));
      return link.href;
    }
    await delay(400);
  }
  throw Error("Local mail timeout");
}

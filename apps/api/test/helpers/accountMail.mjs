import assert from "node:assert/strict";
import { setTimeout as delay } from "node:timers/promises";

const mailboxes = new Map();

export function createTestAccountEmail() {
  const messages = [];
  return {
    messages,
    origin: "http://localhost",
    async send(message) { messages.push(message); },
    async waitFor(to, purpose = "verification", after = 0) {
      for (let attempt = 0; attempt < 300; attempt++) {
        const message = messages.slice(after).findLast((item) => item.to === to && item.purpose === purpose);
        if (message) return message;
        await delay(10);
      }
      throw new Error(`Expected captured ${purpose} email was not delivered.`);
    },
  };
}

export function attachTestMailbox(origin, mailbox) {
  mailboxes.set(origin, mailbox);
}

export function detachTestMailbox(origin) {
  mailboxes.delete(origin);
}

export async function verifyTestAccount(origin, email) {
  const mailbox = mailboxes.get(origin);
  assert.ok(mailbox, "The isolated test server needs a captured account mailbox.");
  const message = await mailbox.waitFor(email);
  const token = new URLSearchParams(message.url.split("?")[1]).get("token");
  const response = await fetch(`${origin}/api/account/verify`, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token }),
  });
  assert.equal(response.status, 200, await response.text());
}

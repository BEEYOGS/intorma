import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { generateVAPIDKeys } from "web-push";
import { parseBrowserPushSubscription, validVapidConfiguration } from "../src/lib/push-validation";

const serviceWorker = readFileSync("public/sw.js", "utf8");
const subscriptionRoute = readFileSync("src/app/api/admin/push-subscriptions/route.ts", "utf8");

const subscription = {
  endpoint: "https://fcm.googleapis.com/fcm/send/subscription-id",
  expirationTime: null,
  keys: {
    p256dh: "A".repeat(87),
    auth: "B".repeat(22),
  },
};

test("accepts HTTPS subscriptions from supported browser push services", () => {
  assert.deepEqual(parseBrowserPushSubscription(subscription), subscription);
  assert.equal(
    parseBrowserPushSubscription({
      ...subscription,
      endpoint: "https://updates.push.services.mozilla.com/wpush/v2/subscription-id",
    })?.endpoint,
    "https://updates.push.services.mozilla.com/wpush/v2/subscription-id",
  );
  assert.equal(
    parseBrowserPushSubscription({
      ...subscription,
      endpoint: "https://wns2.example.notify.windows.com/w/?token=subscription-id",
    })?.endpoint,
    "https://wns2.example.notify.windows.com/w/?token=subscription-id",
  );
});

test("validates the VAPID key pair and notification contact", () => {
  const first = generateVAPIDKeys();
  const second = generateVAPIDKeys();
  assert.equal(validVapidConfiguration(first.publicKey, first.privateKey, "mailto:admin@example.com"), true);
  assert.equal(validVapidConfiguration(first.publicKey, second.privateKey, "mailto:admin@example.com"), false);
  assert.equal(validVapidConfiguration(first.publicKey, first.privateKey, "http://localhost"), false);
});

test("rejects arbitrary endpoints to prevent authenticated SSRF", () => {
  for (const endpoint of [
    "http://fcm.googleapis.com/fcm/send/id",
    "https://fcm.googleapis.com.attacker.test/send/id",
    "https://attacker.fcm.googleapis.com/send/id",
    "https://untrusted.push.services.mozilla.com/wpush/v2/id",
    "https://127.0.0.1/admin",
    "https://user:pass@fcm.googleapis.com/fcm/send/id",
  ]) {
    assert.equal(parseBrowserPushSubscription({ ...subscription, endpoint }), null);
  }
});

test("rejects malformed or oversized subscription keys", () => {
  assert.equal(parseBrowserPushSubscription({ ...subscription, keys: {} }), null);
  assert.equal(
    parseBrowserPushSubscription({
      ...subscription,
      keys: { ...subscription.keys, auth: "short" },
    }),
    null,
  );
  assert.equal(
    parseBrowserPushSubscription({ ...subscription, endpoint: `https://${"a".repeat(4100)}.test` }),
    null,
  );
});

test("subscription mutations are rate-limited and require admin order permissions", () => {
  assert.match(subscriptionRoute, /guardRate\("admin_push_subscribe", 10\)/);
  assert.match(subscriptionRoute, /guardRate\("admin_push_unsubscribe", 10\)/);
  assert.match(subscriptionRoute, /requireAdminPermission\("orders\.update"\)/);
  assert.match(subscriptionRoute, /parseBrowserPushSubscription\(body\)/);
});

test("background push notifications open only an in-app destination", () => {
  assert.match(serviceWorker, /self\.addEventListener\("push"/);
  assert.match(serviceWorker, /self\.addEventListener\("notificationclick"/);
  // Perilaku allowlist (path pelanggan, lajur admin, host asing, fallback
  // beranda) diuji dengan menjalankan helper aslinya di
  // tests/service-worker.test.ts. Di sini cukup kontrak sumbernya.
  assert.match(serviceWorker, /const NOTIFICATION_PATHS = \[[^\]]*"\/admin"[^\]]*"\/akun\/"/);
  assert.match(serviceWorker, /candidate\.origin !== self\.location\.origin\) return "\/"/);
  // Tujuan tak dikenal tidak boleh jatuh ke panel admin.
  assert.doesNotMatch(serviceWorker, /typeof event\.notification\.data\?\.url === "string"[^\n]*: "\/admin"/);
});

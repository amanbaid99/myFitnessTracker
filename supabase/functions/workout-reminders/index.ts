// Supabase Edge Function entry point (Deno). Logic lives in handler.ts.
// Deploy with JWT verification off: pg_cron authenticates with the
// x-webhook-secret header instead, a value kept in Supabase Vault.
// Secrets: VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and optionally VAPID_SUBJECT
// (a mailto: or https: contact for push services). SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided by the platform.
import webpush from "npm:web-push@3.6.7";
import { handle, type SendPush } from "./handler.ts";

const publicKey = Deno.env.get("VAPID_PUBLIC_KEY");
const privateKey = Deno.env.get("VAPID_PRIVATE_KEY");
let send: SendPush | null = null;
if (publicKey && privateKey) {
  webpush.setVapidDetails(Deno.env.get("VAPID_SUBJECT") ?? "https://my-fitness-tracker.vercel.app", publicKey, privateKey);
  send = async (target, payload) => {
    const res = await webpush.sendNotification(target, payload, { TTL: 15 * 60, urgency: "high" });
    return res.statusCode;
  };
}

Deno.serve((req) =>
  handle(req, {
    SUPABASE_URL: Deno.env.get("SUPABASE_URL"),
    SUPABASE_SERVICE_ROLE_KEY: Deno.env.get("SUPABASE_SERVICE_ROLE_KEY"),
  }, send),
);

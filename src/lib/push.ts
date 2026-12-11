import "server-only";
import { sendNotification, setVapidDetails } from "web-push";

export const VAPID_PUBLIC = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY ?? "";
const VAPID_PRIVATE = process.env.VAPID_PRIVATE_KEY ?? "";
const VAPID_SUBJECT = process.env.VAPID_SUBJECT || "https://liga.ultimoturno.app";

export const pushConfigured = Boolean(VAPID_PUBLIC && VAPID_PRIVATE);

export interface PushSub {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushMessage {
  title: string;
  body: string;
  url: string;
  tag?: string;
}

/**
 * Manda los avisos y devuelve los endpoints que ya no existen
 * (el usuario desinstaló o revocó el permiso) para borrarlos.
 */
export async function sendPushes(items: { sub: PushSub; msg: PushMessage }[]): Promise<string[]> {
  if (!pushConfigured || !items.length) return [];
  setVapidDetails(VAPID_SUBJECT, VAPID_PUBLIC, VAPID_PRIVATE);
  const gone: string[] = [];
  await Promise.all(
    items.map(async ({ sub, msg }) => {
      try {
        await sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(msg),
          { TTL: 30 * 60, urgency: "high" },
        );
      } catch (e) {
        const code = (e as { statusCode?: number }).statusCode;
        if (code === 404 || code === 410) gone.push(sub.endpoint);
        else console.error("push", code, (e as Error).message);
      }
    }),
  );
  return gone;
}

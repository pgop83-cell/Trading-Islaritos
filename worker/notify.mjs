// Avisos al móvil: WhatsApp (CallMeBot, gratis, sin instalar nada en el PC) y/o Telegram.
//
// WhatsApp con CallMeBot (una sola vez):
//   1. Guarda en tus contactos el número de CallMeBot que indica https://www.callmebot.com/blog/free-api-whatsapp-messages/
//   2. Mándale por WhatsApp: "I allow callmebot to send me messages"
//   3. Te responde con tu apikey. Ponla en local/config.env:
//        WHATSAPP_PHONE=+34600111222
//        CALLMEBOT_APIKEY=123456
// Telegram: TG_BOT_TOKEN y TG_CHAT_ID (los mismos que los secrets del workflow).
//
// Prueba: node worker/notify.mjs "Mensaje de prueba"
import path from 'node:path';
import { fileURLToPath } from 'node:url';

async function fetchWithTimeout(url, opts = {}, ms = 15000) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...opts, signal: ctrl.signal }); } finally { clearTimeout(t); }
}

export function channels(env = process.env) {
  const out = [];
  if (env.WHATSAPP_PHONE && env.CALLMEBOT_APIKEY) out.push('whatsapp');
  if (env.TG_BOT_TOKEN && env.TG_CHAT_ID) out.push('telegram');
  return out;
}

/** Envía `text` por todos los canales configurados. Devuelve { sent: [...], failed: [...] }. */
export async function notify(text, env = process.env) {
  const sent = [];
  const failed = [];
  const msg = `🤖 Islaritos · ${text}`;
  if (env.WHATSAPP_PHONE && env.CALLMEBOT_APIKEY) {
    try {
      const phone = env.WHATSAPP_PHONE.replace(/[^\d+]/g, '');
      const url = `https://api.callmebot.com/whatsapp.php?phone=${encodeURIComponent(phone)}&text=${encodeURIComponent(msg)}&apikey=${encodeURIComponent(env.CALLMEBOT_APIKEY)}`;
      const r = await fetchWithTimeout(url);
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      sent.push('whatsapp');
    } catch (err) { failed.push(`whatsapp: ${err.message}`); }
  }
  if (env.TG_BOT_TOKEN && env.TG_CHAT_ID) {
    try {
      const r = await fetchWithTimeout(`https://api.telegram.org/bot${env.TG_BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ chat_id: env.TG_CHAT_ID, text: msg })
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      sent.push('telegram');
    } catch (err) { failed.push(`telegram: ${err.message}`); }
  }
  return { sent, failed };
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  const { loadLocalConfig } = await import('./pc-config.mjs');
  const env = { ...process.env, ...loadLocalConfig() };
  if (!channels(env).length) {
    console.log('No hay canal configurado: pon WHATSAPP_PHONE y CALLMEBOT_APIKEY (o TG_BOT_TOKEN y TG_CHAT_ID) en local/config.env');
    process.exit(2);
  }
  const res = await notify(process.argv.slice(2).join(' ') || 'Mensaje de prueba del vigilante', env);
  console.log(JSON.stringify(res));
  process.exit(res.sent.length ? 0 : 1);
}

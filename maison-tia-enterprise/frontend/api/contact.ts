/**
 * POST /api/contact — reçoit une demande de consultation et l'envoie par e-mail à la boutique.
 *
 * Variables d'environnement (Vercel, jamais dans le code) :
 *   RESEND_API_KEY      clé API Resend
 *   CONTACT_TO_EMAIL    adresse de la boutique qui reçoit les demandes
 *   CONTACT_FROM_EMAIL  expéditeur vérifié chez Resend (ex. "Maison Tia <site@maisontia.com>")
 *
 * Sans ces variables, la fonction répond 503 et le site affiche une erreur :
 * aucune demande n'est jamais annoncée comme envoyée si elle ne l'a pas été.
 */
import { MAX_BODY_BYTES, formatEmailText, isRateLimited, parseContactRequest } from './_lib/contact.js';

const json = (status: number, body: Record<string, unknown>) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });

export async function POST(request: Request): Promise<Response> {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
    return json(415, { ok: false, error: 'unsupported_media_type' });
  }

  const ip = request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown';
  if (isRateLimited(ip)) return json(429, { ok: false, error: 'rate_limited' });

  const text = await request.text();
  if (new TextEncoder().encode(text).length > MAX_BODY_BYTES) return json(413, { ok: false, error: 'too_large' });

  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    return json(400, { ok: false, error: 'invalid_json' });
  }

  const parsed = parseContactRequest(body);
  if (!parsed.ok) {
    // Un robot reçoit la même réponse qu'une demande invalide : rien qui l'aide à s'adapter.
    return json(400, { ok: false, error: 'invalid', fields: parsed.reason === 'invalid' ? Object.keys(parsed.errors ?? {}) : [] });
  }

  const { RESEND_API_KEY, CONTACT_TO_EMAIL, CONTACT_FROM_EMAIL } = process.env;
  if (!RESEND_API_KEY || !CONTACT_TO_EMAIL || !CONTACT_FROM_EMAIL) {
    console.error('[contact] configuration e-mail manquante');
    return json(503, { ok: false, error: 'not_configured' });
  }

  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${RESEND_API_KEY}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from: CONTACT_FROM_EMAIL,
        to: [CONTACT_TO_EMAIL],
        reply_to: parsed.data.email,
        subject: `Demande de consultation — ${parsed.data.service}`,
        text: formatEmailText(parsed.data),
      }),
      signal: AbortSignal.timeout(8_000),
    });
    if (!res.ok) {
      // Aucune donnée personnelle dans les journaux : seulement le statut.
      console.error('[contact] envoi refusé par le fournisseur, statut', res.status);
      return json(502, { ok: false, error: 'send_failed' });
    }
  } catch {
    console.error('[contact] fournisseur e-mail injoignable');
    return json(502, { ok: false, error: 'send_failed' });
  }

  return json(200, { ok: true });
}

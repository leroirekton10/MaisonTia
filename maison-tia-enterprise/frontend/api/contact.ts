/**
 * POST /api/contact — demande de consultation privée (fonction Vercel).
 *
 * Valide la demande côté serveur, écarte les robots (champ piège + délai
 * minimal), puis l'envoie par e-mail à la Maison via l'API Resend.
 * La réponse n'est un succès (200) que si l'e-mail est réellement parti.
 *
 * Variables d'environnement (Vercel → Settings → Environment Variables) :
 *   RESEND_API_KEY      clé API Resend
 *   CONTACT_TO_EMAIL    adresse qui reçoit les demandes (plusieurs : séparées par des virgules)
 *   CONTACT_FROM_EMAIL  expéditeur vérifié chez Resend, ex. "Maison Tia <contact@maisontia.com>"
 */

export const SERVICES = [
  'Or & Diamant de Laboratoire',
  'Argent 925 & Beldi',
  'Création Haute-Joaillerie Sur-Mesure',
  'Conseil & Essayage Général',
] as const;

const DEFAULT_SERVICE = 'Conseil & Essayage Général';
const MAX_BODY_BYTES = 16 * 1024;
// Un humain met plus de 3 s à remplir le formulaire ; en dessous, c'est un robot.
const MIN_FILL_MS = 3000;

const EMAIL_RE = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE_RE = /^[+0-9\s().-]{6,30}$/;

export interface ContactRequest {
  name: string;
  email: string;
  phone?: string;
  service: string;
  message: string;
}

type ValidationOutcome =
  | { ok: true; data: ContactRequest; spam: boolean }
  | { ok: false; errors: Record<string, string> };

/** Retire les caractères de contrôle (sauf retours à la ligne du message) et les espaces superflus. */
function clean(value: unknown, keepNewlines = false): string {
  if (typeof value !== 'string') return '';
  const pattern = keepNewlines ? /[\u0000-\u0009\u000B\u000C\u000E-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  return value.replace(pattern, ' ').trim();
}

export function validateContact(body: unknown, now = Date.now()): ValidationOutcome {
  const input = (body && typeof body === 'object' ? body : {}) as Record<string, unknown>;
  const errors: Record<string, string> = {};

  const name = clean(input.name);
  const email = clean(input.email).toLowerCase();
  const phone = clean(input.phone);
  const message = clean(input.message, true);
  const rawService = clean(input.service);
  const service = (SERVICES as readonly string[]).includes(rawService) ? rawService : DEFAULT_SERVICE;

  if (name.length < 2 || name.length > 100) errors.name = 'Le nom complet doit contenir entre 2 et 100 caractères.';
  if (!email || email.length > 150 || !EMAIL_RE.test(email)) errors.email = 'Veuillez saisir une adresse email valide.';
  if (phone && !PHONE_RE.test(phone)) errors.phone = 'Format de téléphone invalide.';
  if (message.length < 10 || message.length > 3000) errors.message = 'Le message doit contenir entre 10 et 3000 caractères.';

  if (Object.keys(errors).length > 0) return { ok: false, errors };

  const honeypotFilled = clean(input.website) !== '';
  const startedAt = typeof input.startedAt === 'number' ? input.startedAt : NaN;
  const tooFast = !Number.isFinite(startedAt) || now - startedAt < MIN_FILL_MS;

  return {
    ok: true,
    spam: honeypotFilled || tooFast,
    data: { name, email, phone: phone || undefined, service, message },
  };
}

export function buildEmail(data: ContactRequest, receivedAt = new Date()) {
  const subject = `Nouvelle demande de consultation — ${data.name}`.slice(0, 150);
  const text = [
    'Nouvelle demande reçue sur maisontia.com',
    '',
    `Nom : ${data.name}`,
    `Email : ${data.email}`,
    `Téléphone / WhatsApp : ${data.phone ?? 'non renseigné'}`,
    `Axe de création : ${data.service}`,
    `Reçue le : ${receivedAt.toISOString()}`,
    '',
    'Message :',
    data.message,
  ].join('\n');
  return { subject, text };
}

function json(status: number, payload: Record<string, unknown>): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
  });
}

export async function POST(request: Request): Promise<Response> {
  const declaredLength = Number(request.headers.get('content-length') ?? 0);
  if (declaredLength > MAX_BODY_BYTES) return json(413, { ok: false, error: 'payload_too_large' });

  let raw: string;
  try {
    raw = await request.text();
  } catch {
    return json(400, { ok: false, error: 'invalid_body' });
  }
  if (raw.length > MAX_BODY_BYTES) return json(413, { ok: false, error: 'payload_too_large' });

  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return json(400, { ok: false, error: 'invalid_json' });
  }

  const outcome = validateContact(body);
  if (!outcome.ok) return json(400, { ok: false, error: 'validation', errors: outcome.errors });

  // Robot détecté : on répond comme un succès pour ne pas l'aider, sans rien envoyer.
  if (outcome.spam) return json(200, { ok: true });

  const apiKey = process.env.RESEND_API_KEY;
  const to = process.env.CONTACT_TO_EMAIL;
  const from = process.env.CONTACT_FROM_EMAIL;
  if (!apiKey || !to || !from) {
    console.error('[contact] Configuration e-mail absente (RESEND_API_KEY, CONTACT_TO_EMAIL ou CONTACT_FROM_EMAIL).');
    return json(503, { ok: false, error: 'not_configured' });
  }

  const { subject, text } = buildEmail(outcome.data);
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({
        from,
        to: to.split(',').map((address) => address.trim()).filter(Boolean),
        reply_to: outcome.data.email,
        subject,
        text,
      }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.error(`[contact] Resend a refusé l'envoi (HTTP ${res.status}).`);
      return json(502, { ok: false, error: 'delivery_failed' });
    }
  } catch (error) {
    console.error('[contact] Envoi impossible :', error instanceof Error ? error.name : 'erreur inconnue');
    return json(502, { ok: false, error: 'delivery_failed' });
  }

  return json(200, { ok: true });
}

export function GET(): Response {
  return json(405, { ok: false, error: 'method_not_allowed' });
}

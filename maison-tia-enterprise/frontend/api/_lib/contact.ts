/**
 * Validation et préparation d'une demande de contact, côté serveur.
 * Aucune donnée venant du navigateur n'est considérée comme sûre.
 */

export const SERVICES = [
  'Or & Diamant de Laboratoire',
  'Argent 925 & Beldi',
  'Création Haute-Joaillerie Sur-Mesure',
  'Conseil & Essayage Général',
] as const;

export const MAX_BODY_BYTES = 10_000;
export const MIN_FILL_MS = 3_000;

export interface ContactRequest {
  name: string;
  email: string;
  phone?: string;
  service: (typeof SERVICES)[number];
  message: string;
}

export type ParseResult =
  | { ok: true; data: ContactRequest }
  | { ok: false; reason: 'invalid' | 'spam'; errors?: Record<string, string> };

const EMAIL = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;
const PHONE = /^[+0-9\s().-]{6,30}$/;

/** Retire les caractères de contrôle (sauf retours à la ligne dans le message) et espaces superflus. */
function clean(value: unknown, keepNewlines = false): string {
  if (typeof value !== 'string') return '';
  const pattern = keepNewlines ? /[\u0000-\u0009\u000B-\u001F\u007F]/g : /[\u0000-\u001F\u007F]/g;
  return value.replace(pattern, '').trim();
}

export function parseContactRequest(body: unknown, now = Date.now()): ParseResult {
  if (!body || typeof body !== 'object') return { ok: false, reason: 'invalid' };
  const raw = body as Record<string, unknown>;

  // Pièges à robots : champ caché rempli, ou formulaire envoyé trop vite.
  if (clean(raw.website) !== '') return { ok: false, reason: 'spam' };
  const startedAt = typeof raw.startedAt === 'number' ? raw.startedAt : NaN;
  if (!Number.isFinite(startedAt) || now - startedAt < MIN_FILL_MS) return { ok: false, reason: 'spam' };

  const name = clean(raw.name);
  const email = clean(raw.email).toLowerCase();
  const phone = clean(raw.phone);
  const message = clean(raw.message, true);
  const service = clean(raw.service);

  const errors: Record<string, string> = {};
  if (name.length < 2 || name.length > 100) errors.name = 'Nom invalide.';
  if (email.length > 150 || !EMAIL.test(email)) errors.email = 'Adresse e-mail invalide.';
  if (phone && !PHONE.test(phone)) errors.phone = 'Téléphone invalide.';
  if (message.length < 10 || message.length > 3000) errors.message = 'Message invalide.';
  if (!(SERVICES as readonly string[]).includes(service)) errors.service = 'Prestation invalide.';

  if (Object.keys(errors).length > 0) return { ok: false, reason: 'invalid', errors };

  return {
    ok: true,
    data: { name, email, phone: phone || undefined, service: service as ContactRequest['service'], message },
  };
}

/** Corps de l'e-mail envoyé à la boutique, en texte brut uniquement (jamais de HTML). */
export function formatEmailText(req: ContactRequest): string {
  return [
    'Nouvelle demande de consultation reçue depuis maisontia.com',
    '',
    `Nom : ${req.name}`,
    `E-mail : ${req.email}`,
    `Téléphone : ${req.phone ?? '(non renseigné)'}`,
    `Prestation : ${req.service}`,
    '',
    'Message :',
    req.message,
  ].join('\n');
}

/** Limite de débit en mémoire, par instance : un premier filet, pas une garantie. */
const hits = new Map<string, number[]>();
export function isRateLimited(key: string, now = Date.now(), max = 5, windowMs = 10 * 60_000): boolean {
  const recent = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (recent.length >= max) {
    hits.set(key, recent);
    return true;
  }
  recent.push(now);
  hits.set(key, recent);
  if (hits.size > 5_000) hits.clear();
  return false;
}

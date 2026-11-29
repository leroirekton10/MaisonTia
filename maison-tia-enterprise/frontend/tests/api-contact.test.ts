// Tests de la fonction /api/contact — lancés avec `npm run test:api` (node --test, sans dépendance).
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { POST, GET, validateContact } from '../api/contact.ts';

const ENV_KEYS = ['RESEND_API_KEY', 'CONTACT_TO_EMAIL', 'CONTACT_FROM_EMAIL'] as const;
const realFetch = globalThis.fetch;
let sent: Array<{ url: string; body: any; headers: any }> = [];

function validBody(overrides: Record<string, unknown> = {}) {
  return {
    name: 'Camille Test',
    email: 'Camille@Example.com',
    phone: '+33 6 00 00 00 00',
    service: 'Argent 925 & Beldi',
    message: 'Je souhaite une manchette gravée sur-mesure.',
    website: '',
    startedAt: Date.now() - 10_000,
    ...overrides,
  };
}

function post(body: unknown) {
  return POST(
    new Request('http://localhost/api/contact', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

function mockResend(status: number) {
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, body: JSON.parse(String(init.body)), headers: init.headers });
    return new Response('{}', { status });
  }) as typeof fetch;
}

beforeEach(() => {
  sent = [];
  process.env.RESEND_API_KEY = 'test-key';
  process.env.CONTACT_TO_EMAIL = 'concierge@example.com, atelier@example.com';
  process.env.CONTACT_FROM_EMAIL = 'Maison Tia <noreply@example.com>';
});

afterEach(() => {
  globalThis.fetch = realFetch;
  for (const key of ENV_KEYS) delete process.env[key];
});

test('envoie la demande complète, téléphone compris, et répond 200', async () => {
  mockResend(200);
  const res = await post(validBody());
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { ok: true });
  assert.equal(sent.length, 1);
  assert.equal(sent[0].url, 'https://api.resend.com/emails');
  assert.deepEqual(sent[0].body.to, ['concierge@example.com', 'atelier@example.com']);
  assert.equal(sent[0].body.reply_to, 'camille@example.com');
  assert.match(sent[0].body.text, /Téléphone \/ WhatsApp : \+33 6 00 00 00 00/);
  assert.match(sent[0].body.text, /Axe de création : Argent 925 & Beldi/);
});

test('refuse une demande invalide avec les erreurs par champ', async () => {
  mockResend(200);
  const res = await post(validBody({ name: 'A', email: 'pas-un-email', message: 'court' }));
  assert.equal(res.status, 400);
  const payload = await res.json();
  assert.deepEqual(Object.keys(payload.errors).sort(), ['email', 'message', 'name']);
  assert.equal(sent.length, 0);
});

test('JSON illisible : 400', async () => {
  const res = await post('{pas du json');
  assert.equal(res.status, 400);
});

test('corps trop gros : 413', async () => {
  const res = await post(validBody({ message: 'x'.repeat(20_000) }));
  assert.equal(res.status, 413);
});

test('champ piège rempli : faux succès, aucun envoi', async () => {
  mockResend(200);
  const res = await post(validBody({ website: 'http://spam.example' }));
  assert.equal(res.status, 200);
  assert.equal(sent.length, 0);
});

test('formulaire rempli trop vite : faux succès, aucun envoi', async () => {
  mockResend(200);
  const res = await post(validBody({ startedAt: Date.now() - 500 }));
  assert.equal(res.status, 200);
  assert.equal(sent.length, 0);
});

test('configuration e-mail absente : 503, jamais de succès', async () => {
  delete process.env.RESEND_API_KEY;
  const res = await post(validBody());
  assert.equal(res.status, 503);
});

test('Resend en échec : 502, jamais de succès', async () => {
  mockResend(500);
  const res = await post(validBody());
  assert.equal(res.status, 502);
});

test('service inconnu remplacé par le service par défaut, caractères de contrôle retirés', () => {
  const outcome = validateContact(validBody({ service: 'Autre', name: 'Camille\r\nBcc: x@y.z' }));
  assert.equal(outcome.ok, true);
  if (outcome.ok) {
    assert.equal(outcome.data.service, 'Conseil & Essayage Général');
    assert.doesNotMatch(outcome.data.name, /[\r\n]/);
  }
});

test('GET : 405', () => {
  assert.equal(GET().status, 405);
});

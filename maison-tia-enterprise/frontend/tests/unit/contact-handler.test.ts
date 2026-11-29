import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST } from '../../api/contact';

const body = (over: Record<string, unknown> = {}) =>
  JSON.stringify({
    name: 'Camille Martin',
    email: 'camille@example.com',
    service: 'Argent 925 & Beldi',
    message: 'Je souhaite une manchette gravée.',
    website: '',
    startedAt: Date.now() - 10_000,
    ...over,
  });

let ipCounter = 0;
const req = (b: string, type = 'application/json') =>
  new Request('https://example.test/api/contact', {
    method: 'POST',
    headers: { 'content-type': type, 'x-real-ip': `10.0.0.${++ipCounter}` },
    body: b,
  });

describe('POST /api/contact', () => {
  const realFetch = globalThis.fetch;
  beforeEach(() => {
    process.env.RESEND_API_KEY = 'test-key';
    process.env.CONTACT_TO_EMAIL = 'boutique@example.test';
    process.env.CONTACT_FROM_EMAIL = 'site@example.test';
  });
  afterEach(() => {
    globalThis.fetch = realFetch;
    vi.restoreAllMocks();
  });

  it('envoie l’e-mail et répond 200', async () => {
    const mock = vi.fn(async () => new Response('{}', { status: 200 }));
    globalThis.fetch = mock as unknown as typeof fetch;
    const res = await POST(req(body()));
    expect(res.status).toBe(200);
    const sent = JSON.parse((mock.mock.calls[0] as unknown as [string, RequestInit])[1].body as string);
    expect(sent.to).toEqual(['boutique@example.test']);
    expect(sent.reply_to).toBe('camille@example.com');
    expect(sent.html).toBeUndefined();
  });

  it('répond 502 si le fournisseur refuse, sans succès', async () => {
    globalThis.fetch = vi.fn(async () => new Response('{}', { status: 500 })) as unknown as typeof fetch;
    expect((await POST(req(body()))).status).toBe(502);
  });

  it('répond 503 si la configuration manque', async () => {
    delete process.env.RESEND_API_KEY;
    expect((await POST(req(body()))).status).toBe(503);
  });

  it('refuse un autre type de contenu, un JSON invalide et un corps trop gros', async () => {
    expect((await POST(req(body(), 'text/plain'))).status).toBe(415);
    expect((await POST(req('{pas du json'))).status).toBe(400);
    expect((await POST(req(body({ message: 'x'.repeat(20_000) })))).status).toBe(413);
  });

  it('refuse le spam sans appeler le fournisseur', async () => {
    const mock = vi.fn();
    globalThis.fetch = mock as unknown as typeof fetch;
    expect((await POST(req(body({ website: 'spam' })))).status).toBe(400);
    expect(mock).not.toHaveBeenCalled();
  });
});

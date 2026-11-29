import { describe, expect, it } from 'vitest';
import { formatEmailText, isRateLimited, parseContactRequest } from '../../api/_lib/contact';

const NOW = 1_800_000_000_000;
const valid = {
  name: 'Camille Martin',
  email: 'Camille@Example.com',
  phone: '+33 6 12 34 56 78',
  service: 'Or & Diamant de Laboratoire',
  message: 'Je souhaite une bague sur-mesure.',
  website: '',
  startedAt: NOW - 10_000,
};

describe('parseContactRequest', () => {
  it('accepte une demande valide et normalise l’e-mail', () => {
    const r = parseContactRequest(valid, NOW);
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.data.email).toBe('camille@example.com');
  });

  it('rejette le champ piège rempli comme spam', () => {
    expect(parseContactRequest({ ...valid, website: 'http://spam' }, NOW)).toMatchObject({ ok: false, reason: 'spam' });
  });

  it('rejette un envoi trop rapide ou sans horodatage', () => {
    expect(parseContactRequest({ ...valid, startedAt: NOW - 500 }, NOW)).toMatchObject({ ok: false, reason: 'spam' });
    expect(parseContactRequest({ ...valid, startedAt: undefined }, NOW)).toMatchObject({ ok: false, reason: 'spam' });
  });

  it('rejette une prestation hors liste', () => {
    const r = parseContactRequest({ ...valid, service: '<script>' }, NOW);
    expect(r).toMatchObject({ ok: false, reason: 'invalid' });
  });

  it('rejette un e-mail avec retour à la ligne (injection d’en-tête)', () => {
    const r = parseContactRequest({ ...valid, email: 'a@b.com\nBcc: x@y.com' }, NOW);
    expect(r.ok).toBe(false);
  });

  it('rejette des types inattendus', () => {
    expect(parseContactRequest(null, NOW).ok).toBe(false);
    expect(parseContactRequest({ ...valid, name: { $gt: '' } }, NOW).ok).toBe(false);
  });

  it('garde le téléphone', () => {
    const r = parseContactRequest(valid, NOW);
    expect(r.ok && r.data.phone).toBe('+33 6 12 34 56 78');
  });
});

describe('formatEmailText', () => {
  it('produit du texte brut contenant toutes les informations', () => {
    const r = parseContactRequest(valid, NOW);
    if (!r.ok) throw new Error('attendu valide');
    const text = formatEmailText(r.data);
    expect(text).toContain('Camille Martin');
    expect(text).toContain('+33 6 12 34 56 78');
    expect(text).toContain('Je souhaite une bague sur-mesure.');
  });
});

describe('isRateLimited', () => {
  it('bloque au-delà de 5 envois en 10 minutes pour une même IP', () => {
    const ip = 'test-' + Math.random();
    for (let i = 0; i < 5; i++) expect(isRateLimited(ip, NOW + i)).toBe(false);
    expect(isRateLimited(ip, NOW + 10)).toBe(true);
    expect(isRateLimited(ip, NOW + 11 * 60_000)).toBe(false);
  });
});

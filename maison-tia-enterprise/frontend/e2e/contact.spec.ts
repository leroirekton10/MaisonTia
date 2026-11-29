import { test, expect, type Page } from '@playwright/test';

// Le formulaire ne doit afficher un succès que si /api/contact répond 2xx.
// L'API est simulée avec page.route : aucun e-mail n'est envoyé.

const SUCCESS_TITLE = /Votre Demande nous est Parvenue/i;

async function fillForm(page: Page) {
  await page.goto('/contact');
  await page.getByPlaceholder('Madame, Monsieur...').fill('Camille Test');
  await page.getByPlaceholder('email@domaine.com').fill('camille@example.com');
  await page.getByPlaceholder('+33 6 00 00 00 00').fill('+33 6 12 34 56 78');
  await page.getByRole('combobox').selectOption('Argent 925 & Beldi');
  await page.locator('textarea').fill('Je souhaite une manchette Beldi gravée sur-mesure.');
}

const submit = (page: Page) => page.getByRole('button', { name: /Transmettre la Demande/i }).click();

test('succès seulement quand l’API confirme, téléphone transmis', async ({ page }) => {
  let payload: Record<string, unknown> | undefined;
  await page.route('**/api/contact', async (route) => {
    payload = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });

  await fillForm(page);
  await submit(page);

  await expect(page.getByRole('heading', { name: SUCCESS_TITLE })).toBeVisible();
  expect(payload).toMatchObject({
    name: 'Camille Test',
    email: 'camille@example.com',
    phone: '+33 6 12 34 56 78',
    service: 'Argent 925 & Beldi',
    website: '',
  });
  expect(typeof payload?.startedAt).toBe('number');
});

test('erreur serveur : message d’erreur, pas de faux succès', async ({ page }) => {
  await page.route('**/api/contact', (route) =>
    route.fulfill({ status: 502, contentType: 'application/json', body: '{"ok":false}' }),
  );

  await fillForm(page);
  await submit(page);

  await expect(page.getByRole('alert')).toContainText(/n'a pas pu être transmise/);
  await expect(page.getByRole('heading', { name: SUCCESS_TITLE })).toHaveCount(0);
  // La saisie est conservée pour pouvoir réessayer.
  await expect(page.getByPlaceholder('email@domaine.com')).toHaveValue('camille@example.com');
});

test('API absente (réponse HTML 405 comme sur l’ancien hébergement) : pas de faux succès', async ({ page }) => {
  await page.route('**/api/contact', (route) =>
    route.fulfill({ status: 405, contentType: 'text/html', body: '<!doctype html>' }),
  );

  await fillForm(page);
  await submit(page);

  await expect(page.getByRole('alert')).toBeVisible();
  await expect(page.getByRole('heading', { name: SUCCESS_TITLE })).toHaveCount(0);
});

test('erreurs de validation renvoyées par le serveur affichées sur les champs', async ({ page }) => {
  await page.route('**/api/contact', (route) =>
    route.fulfill({
      status: 400,
      contentType: 'application/json',
      body: JSON.stringify({ ok: false, error: 'validation', errors: { email: 'Adresse refusée par le serveur.' } }),
    }),
  );

  await fillForm(page);
  await submit(page);

  await expect(page.getByText('Adresse refusée par le serveur.')).toBeVisible();
  await expect(page.getByRole('heading', { name: SUCCESS_TITLE })).toHaveCount(0);
});

test('le champ piège anti-robots est invisible et hors du parcours clavier', async ({ page }) => {
  await page.goto('/contact');
  const trap = page.locator('input[name="website"]');
  await expect(trap).toHaveAttribute('tabindex', '-1');
  await expect(trap).not.toBeInViewport();
});

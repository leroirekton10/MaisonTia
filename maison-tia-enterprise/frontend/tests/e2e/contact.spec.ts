import { expect, test, type Page } from '@playwright/test';

async function fillForm(page: Page) {
  await page.goto('/contact');
  await page.getByLabel('Nom Complet *').fill('Camille Martin');
  await page.getByLabel('Email Officiel *').fill('camille@example.com');
  await page.getByLabel('Téléphone / WhatsApp').fill('+33 6 12 34 56 78');
  await page.getByLabel('Votre Projet / Message *').fill('Je souhaite une bague sur-mesure.');
}

test('affiche le succès seulement quand le serveur confirme', async ({ page }) => {
  let sent: Record<string, unknown> | null = null;
  await page.route('**/api/contact', async (route) => {
    sent = route.request().postDataJSON();
    await route.fulfill({ status: 200, contentType: 'application/json', body: '{"ok":true}' });
  });
  await fillForm(page);
  await page.getByRole('button', { name: /Transmettre/ }).click();
  await expect(page.getByText('Votre demande a bien été envoyée')).toBeVisible();
  expect(sent).toMatchObject({ name: 'Camille Martin', phone: '+33 6 12 34 56 78', service: 'Or & Diamant de Laboratoire', website: '' });
});

for (const status of [500, 503, 404]) {
  test(`affiche une erreur et aucun succès si le serveur répond ${status}`, async ({ page }) => {
    await page.route('**/api/contact', (route) =>
      route.fulfill({ status, contentType: 'application/json', body: '{"ok":false}' }),
    );
    await fillForm(page);
    await page.getByRole('button', { name: /Transmettre/ }).click();
    await expect(page.getByRole('alert')).toContainText("n'a pas pu être envoyée");
    await expect(page.getByText('Votre demande a bien été envoyée')).toHaveCount(0);
    const stored = await page.evaluate(() => localStorage.getItem('maison_tia_requests'));
    expect(stored).toBeNull();
  });
}

test('les pages admin redirigent vers l’accueil', async ({ page }) => {
  for (const path of ['/admin', '/login', '/secret-vault-admin']) {
    await page.goto(path);
    await expect(page).toHaveURL(/\/$/);
  }
});

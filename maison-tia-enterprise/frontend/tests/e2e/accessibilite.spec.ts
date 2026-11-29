import AxeBuilder from '@axe-core/playwright';
import { expect, test } from '@playwright/test';

const PAGES = ['/', '/contact', '/collections'];

for (const path of PAGES) {
  test(`aucune violation d'accessibilité grave sur ${path}`, async ({ page }) => {
    test.setTimeout(120_000);
    await page.goto(path);
    await page.waitForLoadState('networkidle');
    const { violations } = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
    const graves = violations
      .filter((v) => v.impact === 'critical' || v.impact === 'serious')
      .map((v) => `${v.id} (${v.nodes.length}) : ${v.help}`);
    expect(graves, graves.join('\n')).toEqual([]);
  });
}

test.describe('mouvement réduit', () => {
  test.use({ reducedMotion: 'reduce' });

  test("la séquence d'images n'est pas téléchargée et la vidéo ne démarre pas seule", async ({ page }) => {
    const frames: string[] = [];
    page.on('request', (r) => {
      if (r.url().includes('/assets/frames/')) frames.push(r.url());
    });
    await page.goto('/');
    await page.mouse.wheel(0, 4000);
    await page.waitForTimeout(1500);
    // Une seule image fixe au plus, au lieu des 100 de la séquence.
    expect(frames.length).toBeLessThanOrEqual(1);
    expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
    await expect(page.getByRole('button', { name: 'Lire la vidéo' })).toBeVisible();
  });
});

test('la vidéo peut être mise en pause', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Mettre la vidéo en pause' }).click();
  expect(await page.locator('video').evaluate((v: HTMLVideoElement) => v.paused)).toBe(true);
  await expect(page.getByRole('button', { name: 'Lire la vidéo' })).toBeVisible();
});

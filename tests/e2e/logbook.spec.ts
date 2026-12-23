import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

test.beforeEach(({ page }) => page.emulateMedia({ reducedMotion: 'reduce' }));

const dialog = (page: Page) => page.getByRole('dialog', { name: 'Cuaderno' });
const saved = (page: Page) => page.evaluate(`JSON.parse(localStorage.getItem('mygym:cuaderno') ?? '{"sets":[]}').sets`) as Promise<{ kg: number; reps: number; at: number }[]>;

test('apuntar: la serie cuenta la barra, se recuerda y se repite en dos toques', async ({ page }) => {
  await page.goto('/#/e/press_banca');
  await page.getByRole('button', { name: 'Apuntar serie' }).first().click();
  const d = dialog(page);
  await expect(d.getByRole('combobox', { name: 'Ejercicio' })).toHaveValue('press_banca');
  await expect(d.getByText('Aún no has apuntado este ejercicio.')).toBeVisible();
  await d.getByRole('textbox', { name: /Peso/ }).fill('62,5');
  await expect(d.getByText('Barra de 20 kg + 21,25 kg por lado')).toBeVisible();
  await d.getByRole('textbox', { name: /Repeticiones/ }).fill('8');
  // Un doble toque no apunta la serie dos veces.
  await d.getByRole('button', { name: 'Apuntar serie' }).dblclick();
  await expect(d.getByRole('button', { name: /62,5 kg, 8 repeticiones/ })).toHaveCount(1);
  await expect(d.getByRole('button', { name: 'Saltar' })).toBeVisible();

  // Cuatro días después: dos toques repiten la serie.
  await page.evaluate(`(() => { const k = 'mygym:cuaderno', b = JSON.parse(localStorage.getItem(k)); b.sets[0].at -= 4 * 864e5; localStorage.setItem(k, JSON.stringify(b)); })()`);
  await page.reload();
  await page.getByRole('button', { name: 'Apuntar serie' }).first().click();
  await expect(d.getByText(/Última vez, hace 4 días: 62,5 × 8/)).toBeVisible();
  await d.getByRole('button', { name: 'Apuntar serie' }).click();
  await expect.poll(async () => (await saved(page)).map((s) => [s.kg, s.reps])).toEqual([[62.5, 8], [62.5, 8]]);
});

test('corregir, borrar y deshacer desde el historial', async ({ page }) => {
  await page.goto('/#/e/dominadas');
  await page.getByRole('button', { name: 'Apuntar serie' }).first().click();
  const d = dialog(page);
  await d.getByRole('textbox', { name: /Peso/ }).fill('10');
  await d.getByRole('button', { name: 'Cambiar lastre / asistencia' }).click();
  await d.getByRole('button', { name: 'Apuntar serie' }).click();
  await d.getByRole('button', { name: 'Historial' }).click();
  await d.getByRole('button', { name: /−10 kg de asistencia/ }).click();
  await expect(d.getByText('Corrigiendo la serie de hoy')).toBeVisible();
  await d.getByRole('textbox', { name: /Repeticiones/ }).fill('5');
  await d.getByRole('button', { name: 'Guardar cambios' }).click();
  expect(await saved(page)).toMatchObject([{ kg: -10, reps: 5 }]);
  await d.getByRole('button', { name: /5 repeticiones/ }).click();
  await d.getByRole('button', { name: 'Borrar serie' }).click();
  expect(await saved(page)).toEqual([]);
  await d.getByRole('button', { name: 'Deshacer' }).click();
  expect(await saved(page)).toMatchObject([{ kg: -10, reps: 5 }]);
});

test('ejercicio propio, y copia que se exporta y se importa en otro dispositivo', async ({ page, browser }) => {
  // Sin la hoja de compartir del móvil: se descarga el archivo.
  await page.addInitScript(`Object.defineProperty(navigator, 'canShare', { value: undefined })`);
  await page.goto('/#/');
  await page.getByRole('button', { name: /^Cuaderno/ }).filter({ visible: true }).first().click();
  const d = dialog(page);
  await d.getByRole('button', { name: 'Apuntar', exact: true }).click();
  await d.getByRole('combobox', { name: 'Ejercicio' }).selectOption({ label: '+ Ejercicio propio…' });
  await d.getByRole('textbox', { name: 'Nombre' }).fill('Sentadilla con barra');
  await d.getByRole('combobox', { name: 'Músculo principal' }).selectOption({ label: 'Cuádriceps' });
  await d.getByRole('button', { name: 'Crear ejercicio' }).click();
  await d.getByRole('textbox', { name: /Peso/ }).fill('100');
  await d.getByRole('button', { name: 'Apuntar serie' }).click();
  await d.getByRole('button', { name: 'Historial' }).click();
  await expect(d.getByText('Sentadilla con barra')).toBeVisible();
  const [download] = await Promise.all([page.waitForEvent('download'), d.getByRole('button', { name: 'Exportar' }).click()]);
  const copy = readFileSync(await download.path());

  const other = await (await browser.newContext({ serviceWorkers: 'block' })).newPage();
  await other.goto('http://localhost:4173/#/');
  await other.getByRole('button', { name: /^Cuaderno/ }).filter({ visible: true }).first().click();
  const input = other.locator('input[type=file]');
  await input.setInputFiles({ name: 'otro.json', mimeType: 'application/json', buffer: Buffer.from('{}') });
  await expect(dialog(other).getByText('no es una copia del cuaderno')).toBeVisible();
  await input.setInputFiles({ name: 'copia.json', mimeType: 'application/json', buffer: copy });
  await expect(dialog(other).getByText('1 serie añadida.')).toBeVisible();
  await expect(dialog(other).getByText('Sentadilla con barra')).toBeVisible();
  await other.context().close();
});

test.describe('sin conexión', () => {
  test.use({ serviceWorkers: 'allow' });
  test('la app abre, muestra la técnica y apunta en modo avión', async ({ page, context }) => {
    const external: string[] = [];
    page.on('request', (r) => /^https?:/.test(r.url()) && !r.url().startsWith('http://localhost') && external.push(r.url()));
    await page.goto('/#/');
    await page.evaluate('navigator.serviceWorker.ready');
    await context.setOffline(true);
    await page.goto('/#/e/jalon');
    await page.reload();
    await expect(page.getByRole('heading', { name: 'Jalón al pecho', level: 1 })).toBeVisible();
    await expect(page.locator('.stage canvas')).toBeVisible();
    // Sala, avatar y fuentes salen de la copia local.
    const local = await page.evaluate(`(async () => {
      const cache = await caches.open((await caches.keys()).find((k) => k.startsWith('mygym-')));
      const urls = (await cache.keys()).map((r) => r.url);
      return ['gym-env', 'data-m', 'data-f', 'ibm-plex-sans', 'three'].every((n) => urls.some((u) => u.includes(n)));
    })()`);
    expect(local).toBe(true);
    await expect.poll(() => page.evaluate(`document.fonts.check('16px "IBM Plex Sans"')`)).toBe(true);
    await page.getByRole('button', { name: 'Apuntar serie' }).first().click();
    await dialog(page).getByRole('button', { name: 'Apuntar serie' }).click();
    await page.reload();
    expect(await saved(page)).toHaveLength(1);
    expect(external).toEqual([]);
  });
});

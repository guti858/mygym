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

test('progreso: la semana, el récord y la evolución cuadran con lo apuntado', async ({ page }) => {
  await page.addInitScript(`(() => {
    const now = Date.now();
    const set = (id, days, kg, reps, exerciseId = 'press_banca', variantId = 'medio') => ({ id, at: now - days * 864e5, exerciseId, variantId, kg, unit: 'total', reps });
    if (!localStorage.getItem('mygym:cuaderno')) localStorage.setItem('mygym:cuaderno', JSON.stringify({ version: 1, exercises: [], sets: [set('a', 21, 70, 8), set('b', 14, 75, 8), set('c', 14, 75, 6), set('d', 0, 60, 10)] }));
  })()`);
  await page.goto('/#/e/press_banca');
  await page.getByRole('button', { name: 'Apuntar serie' }).first().click();
  const d = dialog(page);
  await d.getByRole('textbox', { name: /Peso/ }).fill('80');
  await d.getByRole('textbox', { name: /Repeticiones/ }).fill('5');
  await d.getByRole('button', { name: 'Apuntar serie' }).click();
  await expect(d.getByText('Nuevo récord: 80 × 5')).toBeVisible();
  await d.getByRole('button', { name: 'Progreso' }).click();
  await expect(d.getByText('2 series en 1 día')).toBeVisible();
  await expect(d.getByRole('listitem').filter({ hasText: 'Pecho' })).toContainText('2 series');
  await expect(d.getByRole('listitem').filter({ hasText: 'Brazo' })).toContainText('2 de apoyo');
  // La gráfica se recorre con las flechas: penúltima sesión, hace 14 días.
  await d.getByRole('group', { name: /Mejor serie: 3 sesiones/ }).press('ArrowLeft');
  await expect(d.locator('.chart__read')).toContainText('75 × 8');
  await d.getByRole('button', { name: 'Repeticiones totales' }).click();
  await d.getByRole('group', { name: /Repeticiones totales: 3 sesiones/ }).press('ArrowLeft');
  await expect(d.locator('.chart__read')).toContainText('14 repeticiones');
  await d.getByRole('button', { name: 'Semana anterior' }).click();
  await expect(d.getByText('Semana pasada')).toBeVisible();
});

test('retos: se completan al apuntar, dan monedas y se pueden ocultar', async ({ page }) => {
  // Miércoles: con lunes y martes hechos, la serie de hoy completa «Entrena 3 días».
  await page.clock.install({ time: new Date(2026, 11, 23, 18) });
  await page.addInitScript(`(() => {
    const set = (id, day) => ({ id, at: new Date(2026, 11, day, 18).getTime(), exerciseId: 'press_banca', variantId: 'medio', kg: 60, unit: 'total', reps: 8 });
    // Cuaderno anterior a los retos: sin «reviews».
    if (!localStorage.getItem('mygym:cuaderno')) localStorage.setItem('mygym:cuaderno', JSON.stringify({ version: 1, exercises: [], sets: [set('a', 21), set('b', 22)] }));
  })()`);
  await page.goto('/#/e/press_banca');
  await expect(page.locator('.stage canvas')).toBeVisible();
  // 20 segundos mirando la estación cuentan como repaso de la técnica.
  await page.clock.runFor(21_000);
  await expect.poll(() => page.evaluate(`JSON.parse(localStorage.getItem('mygym:cuaderno')).reviews?.map((r) => r.stationId)`)).toEqual(['press_banca']);
  await page.getByRole('button', { name: 'Apuntar serie' }).first().click();
  const d = dialog(page);
  await d.getByRole('button', { name: 'Apuntar serie' }).click();
  await expect(d.getByText('Reto completado: Entrena 3 días')).toBeVisible();
  await d.getByRole('button', { name: 'Retos' }).click();
  await expect(d.getByRole('listitem').filter({ hasText: 'Entrena 3 días' })).toContainText('+40 ganadas');
  await expect(d.getByRole('listitem').filter({ hasText: 'Entrena 10 días' })).toContainText('3 de 10');
  // 3 días × (50 + 10) + 10 del repaso.
  await expect(d.getByText('190 / 300 XP')).toBeVisible();
  await d.getByRole('button', { name: 'Ocultar retos y recompensas' }).click();
  await expect(d.getByRole('button', { name: 'Retos', exact: true })).toHaveCount(0);
  await d.getByRole('button', { name: 'Mostrar retos y recompensas' }).click();
  await expect(d.getByRole('button', { name: 'Retos', exact: true })).toBeVisible();
});

test('mi gimnasio: se prueba un acabado, se compra con monedas y se queda puesto', async ({ page }) => {
  await page.clock.install({ time: new Date(2026, 11, 23, 18, 30) });
  await page.addInitScript(`(() => {
    const set = (day) => ({ id: 's' + day, at: new Date(2026, 11, day, 18).getTime(), exerciseId: 'press_banca', variantId: 'medio', kg: 60, unit: 'total', reps: 8 });
    // Tres semanas de tres días: 3 × 40 monedas, más los retos que toquen.
    if (!localStorage.getItem('mygym:cuaderno')) localStorage.setItem('mygym:cuaderno', JSON.stringify({ version: 1, exercises: [], sets: [7, 8, 9, 14, 15, 16, 21, 22, 23].map(set) }));
  })()`);
  await page.goto('/');
  await page.getByRole('button', { name: 'Cuaderno' }).first().click();
  await dialog(page).getByRole('button', { name: 'Retos', exact: true }).click();
  await dialog(page).getByRole('button', { name: 'Personalizar mi gimnasio' }).click();
  const shop = page.getByRole('region', { name: 'Mi gimnasio' });
  const coins = async () => Number(await shop.locator('.gym__coins strong').innerText());
  const before = await coins();
  expect(before).toBeGreaterThanOrEqual(120);
  // Probarlo no lo compra.
  await shop.getByRole('group', { name: 'Paredes' }).getByRole('button', { name: /Arena/ }).click();
  expect(await coins()).toBe(before);
  await shop.getByRole('button', { name: 'Comprar por 80' }).click();
  await expect.poll(coins).toBe(before - 80);
  await expect(shop.getByRole('group', { name: 'Paredes' }).getByRole('button', { name: 'Arena', exact: true })).toHaveAttribute('aria-pressed', 'true');
  // Uno que no alcanza se puede ver, pero no comprar.
  await shop.getByRole('group', { name: 'Estructura' }).getByRole('button', { name: /Dorada/ }).click();
  await expect(shop.getByRole('button', { name: 'Comprar por 300' })).toBeDisabled();
  await shop.getByRole('button', { name: 'Listo' }).click();
  await expect(shop).toHaveCount(0);
  expect(await page.evaluate(`JSON.parse(localStorage.getItem('mygym:cuaderno')).finishes`)).toEqual({ pared: 'pared-arena' });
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

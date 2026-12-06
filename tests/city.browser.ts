import { expect, test, type Page } from '@playwright/test';

async function loadCity(page: Page, mode = '3d') {
  const failures: string[] = [];
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('console', (entry) => { if (entry.type() === 'error') failures.push(entry.text()); });
  page.on('response', (response) => { if (response.status() >= 400) failures.push(`${response.status()} ${response.url()}`); });
  page.on('requestfailed', (request) => failures.push(`${request.failure()?.errorText} ${request.url()}`));
  const response = await page.goto('/');
  expect(response?.status()).toBe(200);
  const stage = page.locator('#stage');
  await expect(stage).toHaveAttribute('data-renderer', mode);
  await expect(page.locator('#city')).toHaveAttribute('data-frame', /[0-9]+/);
  return { stage, failures };
}

test('desktop camera, navigation, clock and weather use live simulation state', async ({ page }, testInfo) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  const { stage, failures } = await loadCity(page);
  await expect(page.getByRole('heading', { level: 1 })).toContainText('NEON');
  await expect(stage).toHaveAttribute('data-weather', 'rain');
  if (process.env.NEON_CAPTURE) await page.screenshot({ path: testInfo.outputPath('desktop-rain.png') });
  const oldCamera = await stage.getAttribute('data-camera');
  await page.mouse.move(610, 356);
  await page.mouse.down();
  await page.mouse.move(730, 377, { steps: 2 });
  await page.mouse.up();
  await expect(stage).not.toHaveAttribute('data-camera', oldCamera!);
  await page.getByRole('button', { name: '拉近镜头' }).click();
  await expect.poll(async () => Number((await stage.getAttribute('data-camera'))!.split(',')[2])).toBeLessThan(475);
  await page.getByRole('button', { name: /零号港湾/ }).click();
  await expect(stage).toHaveAttribute('data-mode', 'district');
  await expect(page.locator('#inspection')).toContainText('滨水');
  const map = page.locator('#map-button');
  await map.click({ position: { x: 30, y: 36 } });
  await expect(page.locator('#inspection')).toBeHidden();

  await page.getByRole('button', { name: '车辆', exact: true }).click();
  await page.locator('#vehicle-select').selectOption('19');
  await page.getByRole('button', { name: '跟随车辆' }).click();
  await expect(stage).toHaveAttribute('data-mode', 'follow');
  await expect(page.locator('#inspection')).toContainText('NC-020');
  await page.getByRole('button', { name: '自动巡航' }).click();
  await expect(stage).toHaveAttribute('data-mode', 'roam');
  await page.getByRole('button', { name: '返回全景', exact: true }).click();
  await expect(stage).toHaveAttribute('data-mode', 'city');
  await page.getByRole('button', { name: '4×' }).click();
  await expect(stage).toHaveAttribute('data-speed', '4');

  await page.getByRole('button', { name: '暂停模拟' }).click();
  const elapsed = await stage.getAttribute('data-elapsed');
  await page.waitForTimeout(365);
  await expect(stage).toHaveAttribute('data-elapsed', elapsed!);
  const clock = page.getByRole('slider', { name: '调整城市时间' });
  await clock.focus();
  await clock.press('Home');
  await expect(page.locator('#city-clock')).toHaveText('00:00');
  await clock.evaluate((input: HTMLInputElement) => {
    input.value = '720';
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  await expect(page.locator('#city-clock')).toHaveText('12:00');
  await page.getByRole('button', { name: '晴朗' }).click();
  await expect(stage).toHaveAttribute('data-rain', '0.000');
  if (process.env.NEON_CAPTURE) await page.screenshot({ path: testInfo.outputPath('desktop-day.png') });
  await page.getByRole('button', { name: '薄雾' }).click();
  await expect(stage).toHaveAttribute('data-weather', 'fog');
  if (process.env.NEON_CAPTURE) await page.screenshot({ path: testInfo.outputPath('desktop-fog.png') });
  await page.getByRole('button', { name: '自动', exact: true }).click();
  await expect(page.locator('#weather-status')).toContainText('自动天气');
  await page.getByRole('button', { name: '恢复模拟' }).click();
  await expect.poll(async () => Number(await stage.getAttribute('data-elapsed'))).toBeGreaterThan(Number(elapsed) + 0.3);

  await page.getByRole('button', { name: '操作指南' }).click();
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.getByRole('dialog')).toBeHidden();
  await expect(page.getByRole('button', { name: '操作指南' })).toBeFocused();
  expect(failures).toEqual([]);
});

test.describe('touch layout', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

  test('portrait and landscape expose working gesture, navigation and control surfaces', async ({ page }, testInfo) => {
    const { stage, failures } = await loadCity(page);
    expect(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth)).toBe(true);
    if (process.env.NEON_CAPTURE) await page.screenshot({ path: testInfo.outputPath('mobile-rain.png') });
    const first = Number((await stage.getAttribute('data-camera'))!.split(',')[2]);
    const cdp = await page.context().newCDPSession(page);
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchStart', touchPoints: [{ x: 115, y: 386, id: 1 }, { x: 208, y: 386, id: 2 }],
    });
    await cdp.send('Input.dispatchTouchEvent', {
      type: 'touchMove', touchPoints: [{ x: 87, y: 386, id: 1 }, { x: 254, y: 386, id: 2 }],
    });
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    await expect.poll(async () => Number((await stage.getAttribute('data-camera'))!.split(',')[2])).toBeLessThan(first * 0.84);

    await page.getByRole('button', { name: '城市导航', exact: true }).tap();
    await expect(page.getByRole('button', { name: '城市导航', exact: true })).toHaveAttribute('aria-expanded', 'true');
    await page.getByRole('button', { name: /铸造区/ }).tap();
    await expect(stage).toHaveAttribute('data-mode', 'district');
    await expect(page.getByRole('button', { name: '城市导航', exact: true })).toHaveAttribute('aria-expanded', 'false');
    await page.getByRole('button', { name: '展开或收起控制台' }).tap();
    await page.getByRole('button', { name: '暂停模拟' }).tap();
    await page.getByRole('slider', { name: '调整城市时间' }).evaluate((input: HTMLInputElement) => {
      input.value = '720';
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.getByRole('button', { name: '晴朗' }).tap();
    if (process.env.NEON_CAPTURE) await page.screenshot({ path: testInfo.outputPath('mobile-day.png'), fullPage: true });
    await page.getByRole('button', { name: '薄雾' }).tap();
    await expect(stage).toHaveAttribute('data-weather', 'fog');
    if (process.env.NEON_CAPTURE) await page.screenshot({ path: testInfo.outputPath('mobile-fog.png'), fullPage: true });
    await page.setViewportSize({ width: 844, height: 390 });
    expect(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth)).toBe(true);
    await page.getByRole('button', { name: '城市导航', exact: true }).tap();
    await expect(page.getByRole('button', { name: '车辆', exact: true })).toBeVisible();
    expect(failures).toEqual([]);
  });
});

test('the 2D fallback retains vehicle navigation and simulation controls', async ({ page }) => {
  await page.addInitScript(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (this: HTMLCanvasElement, context: string, ...options: unknown[]) {
      return context === 'webgl2' ? null : Reflect.apply(original, this, [context, ...options]);
    } as typeof original;
  });
  const { stage, failures } = await loadCity(page, '2d');
  await expect(page.getByText('2D CITY MAP')).toBeVisible();
  await page.getByRole('button', { name: '车辆', exact: true }).click();
  await page.getByRole('button', { name: '跟随车辆' }).click();
  await expect(stage).toHaveAttribute('data-mode', 'follow');
  await page.getByRole('button', { name: '降雨' }).click();
  await expect(stage).toHaveAttribute('data-weather', 'rain');
  expect(failures).toEqual([]);
});

test('the city keeps rendering and simulating through a 60-second browser run', async ({ page }) => {
  test.skip(process.env.NEON_SOAK !== '1', 'Enable the 60-second run with NEON_SOAK=1.');
  await page.setViewportSize({ width: 1280, height: 800 });
  const { stage, failures } = await loadCity(page);
  await page.getByRole('button', { name: '2×' }).click();
  const start = Number(await stage.getAttribute('data-elapsed'));
  const frame = Number(await page.locator('#city').getAttribute('data-frame'));
  await page.waitForTimeout(60_000);
  expect(Number(await stage.getAttribute('data-elapsed'))).toBeGreaterThan(start + 30);
  expect(Number(await page.locator('#city').getAttribute('data-frame'))).toBeGreaterThan(frame + 120);
  await page.getByRole('button', { name: '自动巡航' }).click();
  await expect(stage).toHaveAttribute('data-mode', 'roam');
  expect(failures).toEqual([]);
});

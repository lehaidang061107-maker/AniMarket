const { chromium } = require(process.env.PLAYWRIGHT_MODULE || 'playwright');
const assert = require('node:assert/strict');
(async () => {
  const browser = await chromium.launch({ channel:process.env.BROWSER_CHANNEL || 'chrome', headless:true });
  try {
    const page = await browser.newPage({ viewport:{width:1280,height:900}, colorScheme:'light' });
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(process.env.BASE_URL || 'http://127.0.0.1:5173');
    await page.waitForSelector('.product-card');
    const theme = () => page.locator('html').getAttribute('data-theme');
    const choose = async mode => {
      await page.locator('#theme-picker summary').click();
      await page.locator(`button[data-theme-mode="${mode}"]`).click();
    };
    assert.equal(await theme(), 'light');
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    await choose('light');
    await page.reload();
    await page.waitForSelector('.product-card');
    assert.equal(await theme(), 'light');
    await choose('dark');
    await page.emulateMedia({colorScheme:'light'});
    assert.equal(await theme(), 'dark');
    await choose('system');
    assert.equal(await theme(), 'light');
    await page.emulateMedia({colorScheme:'dark'});
    await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
    for (const mode of ['light','dark']) {
      await choose(mode);
      for (const width of [320,390,768,1280]) {
        await page.setViewportSize({width,height:900});
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, `${mode} overflow ${width}`);
        await page.locator('#theme-picker summary').click();
        assert.equal(await page.locator('.theme-menu').evaluate(element => {
          const rect = element.getBoundingClientRect();
          return rect.left >= 0 && rect.right <= innerWidth;
        }), true, `theme menu overflow ${width}`);
        await page.locator(`button[data-theme-mode="${mode}"]`).click();
      }
    }
    for (const [category,count] of [['merch',4],['cosplay',4],['figure',7]]) {
      await page.locator(`.discovery-${category}`).click();
      assert.equal(await page.locator(`[data-category="${category}"]`).getAttribute('aria-pressed'), 'true');
      assert.equal(await page.locator('.product-card').count(), count);
    }
    assert.deepEqual(errors, []);
    console.log('PASS: category navigation, theme selection/persistence, automatic system changes, manual override, both themes at 4 viewport sizes.');
  } finally { await browser.close(); }
})().catch(error => { console.error(error); process.exitCode = 1; });

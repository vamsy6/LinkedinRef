const { chromium } = require('playwright');
require('dotenv').config();

const totalPages   = Math.max(1, parseInt(process.argv[2]) || 1);
const noteMessage  = process.argv[3] || 'Hi, how are you doing?';
const keywords     = process.argv[4] || 'Asana';
const connection   = process.argv[5] || ''; // '1st', '2nd', '3rd+', or ''
const locationFilter  = process.argv[6] || ''; // e.g. "United States"
const companyFilter   = process.argv[7] || ''; // e.g. "Google"

// ── Human-like helpers ─────────────────────────────────────────────────────
const rand  = (min, max) => Math.floor(Math.random() * (max - min + 1)) + min;
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const humanPause = async (min, max, label = '') => {
  const ms = rand(min, max);
  if (label) log(`INFO: Pausing ${(ms/1000).toFixed(1)}s ${label}`);
  await sleep(ms);
};
const humanType = async (page, selector, text) => {
  await page.click(selector);
  await sleep(rand(200, 500));
  for (const char of text) {
    await page.type(selector, char, { delay: rand(40, 130) });
    if (Math.random() < 0.05) await sleep(rand(300, 700));
  }
};
const humanScroll = async (page) => {
  const scrolls = rand(1, 3);
  for (let i = 0; i < scrolls; i++) {
    await page.mouse.wheel(0, rand(80, 300));
    await sleep(rand(300, 800));
  }
};
const humanClick = async (page, locator) => {
  const box = await locator.boundingBox();
  if (box) {
    await page.mouse.move(
      box.x + rand(4, Math.max(5, box.width - 4)),
      box.y + rand(4, Math.max(5, box.height - 4)),
      { steps: rand(8, 20) }
    );
    await sleep(rand(80, 250));
  }
  await locator.click();
};

function log(msg) { console.log(msg); }

// ── Wait for search results to appear (selector-agnostic) ─────────────────
// LinkedIn frequently renames their CSS classes and data-view-name attributes.
// Instead of relying on a single brittle selector, we try several in order.
const waitForResults = async (page) => {
  const selectors = [
    'a[aria-label^="Invite"]',                 // connect buttons present = results loaded
    '[data-view-name="people-search-result"]', // old attribute (may still work)
    '.reusable-search__result-container',      // older class
    'li.reusable-search__result-container',
    '[class*="search-result"]',                // partial class match
    'main ul li',                              // very generic fallback
  ];
  for (const sel of selectors) {
    try {
      await page.waitForSelector(sel, { timeout: 8000 });
      log(`INFO: Results detected via selector: ${sel}`);
      return true;
    } catch (_) {}
  }
  log('WARN: Could not confirm results loaded via selector — continuing anyway');
  return false;
};

// ── Apply a filter dropdown (Location or Current Company) ──────────────────
const applyDropdownFilter = async (page, ariaLabel, value) => {
  if (!value) return;
  log(`INFO: Applying filter "${ariaLabel}" = "${value}"`);

  const filterBtn = page.locator(`[aria-label="Filter by ${ariaLabel}"]`).first();
  if (!await filterBtn.isVisible().catch(() => false)) {
    log(`WARN: Filter button "${ariaLabel}" not found`);
    return;
  }
  await humanClick(page, filterBtn);
  await humanPause(1200, 2000, 'waiting for dropdown to open');

  const dropdown = page.locator('[popover="manual"]').first();
  await dropdown.waitFor({ state: 'visible', timeout: 8000 }).catch(() => {});

  // Options are role="checkbox" divs with a <p> containing the label text
  const preloadedOptions = dropdown.locator('[role="checkbox"]');
  const preloadedCount = await preloadedOptions.count();
  let matched = false;

  for (let i = 0; i < preloadedCount; i++) {
    const optText = await preloadedOptions.nth(i).textContent().catch(() => '');
    if (optText.toLowerCase().includes(value.toLowerCase())) {
      await humanClick(page, preloadedOptions.nth(i));
      log(`INFO: Selected pre-loaded option "${optText.trim()}"`);
      matched = true;
      break;
    }
  }

  if (!matched) {
    const input = dropdown.locator('[data-testid="typeahead-input"]').first();
    if (!await input.isVisible().catch(() => false)) {
      log(`WARN: Typeahead input not found — skipping filter`);
      await page.keyboard.press('Escape');
      return;
    }

    await input.click();
    await sleep(rand(300, 600));
    await input.fill('');
    await sleep(rand(200, 400));

    for (const char of value) {
      await input.type(char, { delay: rand(60, 140) });
      if (Math.random() < 0.05) await sleep(rand(200, 500));
    }
    await humanPause(1500, 2500, 'waiting for typeahead suggestions');

    const typedOptions = dropdown.locator('[role="checkbox"]');
    const typedCount = await typedOptions.count();

    if (typedCount > 0) {
      for (let i = 0; i < typedCount; i++) {
        const optText = await typedOptions.nth(i).textContent().catch(() => '');
        if (optText.toLowerCase().includes(value.toLowerCase())) {
          await humanClick(page, typedOptions.nth(i));
          log(`INFO: Selected typed option "${optText.trim()}"`);
          matched = true;
          break;
        }
      }
      if (!matched) {
        const firstText = await typedOptions.first().textContent().catch(() => '');
        await humanClick(page, typedOptions.first());
        log(`INFO: Selected first option "${firstText.trim()}" (no exact match)`);
        matched = true;
      }
    } else {
      log(`WARN: No suggestions for "${value}" — skipping filter`);
      await page.keyboard.press('Escape');
      return;
    }
  }

  await humanPause(400, 800);

  // "Show results" is an <a> tag in LinkedIn's current markup
  const showResults = dropdown.locator('a:has-text("Show results")').first();
  if (await showResults.isVisible().catch(() => false)) {
    await humanClick(page, showResults);
    await humanPause(2500, 4000, 'loading filtered results');
    log(`INFO: Filter "${ariaLabel}" applied successfully`);
  } else {
    const fallbackBtn = page.locator('button:has-text("Show results")').first();
    if (await fallbackBtn.isVisible().catch(() => false)) {
      await humanClick(page, fallbackBtn);
      await humanPause(2500, 4000, 'loading filtered results');
      log(`INFO: Filter "${ariaLabel}" applied (fallback button)`);
    } else {
      log(`WARN: "Show results" not found — filter may not have been applied`);
    }
  }
};

// ── Main ───────────────────────────────────────────────────────────────────
(async () => {
  log(`INFO: Starting — keywords="${keywords}", pages=${totalPages}`);
  if (connection) log(`INFO: Connection filter: ${connection}`);
  if (locationFilter) log(`INFO: Location filter: ${locationFilter}`);
  if (companyFilter) log(`INFO: Company filter: ${companyFilter}`);

  const browser = await chromium.launch({
    headless: false,
    args: ['--disable-blink-features=AutomationControlled'],
  });

  const context = await browser.newContext({
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
    viewport: { width: rand(1200, 1440), height: rand(760, 900) },
    locale: 'en-US',
    timezoneId: 'America/Los_Angeles',
  });
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', { get: () => undefined });
  });

  const page = await context.newPage();

  // ── LOGIN ──────────────────────────────────────────────────────────────────
  log('INFO: Navigating to LinkedIn...');
  await page.goto('https://www.linkedin.com/', { waitUntil: 'domcontentloaded' });
  await humanPause(1500, 3000);
  await page.locator('a[href^="https://www.linkedin.com/login"]').first().click();
  await page.waitForSelector('#username');
  await humanPause(800, 1800);
  await humanType(page, '#username', process.env.LINKEDIN_EMAIL);
  await humanPause(500, 1200);
  await humanType(page, '#password', process.env.LINKEDIN_PASSWORD);
  await humanPause(400, 900);

  try {
    await page.waitForSelector('#rememberMeOptIn-checkbox', { timeout: 3000 });
    const rememberMe = page.locator('#rememberMeOptIn-checkbox');
    if (await rememberMe.isVisible().catch(() => false)) {
      await page.locator('label[for="rememberMeOptIn-checkbox"]').click();
      log('INFO: Unchecked "Keep me logged in"');
      await humanPause(400, 800);
    }
  } catch (_) {
    log('INFO: "Keep me logged in" checkbox not found — skipping');
  }

  await humanPause(400, 900);
  log('INFO: Clicking Sign In...');
  await humanClick(page, page.locator('button[type="submit"]'));
  await page.waitForLoadState('domcontentloaded');
  await humanPause(2000, 3000);

  const isAuthPage = (url) =>
    url.includes('login') ||
    url.includes('checkpoint') ||
    url.includes('captcha') ||
    url.includes('challenge') ||
    url.includes('authwall') ||
    url.includes('uas/');

  let attempts = 0;
  const maxWaitMs = 5 * 60 * 1000;
  const startTime = Date.now();

  while (isAuthPage(page.url())) {
    if (Date.now() - startTime > maxWaitMs) {
      log('ERROR: Timed out after 5 minutes waiting for login — please restart');
      process.exit(1);
    }
    attempts++;
    log(`WARN: Verification screen detected (attempt ${attempts}) — solve it manually in the browser`);
    log('INFO: Script is paused. Complete the verification and it will continue automatically...');
    try {
      await page.waitForURL(url => !isAuthPage(url.toString()), { timeout: 120000 });
      await page.waitForLoadState('domcontentloaded');
      await humanPause(1500, 2500);
    } catch {
      if (isAuthPage(page.url())) {
        log('WARN: Still on verification page — still waiting...');
      } else {
        break;
      }
    }
  }

  if (attempts > 0) log(`INFO: All verifications passed after ${attempts} challenge(s)!`);

  await humanPause(2000, 3500, 'after login');
  log(`INFO: Logged in — ${await page.title()}`);

  // ── NAVIGATE TO PEOPLE SEARCH ──────────────────────────────────────────────
  await humanScroll(page);
  await humanPause(1000, 2500);

  const searchQuery = encodeURIComponent(keywords);
  await page.goto(
    `https://www.linkedin.com/search/results/people/?keywords=${searchQuery}`,
    { waitUntil: 'domcontentloaded' }
  );
  await humanPause(2500, 4000, 'reading search results');
  log(`INFO: People search loaded`);

  // ── APPLY CONNECTION FILTER ────────────────────────────────────────────────
  if (connection) {
    const labelMap = { '1st': '1st connections', '2nd': '2nd connections', '3rd+': '3rd+ connections' };
    const ariaLabel = `Filter by ${labelMap[connection] || connection}`;
    const connBtn = page.locator(`[aria-label="${ariaLabel}"]`).first();
    if (await connBtn.isVisible().catch(() => false)) {
      await humanClick(page, connBtn);
      await humanPause(2000, 3500, 'applying connection filter');
      log(`INFO: Applied connection filter: ${connection}`);
    } else {
      log(`WARN: Connection filter button not found for: ${connection}`);
    }
  }

  // ── APPLY LOCATION FILTER ──────────────────────────────────────────────────
  await applyDropdownFilter(page, 'Locations', locationFilter);

  // ── APPLY CURRENT COMPANY FILTER ──────────────────────────────────────────
  await applyDropdownFilter(page, 'Current companies', companyFilter);

  await humanScroll(page);

  // ── PAGES LOOP ─────────────────────────────────────────────────────────────
  let totalSent = 0, totalSkipped = 0;

  for (let currentPage = 1; currentPage <= totalPages; currentPage++) {
    log(`PAGE: Processing page ${currentPage} of ${totalPages}`);

    // Resilient multi-selector wait — won't fail on LinkedIn class renames
    const loaded = await waitForResults(page);
    if (!loaded) {
      await humanPause(3000, 5000, 'extra wait for results');
    }

    await humanPause(1000, 2500, 'reading the page');
    await humanScroll(page);

    const count = await page.locator('a[aria-label^="Invite"]').count();
    log(`INFO: Found ${count} connectable people`);

    if (count === 0) {
      log(`WARN: No connectable people found on page ${currentPage} — skipping`);
    }

    let processed = 0;
    while (processed < count) {
      try {
        // Always grab .first() — DOM shifts after each modal closes
        const btn = page.locator('a[aria-label^="Invite"]').first();
        if (await btn.count() === 0) break;

        const label = await btn.getAttribute('aria-label').catch(() => 'unknown');
        log(`CONNECT: [${processed + 1}/${count}] ${label}`);

        await btn.scrollIntoViewIfNeeded();
        await humanPause(rand(800, 1800), rand(1800, 3200), 'reading profile');
        await humanClick(page, btn);
        await humanPause(1500, 3000, 'waiting for modal');

        // If the connect button navigated us to a custom invite page, go back
        if (!page.url().includes('/search/results/')) {
          log(`INFO: Navigated away to custom invite page — going back`);
          await page.goBack({ waitUntil: 'domcontentloaded' });
          await humanPause(2000, 3500, 'returning to search');
          totalSkipped++;
          processed++;
          continue;
        }

        // Skip if LinkedIn asks for their email to connect
        const emailInput = page.locator('input[name="email"][type="email"]');
        if (await emailInput.isVisible().catch(() => false)) {
          log(`SKIP: Email required to connect — skipping this person`);
          const closeBtn = page.locator('button[aria-label="Dismiss"]').first()
            .or(page.locator('button:has-text("Cancel")').first());
          if (await closeBtn.isVisible().catch(() => false)) {
            await humanClick(page, closeBtn);
          } else {
            await page.keyboard.press('Escape');
          }
          await humanPause(500, 1000);
          totalSkipped++;
          processed++;
          continue;
        }

        const addNoteBtn = page.locator('button:has-text("Add a note")');
        if (await addNoteBtn.isVisible().catch(() => false)) {
          await humanPause(500, 1200);
          await humanClick(page, addNoteBtn);
          await humanPause(800, 1500);

          const textarea = page.locator('textarea#custom-message');
          await textarea.waitFor({ state: 'visible', timeout: 5000 });
          await textarea.click();
          await sleep(rand(200, 400));

          // Paste via clipboard — most human-like
          await page.evaluate((msg) => navigator.clipboard.writeText(msg), noteMessage);
          await page.keyboard.down('Meta');
          await page.keyboard.press('v');
          await page.keyboard.up('Meta');
          await sleep(100);
          if ((await textarea.inputValue()) !== noteMessage) {
            await page.keyboard.down('Control');
            await page.keyboard.press('v');
            await page.keyboard.up('Control');
          }
          if ((await textarea.inputValue()) !== noteMessage) {
            await textarea.fill(noteMessage);
          }
          await humanPause(600, 1500, 'reviewing note');

          const sendBtn = page.locator('button:has-text("Send")');
          if (await sendBtn.isVisible().catch(() => false)) {
            await humanClick(page, sendBtn);
            totalSent++;
            log(`SUCCESS: Sent to ${label.replace('Invite ', '').replace(' to connect', '')}`);
          } else {
            const sendFallback = page.locator('button[aria-label*="Send"]').first();
            if (await sendFallback.isVisible().catch(() => false)) {
              await humanClick(page, sendFallback);
              totalSent++;
              log(`SUCCESS: Sent (fallback) to ${label.replace('Invite ', '').replace(' to connect', '')}`);
            } else {
              log(`WARN: Could not find Send button`);
              await page.keyboard.press('Escape');
              totalSkipped++;
            }
          }
        } else {
          // No "Add a note" — dismiss whatever opened
          const dismissBtn = page.locator('button[aria-label="Dismiss"]').first();
          if (await dismissBtn.isVisible().catch(() => false)) {
            await humanClick(page, dismissBtn);
          } else {
            await page.keyboard.press('Escape');
          }
          totalSkipped++;
          log(`SKIP: No "Add a note" option`);
        }

        processed++;

        if (Math.random() < 0.15) {
          const breakTime = rand(8000, 18000);
          log(`INFO: Taking a short break (${(breakTime/1000).toFixed(0)}s)...`);
          await sleep(breakTime);
        } else {
          await humanPause(3000, 8000, 'between people');
        }

      } catch (err) {
        log(`ERROR: Item ${processed + 1} — ${err.message.split('\n')[0]}`);
        try { await page.keyboard.press('Escape'); await sleep(rand(400, 900)); } catch (_) {}
        totalSkipped++;
        processed++;
      }
    }

    // ── Next page ────────────────────────────────────────────────────────────
    if (currentPage < totalPages) {
      await page.mouse.wheel(0, -rand(400, 800));
      await humanPause(1000, 2500);
      const nextBtn = page.locator('button[data-testid="pagination-controls-next-button-visible"]');
      if (await nextBtn.isVisible().catch(() => false)) {
        await humanClick(page, nextBtn);
        await page.waitForLoadState('domcontentloaded');
        await humanPause(3000, 5500, 'loading next page');
        await humanScroll(page);
        log(`PAGE: Navigated to page ${currentPage + 1}`);
      } else {
        log(`WARN: No next page button. Stopping early.`);
        break;
      }
    }
  }

  log(`DONE: Finished. Sent: ${totalSent}, Skipped: ${totalSkipped}`);
  await humanPause(2000, 3500);
  await browser.close();
})().catch(async (err) => {
  console.log(`ERROR: Fatal — ${err.message.split('\n')[0]}`);
  console.log(`ERROR: Stack — ${err.stack?.split('\n')[1]?.trim() || ''}`);
  await new Promise(r => setTimeout(r, 5000));
  process.exit(1);
});
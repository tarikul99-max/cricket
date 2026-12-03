const path = require('path');
const fs = require('fs');

let puppeteerLib;
try {
  const puppeteerExtra = require('puppeteer-extra');
  const StealthPlugin = require('puppeteer-extra-plugin-stealth');
  puppeteerExtra.use(StealthPlugin());
  puppeteerLib = puppeteerExtra;
} catch (_) {
  puppeteerLib = require('puppeteer');
}

const SESSION_DIR = path.join(__dirname, '..', 'chrome-session');
let sharedBrowser = null;

async function getBrowser() {
  if (sharedBrowser && sharedBrowser.connected) return sharedBrowser;
  if (!fs.existsSync(SESSION_DIR)) fs.mkdirSync(SESSION_DIR, { recursive: true });

  const isHeadless = String(process.env.HEADLESS_BROWSER || 'true').toLowerCase() !== 'false';
  sharedBrowser = await puppeteerLib.launch({
    headless: isHeadless ? 'new' : false,
    userDataDir: SESSION_DIR,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-blink-features=AutomationControlled',
      '--lang=bn-BD,en-US'
    ],
    defaultViewport: { width: 1366, height: 900 }
  });

  sharedBrowser.on('disconnected', () => {
    sharedBrowser = null;
  });
  return sharedBrowser;
}

async function dismissConsentIfPresent(page) {
  try {
    const clicked = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button, input[type="submit"]'));
      const target = buttons.find((el) => {
        const txt = (el.innerText || el.value || '').trim().toLowerCase();
        return txt === 'accept all' || txt === 'i agree' || txt.includes('accept all');
      });
      if (target) {
        target.click();
        return true;
      }
      return false;
    });
    if (clicked) await new Promise((r) => setTimeout(r, 1200));
  } catch (_) {}
}

async function clickButtonByText(page, patterns) {
  return page.evaluate((textList) => {
    const candidates = Array.from(document.querySelectorAll('button, [role="button"], [role="tab"], a, span'));
    for (const el of candidates) {
      const label = (el.innerText || el.getAttribute('aria-label') || '').trim().toLowerCase();
      if (!label) continue;
      if (textList.some((p) => label === p || label.includes(p))) {
        el.click();
        return true;
      }
    }
    return false;
  }, patterns);
}

async function extractTextWithLens(imagePath, options = {}) {
  const timeoutMs = options.timeoutMs || 38000;
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    await page.setExtraHTTPHeaders({ 'Accept-Language': 'bn-BD,bn;q=0.9,en-US;q=0.8,en;q=0.7' });
    await page.setUserAgent(
      'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
    );

    await page.goto('https://images.google.com/?hl=en', { waitUntil: 'domcontentloaded', timeout: 25000 });
    await dismissConsentIfPresent(page);
    await new Promise((r) => setTimeout(r, 900));

    const lensSelectors = [
      'div[aria-label="Search by image"]',
      'div[data-base-lens-url]',
      'button[aria-label="Search by image"]',
      'svg.Gdd5U'
    ];

    let openedUpload = false;
    for (const sel of lensSelectors) {
      const btn = await page.$(sel);
      if (btn) {
        await btn.click();
        openedUpload = true;
        break;
      }
    }

    if (!openedUpload) {
      await page.goto('https://lens.google.com/upload?hl=en', { waitUntil: 'domcontentloaded', timeout: 20000 });
    }
    await new Promise((r) => setTimeout(r, 1200));

    let fileInput = await page.$('input[type="file"]');
    if (!fileInput) {
      await clickButtonByText(page, ['upload a file', 'ফাইল আপলোড', 'upload']);
      await new Promise((r) => setTimeout(r, 800));
      fileInput = await page.$('input[type="file"]');
    }
    if (!fileInput) throw new Error('Lens upload input not reachable.');

    await fileInput.uploadFile(path.resolve(imagePath));
    await page.waitForNavigation({ waitUntil: 'networkidle2', timeout: timeoutMs }).catch(() => {});
    await new Promise((r) => setTimeout(r, 2500));

    const pageUrl = page.url();
    if (pageUrl.includes('/sorry/') || pageUrl.includes('recaptcha')) {
      throw new Error('Google requested verification. Set HEADLESS_BROWSER=false in backend/.env once.');
    }

    await clickButtonByText(page, ['text', 'টেক্সট']);
    await new Promise((r) => setTimeout(r, 2200));
    await clickButtonByText(page, ['select all text', 'select all', 'সব টেক্সট']);
    await new Promise((r) => setTimeout(r, 1500));

    const extractedText = await page.evaluate(() => {
      const overlayNodes = Array.from(
        document.querySelectorAll('div[role="textbox"], [data-ocr-text], .l1j9fb, .H0u9be, .N4X0be')
      );
      if (overlayNodes.length > 0) {
        const joined = overlayNodes.map((n) => (n.innerText || n.textContent || '').trim()).filter(Boolean).join('\n');
        if (joined.length > 25) return joined;
      }

      const selection = window.getSelection ? window.getSelection().toString().trim() : '';
      if (selection.length > 20) return selection;

      const panelCandidates = ['[data-text-selection-container]', 'div[jsname="r4nke"]', 'div[role="region"] p', 'div[dir="auto"]'];
      for (const sel of panelCandidates) {
        const lines = Array.from(document.querySelectorAll(sel))
          .map((el) => (el.innerText || '').trim())
          .filter((t) => t.length > 2 && !/^(search|text|translate|homework|copy|listen|download)$/i.test(t));
        const combined = Array.from(new Set(lines)).join('\n');
        if (combined.length > 35) return combined;
      }
      return '';
    });

    if (!extractedText || extractedText.trim().length < 15) {
      throw new Error('Minimal text detected in this column.');
    }
    return { text: extractedText.trim(), engine: 'puppeteer-lens' };
  } finally {
    await page.close().catch(() => {});
  }
}

async function closeBrowser() {
  if (sharedBrowser) {
    await sharedBrowser.close().catch(() => {});
    sharedBrowser = null;
  }
}

module.exports = { extractTextWithLens, getBrowser, closeBrowser };

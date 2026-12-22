#!/usr/bin/env node
/**
 * Opens Chrome with one tab per submission form and FILLS each form.
 *
 * YOU MUST RUN THIS IN YOUR OWN TERMINAL to see the window. The browser opens
 * on the machine where the script runs. Use:
 *
 *   pnpm run open-forms-three   (3 tabs: mcpserverspot, mcp.so, mcpserverdirectory)
 *   pnpm run open-forms         (6 tabs: all directories)
 *
 * Optional: SUBMIT_EMAIL=you@example.com to prefill email fields.
 * Stealth launch + CHROME_USER_DATA for persistent login (see docs/WHERE-TO-ADD-RAGMAP.md).
 */
const puppeteer = require('puppeteer');
const path = require('path');

const GITHUB_URL = 'https://github.com/khalidsaidi/ragmap';
const LIVE_MCP = 'https://ragmap-mcp.web.app/mcp';
const API_URL = 'https://ragmap-api.web.app';
const SHORT_DESC = 'RAG-focused MCP subregistry and server to discover and route to retrieval-capable MCP servers with semantic search, filters, and explainable ranking.';
const MEDIUM_DESC = 'RAGMap: RAG-focused MCP subregistry and server to discover and route to retrieval-capable MCP servers with semantic search, filters, and explainable ranking. Tools: rag_find_servers, rag_get_server, rag_list_categories, rag_explain_score. Live MCP: https://ragmap-mcp.web.app/mcp — npm: @khalidsaidi/ragmap-mcp.';
const LONG_DESC = 'RAGMap (MapRag) is a discovery and routing layer for retrieval over MCP. It indexes and enriches retrieval-capable MCP servers from the official registry and helps agents and humans choose the right server for a task. Features: registry-compatible API; semantic and keyword search; categories and ragScore; filters (hasRemote, reachable, citations, localOnly, minScore); browse UI at ragmap-api.web.app/browse with one-click Cursor/Claude config. MCP tools: rag_find_servers, rag_get_server, rag_list_categories, rag_explain_score. Install: npm @khalidsaidi/ragmap-mcp; live MCP: https://ragmap-mcp.web.app/mcp';
const SERVER_CONFIG = '{"mcpServers":{"ragmap":{"url":"https://ragmap-mcp.web.app/mcp"}}}';

const ALL_FORMS = [
  { name: 'mcpservers.org', url: 'https://mcpservers.org/submit', fill: fillMcpserversOrg },
  { name: 'mcp.so', url: 'https://mcp.so/submit', fill: fillMcpSo },
  { name: 'mcpserverdirectory.org', url: 'https://mcpserverdirectory.org/submit', fill: fillMcpserverdirectory },
  { name: 'mcpserverspot.com', url: 'https://www.mcpserverspot.com/submit', fill: fillMcpserverspot },
  { name: 'mcpserver.dev', url: 'https://mcpserver.dev/', fill: fillMcpserverDev },
  { name: 'mcpserve.com', url: 'https://mcpserve.com/submit.html', fill: fillMcpserve },
];

// OPEN_FORMS=three → only mcpserverspot, mcp.so, mcpserverdirectory (3 tabs)
const FORMS = process.env.OPEN_FORMS === 'three'
  ? ALL_FORMS.filter((f) => ['mcpserverspot.com', 'mcp.so', 'mcpserverdirectory.org'].includes(f.name))
  : ALL_FORMS;

const email = process.env.SUBMIT_EMAIL || 'khalidsaidi66@gmail.com';

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function fillMcpserversOrg(page) {
  await page.waitForSelector('input[name="name"]', { timeout: 10000 }).catch(() => {});
  await page.type('input[name="name"]', 'RAGMap', { delay: 20 });
  await page.type('input[name="description"]', SHORT_DESC, { delay: 10 });
  await page.type('input[name="url"]', GITHUB_URL, { delay: 20 });
  await page.select('select[name="category"]', 'search');
  await page.type('input[name="email"]', email, { delay: 20 });
}

async function fillMcpSo(page) {
  await page.waitForSelector('select[name="type"], #name', { timeout: 15000, visible: true }).catch(() => {});
  await sleep(500);
  await page.select('select[name="type"]', 'server');
  await sleep(300);
  // mcp.so: clear then set each field (Name was empty, URL/Config had wrong defaults in screenshot)
  await page.evaluate(
    ({ name, url, config }) => {
      const set = (sel, val) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.focus();
        const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) {
          setter.call(el, '');
          setter.call(el, val);
        } else {
          el.value = '';
          el.value = val;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.dispatchEvent(new Event('blur', { bubbles: true }));
        el.blur();
      };
      set('input[name="name"]', name);
      set('input#name', name);
      set('input[name="url"]', url);
      set('input#url', url);
      set('textarea[name="server_config"]', config);
      set('textarea#server_config', config);
    },
    { name: 'RAGMap', url: GITHUB_URL, config: SERVER_CONFIG }
  );
}

async function fillMcpserverdirectory(page) {
  await page.waitForSelector('#name', { timeout: 15000, visible: true }).catch(() => {});
  await sleep(500);
  // Set values directly to avoid garbled input from fast typing
  await page.evaluate(
    ({ short, long, github, api }) => {
      const set = (sel, val) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.focus();
        const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) {
          setter.call(el, '');
          setter.call(el, val);
        } else {
          el.value = '';
          el.value = val;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.blur();
      };
      set('#name', 'RAGMap (MapRag)');
      set('#description', short);
      set('#detail', long);
      set('#githubUrl', github);
      set('#websiteUrl', api);
    },
    { short: SHORT_DESC, long: LONG_DESC, github: GITHUB_URL, api: API_URL }
  );
}

// mcpserverspot.com: "Description must be less than 200 characters" — HARD LIMIT
const MCPSERVERSPOT_DESC_MAX = 200;
const MCPSERVERSPOT_DESC = 'RAG-focused MCP subregistry and server to discover and route to retrieval-capable MCP servers with semantic search, filters, and explainable ranking.'.slice(0, MCPSERVERSPOT_DESC_MAX);
async function fillMcpserverspot(page) {
  await page.waitForSelector('input[name="name"]', { timeout: 15000, visible: true }).catch(() => {});
  await sleep(500);
  await page.evaluate(
    ({ desc, em }) => {
      const set = (sel, val) => {
        const el = document.querySelector(sel);
        if (!el) return;
        el.focus();
        const proto = el.tagName === 'TEXTAREA' ? window.HTMLTextAreaElement?.prototype : window.HTMLInputElement?.prototype;
        const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
        if (setter) {
          setter.call(el, '');
          setter.call(el, val);
        } else {
          el.value = '';
          el.value = val;
        }
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        el.blur();
      };
      set('input[name="name"]', 'RAGMap');
      set('textarea[name="description"]', desc);
      set('input[type="email"]', em);
      const cbs = document.querySelectorAll('input[type="checkbox"]');
      if (cbs[0]) cbs[0].click();
      const radios = document.querySelectorAll('input[type="radio"]');
      if (radios[1]) radios[1].click();
    },
    { desc: MCPSERVERSPOT_DESC, em: email }
  );
  await page.select('select', 'Development');
}

async function fillMcpserverDev(page) {
  await page.waitForSelector('button', { timeout: 10000 }).catch(() => {});
  await page.evaluate(() => {
    const btn = Array.from(document.querySelectorAll('button')).find(b => b.textContent.includes('Submit MCP Server'));
    if (btn) btn.click();
  });
  await sleep(800);
  const urlInput = 'input[placeholder*="github"]';
  await page.waitForSelector(urlInput, { timeout: 5000 }).catch(() => {});
  if (await page.$(urlInput)) {
    await page.type(urlInput, GITHUB_URL, { delay: 20 });
    await page.type('input[placeholder*="Web Search"]', 'RAGMap (MapRag)', { delay: 20 });
    const tas = await page.$$('textarea');
    if (tas[0]) await tas[0].type(MEDIUM_DESC, { delay: 5 });
    if (tas[1]) await tas[1].type('MCP, RAG, retrieval, registry, discovery, semantic search, Cursor, Claude, agents', { delay: 20 });
  }
}

async function fillMcpserve(page) {
  await page.waitForSelector('#server-name', { timeout: 10000 }).catch(() => {});
  await page.type('#server-name', 'RAGMap', { delay: 20 });
  await page.type('#server-description', SHORT_DESC + ' Live MCP: ' + LIVE_MCP, { delay: 5 });
  await page.select('#server-category', 'Knowledge and Memory');
  await page.click('#feature-search-information-retrieval');
  await page.click('#feature-documentation-search');
  await page.type('#github-url', GITHUB_URL, { delay: 20 });
  await page.type('#website-url', API_URL, { delay: 20 });
}

(async () => {
  const launchOptions = {
    headless: false,
    defaultViewport: null,
    ignoreDefaultArgs: ['--enable-automation'],
    args: [
      '--disable-popup-blocking',
      '--disable-blink-features=AutomationControlled',
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-accelerated-2d-canvas',
      '--disable-gpu',
      '--window-size=1280,800',
    ],
  };

  if (process.env.CHROME_USER_DATA) {
    launchOptions.userDataDir = path.isAbsolute(process.env.CHROME_USER_DATA)
      ? process.env.CHROME_USER_DATA
      : path.join(process.cwd(), process.env.CHROME_USER_DATA);
    console.log('Using Chrome profile:', launchOptions.userDataDir);
  }

  const browser = await puppeteer.launch(launchOptions);
  const [firstPage] = await browser.pages();

  // Page 1: use default tab. Page 2 & 3: new tabs. Navigate, wait, fill each.
  const filledPages = [];
  for (let i = 0; i < FORMS.length; i++) {
    const page = i === 0 ? firstPage : await browser.newPage();
    await page.goto(FORMS[i].url, { waitUntil: 'networkidle0', timeout: 30000 }).catch(() => {});
    await sleep(2500);
    try {
      await FORMS[i].fill(page);
      filledPages.push(FORMS[i].name);
      console.log('Filled:', FORMS[i].name);
    } catch (err) {
      console.warn('Fill failed for', FORMS[i].name, err.message);
    }
  }

  console.log('Done. Opened and filled', filledPages.length, 'tabs:', filledPages.join(', '));
  console.log('Browser will stay open until you close it.');
  await new Promise((resolve) => browser.once('disconnected', resolve));
})();

'use strict';

const assert = require('assert');
const path = require('path');
const puppeteer = require('puppeteer-core');

const edge = 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe';
const repoUrl = `file:///${path.resolve(__dirname, '..').replace(/\\/g, '/')}`;
const optionsUrl = `${repoUrl}/test/preview-options.html`;
const itemsUrl = `${repoUrl}/test/preview-items.html`;
const sidebarUrl = `${repoUrl}/test/preview-sidebar.html`;

async function main() {
  const browser = await puppeteer.launch({
    executablePath: edge,
    headless: 'new',
    args: ['--no-sandbox', '--disable-gpu', '--hide-scrollbars'],
  });
  const errors = [];
  let messages;
  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 900 });
    page.on('pageerror', (err) => errors.push(`pageerror: ${err.message}`));
    page.on('console', (msg) => {
      if (msg.type() === 'error') errors.push(`console: ${msg.text()}`);
    });
    await page.evaluateOnNewDocument(() => {
      window.__messages = [];
      window.acquireVsCodeApi = () => ({
        postMessage: (msg) => window.__messages.push(msg),
        getState: () => null,
        setState: () => {},
      });
    });
    await page.goto(optionsUrl, { waitUntil: 'load' });
    await page.waitForSelector('.tab');
    assert.strictEqual(await page.$$eval('.tab', (els) => els.length), 10, '10 option tabs');
    assert.strictEqual(await page.$$eval('select', (els) => els.length), 0, 'no native selects');
    assert.strictEqual(await page.$eval('.tab.active', (el) => el.dataset.tab), 'target', 'target tab active');
    assert((await page.$$eval('.row, .check', (els) => els.length)) > 0, 'fields rendered');
    // Simulate a project whose .uvoptx has -FO7 (Reset and Run unchecked).
    await page.evaluate(() => {
      const data = JSON.parse(JSON.stringify(window.__KEIL__));
      data.driverSetup = Object.assign({}, data.driverSetup || {}, {
        ramStart: '0x20000000',
        ramSize: '0x00001000',
        algorithmStart: '0x08000000',
        algorithmSize: '0x00080000',
        algorithm: 'STM32F10x_512.FLM',
        flash: { erase: 'sectors', program: true, verify: true, resetRun: false, raw: '7' },
      });
      window.postMessage({ type: 'update', data: data, force: true }, '*');
    });
    await new Promise((resolve) => setTimeout(resolve, 200));
    const compilerText = await page.$eval('#compilerSelect', (el) => el.textContent);
    assert(compilerText.includes('Use default compiler version') || compilerText.includes('ARMCC'), 'ARM compiler choices');
    await page.click('#compilerSelect');
    const compilerOptions = await page.$$eval('.ks-menu.open .ks-option', (els) => els.map((el) => el.textContent));
    assert(compilerOptions.length >= 2, 'compiler menu opens');
    assert(compilerOptions.some((text) => text.includes('Use default compiler version 5')), 'default compiler option');
    await page.evaluate(() => {
      const option = Array.from(document.querySelectorAll('.ks-menu.open .ks-option')).find((el) => el.textContent.includes('ARMCLANG'));
      if (option) option.click();
    });
    assert((await page.$eval('#compilerSelect .ks-value', (el) => el.textContent)).includes('ARMCLANG'), 'compiler selected');
    await page.click('.xml-btn');
    assert.strictEqual(await page.$eval('#rawOverlay', (el) => el.classList.contains('show')), true, 'raw XML modal');
    await page.click('.raw-title .x');
    await page.click('.tab[data-tab="c"]');
    assert.strictEqual(await page.$eval('.tab.active', (el) => el.dataset.tab), 'c', 'switch tab');
    assert((await page.$$eval('.path-row', (els) => els.length)) > 0, 'include paths listed');
    await page.click('.path-row .path-open');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'browseInclude'), 'include path browse asks for folders');
    await page.evaluate(() => {
      window.postMessage({ type: 'includePathsPicked', paths: ['..\\Drivers\\CMSIS\\Include'], field: 'cInclude' }, '*');
    });
    const cInclude = await page.$eval('#f_c_cInclude', (el) => el.value);
    assert(cInclude.includes('Drivers\\CMSIS\\Include'), 'picked folder appended to include paths');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'dirty' && m.dirty === true), 'include path pick marks dirty');
    await page.$eval('#f_c_cDefine', (el) => {
      el.value = 'A,B,C';
      el.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.click('.tab[data-tab="debug"]');
    assert.strictEqual(await page.$eval('#f_debug_loadApp', (el) => el.checked), true, 'debug load app checked by default');
    assert.strictEqual(await page.$eval('#f_debug_targetRunMain', (el) => el.checked), true, 'debug target run to main checked');
    assert.strictEqual(await page.$eval('#f_debug_simRestoreFunc', (el) => el.checked), true, 'debug simulator restore functions checked');
    assert.strictEqual(await page.$eval('#f_debug_targetRestoreFunc', (el) => el.checked), false, 'debug target restore functions unchecked');
    assert.strictEqual(await page.$eval('#f_debug_limitRealTime', (el) => el.checked), false, 'debug real-time limit unchecked');
    await page.click('.panel[data-tab="debug"] .btn');
    const flashState = await page.evaluate(() => {
      const panel = document.querySelector('.debug-panel[data-panel="flash"]');
      const checks = Array.from(panel.querySelectorAll('input[type=checkbox]')).map((c) => ({
        label: c.parentElement.textContent.trim(),
        checked: c.checked,
      }));
      const radios = Array.from(panel.querySelectorAll('input[type=radio]')).map((r) => ({
        label: r.parentElement.textContent.trim(),
        checked: r.checked,
      }));
      return { checks, radios };
    });
    assert.strictEqual(flashState.checks.find((c) => c.label === '编程').checked, true, 'flash program synced');
    assert.strictEqual(flashState.checks.find((c) => c.label === '校验').checked, true, 'flash verify synced');
    assert.strictEqual(flashState.checks.find((c) => c.label === '复位并运行').checked, false, 'flash reset and run synced from -FO7');
    assert.strictEqual(flashState.radios.find((r) => r.label === '擦除扇区').checked, true, 'flash erase sectors synced');
    assert.strictEqual(await page.$eval('.debug-overlay', (el) => el.classList.contains('show')), true, 'debug settings dialog');
    assert.strictEqual(await page.$$eval('.debug-tab', (els) => els.length), 4, 'debug tabs');
    assert.strictEqual(await page.$$eval('.debug-overlay .ks-select', (els) => els.length), 4, 'debug custom dropdowns');
    assert.strictEqual(await page.$$eval('.debug-overlay select', (els) => els.length), 0, 'debug has no native selects');
    await page.click('.debug-tab[data-tab="flash"]');
    assert(await page.$('.flash-table'), 'flash algorithm table');
    await page.click('.debug-foot button.primary');
    messages = await page.evaluate(() => window.__messages);
    const driverApply = messages.find((m) => m.type === 'applyDriverSetup');
    assert(driverApply && driverApply.settings && driverApply.settings.ramStart, 'driver setup apply message');
    assert.strictEqual(await page.$eval('.debug-overlay', (el) => el.classList.contains('show')), false, 'debug dialog closed');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'dirty' && m.dirty === true), 'dirty message');
    await page.evaluate(() => {
      const apply = Array.from(document.querySelectorAll('.footer .btn')).find((b) => b.textContent === '应用');
      apply.click();
    });
    messages = await page.evaluate(() => window.__messages);
    const apply = messages.find((m) => m.type === 'apply');
    assert(apply, 'apply message');
    assert(apply.values && apply.values.cDefine === 'A,B,C', 'apply values');
    assert(apply.values && String(apply.values.compiler).includes('ARMCLANG'), 'compiler apply value');
    console.log('PASS options webview');

    await page.goto(itemsUrl, { waitUntil: 'load' });
    await page.waitForSelector('.dlg');
    assert.strictEqual(await page.$$eval('.dlg-tab', (els) => els.length), 4, '4 item tabs');
    assert.strictEqual(await page.$$eval('.pane', (els) => els.length), 3, '3 panes');
    assert.strictEqual(await page.$$eval('.pane:nth-child(1) .krow', (els) => els.length), 1, 'one target');
    assert.strictEqual(await page.$$eval('.files-pane .krow', (els) => els.length), 18, 'all files listed');
    await page.evaluate(() => {
      const rows = Array.from(document.querySelectorAll('.pane:nth-child(2) .krow'));
      const user = rows.find((r) => r.textContent.includes('User'));
      user.click();
    });
    assert.strictEqual(await page.$$eval('.files-pane .krow', (els) => els.length), 18, 'all files remain visible');
    await page.click('.file-mode .seg-btn:nth-child(2)');
    assert.strictEqual(await page.$$eval('.files-pane .krow', (els) => els.length), 3, 'User group filter has 3 files');
    await page.evaluate(() => { window.__messages = []; });
    await page.evaluate(() => {
      const row = document.querySelector('.files-pane .krow');
      row.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
    });
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'openFile'), 'double-click opens file');
    await page.click('.action-row .btn:last-child');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'addFiles' && m.groupName === 'User'), 'addFiles message');
    await page.click('.dlg-tab[data-tab="folders"]');
    assert(await page.$('.table'), 'folders table');
    console.log('PASS items webview');

    await page.goto(sidebarUrl, { waitUntil: 'load' });
    await page.waitForSelector('.project-card');
    assert.strictEqual(await page.$$eval('.abtn', (els) => els.length), 3, '3 sidebar actions');
    assert.strictEqual(await page.$$eval('.sbtn', (els) => els.length), 3, '3 sidebar subactions');
    assert.strictEqual(await page.$$eval('select', (els) => els.length), 0, 'no native sidebar selects');
    assert.strictEqual(await page.$$eval('.target-select .ks-select', (els) => els.length), 1, 'custom target select');
    await page.click('.target-select .ks-trigger');
    assert.strictEqual(await page.$$eval('.ks-menu.open .ks-option', (els) => els.length), 1, 'target menu opens');
    await page.keyboard.press('Escape');
    assert.strictEqual(await page.$$eval('.ks-menu.open', (els) => els.length), 0, 'target menu closes on escape');
    assert((await page.$eval('.tree', (el) => el.textContent)).includes('Template'), 'tree target');
    await page.evaluate(() => { window.__messages = []; });
    const groupRow = await page.$('.tree .row.group');
    await groupRow.click({ button: 'right' });
    assert.strictEqual(await page.$$eval('.ctx-menu', (els) => els.length), 1, 'group context menu opens');
    await page.click('.ctx-menu .ctx-item');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'createPair'), 'context menu requests paired files');
    await page.evaluate(() => { window.__messages = []; });
    await page.click('.abtn');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'build' && m.mode === 'build'), 'sidebar build message');
    await page.click('.tree-mode:nth-child(2)');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'readDir'), 'directory tree requests readDir');
    const rootDir = await page.evaluate(() => window.__KEIL__.workspaceRoot);
    assert.strictEqual(
      await page.$eval('.fs-tree .row.dir.root .name', (el) => el.textContent),
      'Projects',
      'All Files starts at the project workspace, not the MDK-ARM folder',
    );
    assert.strictEqual(messages.find((m) => m.type === 'readDir').path, rootDir, 'All Files reads from the workspace root');
    await page.evaluate((root) => {
      window.postMessage({
        type: 'dirEntries',
        path: root,
        entries: [
          { name: 'Src', path: root + '\\Src', kind: 'dir' },
          { name: 'main.c', path: root + '\\main.c', kind: 'file' },
        ],
      }, '*');
    }, rootDir);
    assert.strictEqual(await page.$$eval('.fs-tree .row.dir', (els) => els.length), 2, 'directory tree root and subdir');
    assert.strictEqual(await page.$$eval('.fs-tree .row.fs-file', (els) => els.length), 1, 'directory tree file');
    await page.evaluate(() => { window.__messages = []; });
    await page.click('.fs-tree .row.fs-file');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'openFile'), 'directory tree file opens');
    await page.evaluate(() => { window.__messages = []; });
    await page.click('.side-head .icons button:last-child');
    messages = await page.evaluate(() => window.__messages);
    assert(messages.some((m) => m.type === 'closeProject'), 'sidebar close project message');
    console.log('PASS sidebar webview');

    assert.deepStrictEqual(errors, [], `no webview errors: ${errors.join('; ')}`);
    console.log('ALL WEBVIEW PASS');
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error('FAIL', err);
  process.exitCode = 1;
});

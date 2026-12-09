'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const Module = require('module');
const { createMock } = require('./mock-vscode');

const repo = path.resolve(__dirname, '..');
const source = path.join(repo, 'test-project');
const tmpRoot = path.join(repo, 'test', '.tmp-controller');
const work = path.join(tmpRoot, 'project');
const projectPath = path.join(work, 'Projects', 'MDK-ARM', 'atk_f103.uvprojx');

async function main() {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  fs.mkdirSync(tmpRoot, { recursive: true });
  fs.cpSync(source, work, { recursive: true });

  const mock = createMock(projectPath);
  const originalLoad = Module._load;
  Module._load = function (request, parent, isMain) {
    if (request === 'vscode') return mock;
    return originalLoad.call(this, request, parent, isMain);
  };

  const { Controller } = require('../src/controller');
  const { OptionsPanel } = require('../src/ui/optionsPanel');
  const { ItemsPanel } = require('../src/ui/itemsPanel');

  const context = {
    subscriptions: [],
    extensionPath: repo,
    workspaceState: mock.workspace.workspaceState,
  };

  const controller = new Controller(context);
  await controller.start();
  assert(controller.project, 'project loaded');
  const layoutRoot = path.join(tmpRoot, 'layout');
  fs.mkdirSync(path.join(layoutRoot, 'Core'), { recursive: true });
  fs.mkdirSync(path.join(layoutRoot, 'MDK-ARM'), { recursive: true });
  assert.strictEqual(
    controller.projectWorkspaceRoot(path.join(layoutRoot, 'MDK-ARM')),
    layoutRoot,
    'project workspace root is the folder owning Core/Drivers',
  );
  const fileRoot = controller.getFileTreeRoot();
  assert.strictEqual(fileRoot, path.resolve(tmpRoot, 'project'), 'All Files root is the project root, not MDK-ARM');
  assert(fs.existsSync(path.join(fileRoot, 'Drivers')), 'All Files root contains project sources');
  assert.strictEqual(
    controller.getSidebarData().workspaceRoot,
    fileRoot,
    'sidebar data carries the file tree root',
  );
  const includeFolder = path.join(path.dirname(projectPath), '..', 'Drivers', 'CMSIS', 'Include');
  assert.strictEqual(
    OptionsPanel.prototype.toKeilPath.call({}, controller.project, includeFolder),
    '..\\Drivers\\CMSIS\\Include',
    'include folder converted to Keil relative path',
  );
  assert.strictEqual(
    OptionsPanel.prototype.toKeilPath.call({}, controller.project, path.dirname(projectPath)),
    '.',
    'project folder itself becomes .',
  );
  assert.strictEqual(controller.project.getCurrentTargetName(), 'Template');
  assert(controller.sidebar, 'sidebar provider');
  assert(mock.__state.webviewViews.length === 1, 'one webview view');
  assert.strictEqual(mock.workspace.workspaceFolders.length, 1, 'project folder opened without reload');
  assert.strictEqual(path.resolve(mock.workspace.workspaceFolders[0].uri.fsPath), path.resolve(path.dirname(projectPath)), 'correct project folder');
  const provider = mock.__state.webviewViews[0];
  const view = {
    webview: {
      html: '',
      cspSource: 'vscode-resource://test',
      options: {},
      onDidReceiveMessage() { return new mock.Disposable(); },
      postMessage() { return Promise.resolve(true); },
    },
    onDidDispose() { return new mock.Disposable(); },
    show() {},
  };
  await provider.provider.resolveWebviewView(view, {});
  assert(view.webview.html.includes('KEIL 工程'), 'sidebar html rendered');
  assert(provider.id === 'keilStudio.project', 'sidebar view id');
  assert(mock.__state.statusItems.length === 4, 'four status items');
  console.log('PASS controller start');

  await controller.switchTarget({ kind: 'target', target: { name: 'Template' } });
  assert(controller.project.optDoc, 'opt doc exists');
  console.log('PASS controller target');

  await controller.openOptions();
  assert(OptionsPanel.current, 'options panel open');
  const optionsPanel = OptionsPanel.current;
  assert(optionsPanel.panel.webview.html.includes('Options for Target') || optionsPanel.panel.webview.html.includes('目标选项'));
  await optionsPanel.panel.receive({ type: 'dirty', dirty: true });
  assert(optionsPanel.isDirty(), 'options dirty');
  await controller.toggleLanguage();
  assert.strictEqual(mock.__state.settings.language, 'zh', 'language guard');
  await optionsPanel.panel.receive({ type: 'dirty', dirty: false });
  await optionsPanel.panel.receive({ type: 'apply', values: { xtal: '20' }, close: false });
  assert.strictEqual(controller.project.getOptionValue('Template', 'opt', ['TargetOption', 'CLKADS']), '20000000');
  assert(mock.__state.panels.length === 1, 'one webview panel');
  optionsPanel.dispose();
  console.log('PASS controller options');

  await controller.manageItems();
  assert(ItemsPanel.current, 'items panel open');
  const itemsPanel = ItemsPanel.current;
  await itemsPanel.panel.receive({ type: 'dirty', dirty: true });
  assert(itemsPanel.isModified(), 'items modified');
  await controller.toggleLanguage();
  assert.strictEqual(mock.__state.settings.language, 'zh', 'language guard items');
  await itemsPanel.panel.receive({ type: 'cancel' });
  assert(!ItemsPanel.current, 'items panel closed on cancel');
  console.log('PASS controller items');

  const userGroup = controller.project.getGroups('Template').find((g) => g.name === 'User');
  assert(userGroup && userGroup.files.length, 'User group exists');
  const userDir = path.dirname(userGroup.files[0].absPath);
  await controller.createPairFiles('Template', 'User');
  assert(fs.existsSync(path.join(userDir, 'Test.c')), 'pair c file created');
  assert(fs.existsSync(path.join(userDir, 'Test.h')), 'pair h file created');
  assert(fs.readFileSync(path.join(userDir, 'Test.h'), 'utf8').includes('#ifndef TEST_H'), 'header guard');
  const pairGroup = controller.project.getGroups('Template').find((g) => g.name === 'User');
  assert(pairGroup.files.some((f) => f.name === 'Test.c'), 'pair added to project');
  assert(pairGroup.files.some((f) => f.name === 'Test.h'), 'header added to project');
  console.log('PASS controller create pair');

  const { KeilProject } = require('../src/keil/project');
  controller.suppressWatcherUntil = 0;
  const external = await KeilProject.load(projectPath);
  external.addTarget('ExternalSync', 'Template');
  await external.saveAll();
  await controller.handleExternalChange();
  assert(controller.project.getTargetNames().includes('ExternalSync'), 'external Keil target synced');
  console.log('PASS controller external sync');

  await controller.closeProject();
  assert.strictEqual(controller.project, null, 'project closed');
  controller.dispose();
  fs.rmSync(tmpRoot, { recursive: true, force: true });
  console.log('ALL CONTROLLER PASS');
}

main().catch((err) => {
  console.error('FAIL', err);
  process.exitCode = 1;
});

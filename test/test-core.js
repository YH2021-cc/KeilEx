'use strict';

const assert = require('assert');
const fs = require('fs');
const path = require('path');
const { KeilProject } = require('../src/keil/project');
const { getOptionsData, applyOptions } = require('../src/keil/optionsSchema');
const { KeilBuilder, detectUv4Path, parseDiagnostics } = require('../src/keil/builder');
const { syncKeilIntelliSense } = require('../src/keil/intellisense');

const repo = path.resolve(__dirname, '..');
const source = path.join(repo, 'test-project');
const tmpRoot = path.join(repo, 'test', '.tmp');
const work = path.join(tmpRoot, 'project');

function rm(target) {
  fs.rmSync(target, { recursive: true, force: true });
}

async function main() {
  rm(tmpRoot);
  fs.mkdirSync(tmpRoot, { recursive: true });
  fs.cpSync(source, work, { recursive: true });
  const projectPath = path.join(work, 'Projects', 'MDK-ARM', 'atk_f103.uvprojx');
  let project = await KeilProject.load(projectPath);
  assert(project.targets.length >= 1, 'targets should exist');
  assert(project.getGroups().length >= 3, 'groups should exist');
  assert(project.getCurrentTargetName(), 'current target should exist');
  console.log('PASS load', project.getTargetNames(), project.getGroups().length, 'groups');

  const target = project.getCurrentTargetName();
  const data = getOptionsData(project, target, 'zh');
  assert(data.fields.length > 100, 'options fields should be broad');
  assert(data.tabs.length === 11, 'options tabs should be 11');
  const initialValueOf = (id) => data.fields.find((f) => f.id === id).value;
  assert.strictEqual(initialValueOf('loadApp'), true, 'debug load app default on');
  assert.strictEqual(initialValueOf('targetRunMain'), true, 'debug run to main default on');
  assert.strictEqual(initialValueOf('simRestoreBox'), true, 'debug restore toolbox default on');
  assert.strictEqual(initialValueOf('limitRealTime'), false, 'debug real-time limit default off');
  assert.strictEqual(initialValueOf('targetRestoreFunc'), false, 'debug target restore functions default off');
  const noopValues = {};
  for (const field of data.fields) noopValues[field.id] = field.value;
  const noop = await applyOptions(project, target, noopValues);
  assert.strictEqual(noop, 0, 'applying current values should be a no-op');
  console.log('PASS options noop', data.fields.length, 'fields');

  const changed = await applyOptions(project, target, {
    xtal: '16',
    microLib: false,
    outputName: 'ks_test2',
    createHex: false,
    optim: '2',
    cDefine: 'USE_HAL_DRIVER,STM32F103xE,KS_TEST2',
  });
  assert(changed >= 5, 'several option values should change');
  project = await KeilProject.load(projectPath);
  const after = getOptionsData(project, target, 'zh');
  const valueOf = (id) => after.fields.find((f) => f.id === id).value;
  assert.strictEqual(String(valueOf('xtal')), '16');
  assert.strictEqual(valueOf('microLib'), false);
  assert.strictEqual(valueOf('outputName'), 'ks_test2');
  assert.strictEqual(valueOf('createHex'), false);
  assert.strictEqual(valueOf('optim'), '2');
  assert(String(valueOf('cDefine')).includes('KS_TEST2'));
  console.log('PASS options write/readback');

  project.addGroup(target, 'TestGroup');
  project.addFiles(target, 'TestGroup', [path.join(work, 'readme.txt')]);
  project.moveGroup(target, 'TestGroup', 'up');
  await project.saveProject();
  project = await KeilProject.load(projectPath);
  const group = project.getGroups(target).find((g) => g.name === 'TestGroup');
  assert(group, 'added group should persist');
  assert.strictEqual(group.files.length, 1, 'added file should persist');
  console.log('PASS project items add');

  // A project that has never been opened in Keil has no .uvoptx. The debug page must
  // still show Keil's default (checked) state and the generated .uvoptx must carry it.
  const freshDir = path.join(tmpRoot, 'fresh');
  fs.cpSync(source, freshDir, { recursive: true });
  const freshProjectPath = path.join(freshDir, 'Projects', 'MDK-ARM', 'atk_f103.uvprojx');
  fs.rmSync(freshProjectPath.replace(/\.uvprojx$/i, '.uvoptx'), { force: true });
  let fresh = await KeilProject.load(freshProjectPath);
  const freshData = getOptionsData(fresh, fresh.getCurrentTargetName(), 'zh');
  const freshValue = (id) => freshData.fields.find((f) => f.id === id).value;
  assert.strictEqual(freshValue('useTarget'), true, 'fresh project uses target driver');
  assert.strictEqual(freshValue('loadApp'), true, 'fresh project loads app at startup');
  assert.strictEqual(freshValue('targetRunMain'), true, 'fresh project runs to main');
  assert.strictEqual(freshValue('simRestoreWatch'), true, 'fresh project restores watch windows');
  assert.strictEqual(freshValue('targetRestoreBox'), true, 'fresh project restores toolbox');
  assert.strictEqual(freshValue('targetRestoreFunc'), false, 'fresh project keeps restore functions off');
  assert.strictEqual(freshValue('targetWarnOutdated'), false, 'fresh project warns about outdated files off');
  fresh.setCurrentTarget(fresh.getCurrentTargetName());
  await fresh.saveOptions();
  const freshOpt = fs.readFileSync(freshProjectPath.replace(/\.uvprojx$/i, '.uvoptx'), 'utf8');
  assert(freshOpt.includes('<DebugOpt>'), 'minimal .uvoptx contains DebugOpt');
  assert(/<tRfunc>0<\/tRfunc>/.test(freshOpt), 'minimal .uvoptx keeps target restore functions off');
  console.log('PASS debug defaults');

  project.addTarget('Target 1', target);
  project.setCurrentTarget('Target 1');
  await project.saveAll();
  project = await KeilProject.load(projectPath);
  assert(project.getTargetNames().includes('Target 1'), 'new target should persist');
  assert.strictEqual(project.getCurrentTargetName(), 'Target 1', 'current target should switch');
  console.log('PASS target add/switch');

  const uv4 = await detectUv4Path('');
  if (!uv4) {
    console.log('SKIP build: UV4.exe not found');
  } else {
    const builder = new KeilBuilder({
      project,
      uv4Path: uv4,
      onLine: (line) => {
        if (/Build target|Error\(s\)|Program Size/.test(line)) console.log('LOG', line);
      },
    });
    // Regression: a target name with a space must survive the Windows command line.
    const result = await builder.run('build', 'Target 1');
    assert(result.success, `build should succeed, code=${result.code}\n${result.log}`);
    assert(result.log.includes("Build target 'Target 1'"), 'build should use selected target');
    console.log('PASS build', result.code, `${(result.durationMs / 1000).toFixed(1)}s`);
  }

  const { quoteWinArg } = require('../src/keil/builder');
  assert.strictEqual(quoteWinArg('Target 1'), '"Target 1"', 'spaced argument is quoted');
  assert.strictEqual(quoteWinArg('C:\\a b\\main.c'), '"C:\\a b\\main.c"', 'spaced path is quoted');
  assert.strictEqual(quoteWinArg('plain'), 'plain', 'plain argument stays unquoted');
  console.log('PASS args');

  // IntelliSense sync must tolerate a BOM + comments and keep include paths with spaces whole.
  project.setOptionValue(target, 'proj', [
    'TargetOption', 'TargetArmAds', 'Cads', 'VariousControls', 'IncludePath',
  ], '..\\My Drivers\\Inc;..\\Users');
  await project.saveProject();
  const cfgDir = path.join(tmpRoot, 'intelli');
  fs.mkdirSync(path.join(cfgDir, '.vscode'), { recursive: true });
  const cfgPath = path.join(cfgDir, '.vscode', 'c_cpp_properties.json');
  fs.writeFileSync(
    cfgPath,
    '\uFEFF{\n  // existing user config\n  "configurations": [{ "name": "Win32", "includePath": [] }],\n  "version": 4\n}\n',
  );
  const synced = await syncKeilIntelliSense(project, target, cfgDir, {});
  const cfg = JSON.parse(fs.readFileSync(cfgPath, 'utf8'));
  const entry = cfg.configurations.find((item) => item.name === synced.configName);
  assert(entry, 'KeilEx config entry written');
  assert(entry.includePath.some((p) => p.endsWith('/My Drivers/Inc')), 'include path with spaces kept intact');
  assert(cfg.configurations.some((item) => item.name === 'Win32'), 'existing configs preserved');
  console.log('PASS intellisense');

  // Flash Download (Download Function) settings live in the registry string as -FO<mask>.
  const { readDriverSetup, applyDriverSetup, parseFlashOptions, encodeFlashOptions } = require('../src/keil/driverSetup');
  assert.deepStrictEqual(
    parseFlashOptions('15'),
    { erase: 'sectors', program: true, verify: true, resetRun: true, raw: '15' },
    'decode -FO15',
  );
  assert.strictEqual(encodeFlashOptions({ erase: 'sectors', program: true, verify: true, resetRun: false }), '7');
  assert.strictEqual(encodeFlashOptions({ erase: 'none', program: true, verify: true, resetRun: true }), '11');
  assert.strictEqual(encodeFlashOptions({ erase: 'full', program: true, verify: true, resetRun: true }), '31');
  const driverSetup = readDriverSetup(project, target);
  assert(driverSetup && driverSetup.flash, 'driver setup read');
  assert.strictEqual(driverSetup.flash.erase, 'sectors');
  assert.strictEqual(driverSetup.flash.program, true);
  assert.strictEqual(driverSetup.flash.verify, true);
  assert.strictEqual(driverSetup.flash.resetRun, true);
  const driverChanged = await applyDriverSetup(project, target, {
    erase: 'sectors',
    program: true,
    verify: true,
    resetRun: false,
  });
  assert(driverChanged.changed >= 1, 'flash download option written');
  project = await KeilProject.load(projectPath);
  assert.strictEqual(readDriverSetup(project, target).flashOptions, '7', 'reset and run removed');
  assert.strictEqual(readDriverSetup(project, target).ramStart, driverSetup.ramStart, 'RAM start preserved');
  await applyDriverSetup(project, target, { erase: 'sectors', program: true, verify: true, resetRun: true });
  project = await KeilProject.load(projectPath);
  assert.strictEqual(readDriverSetup(project, target).flashOptions, '15', 'reset and run restored');
  console.log('PASS flash download options');

  const diag = parseDiagnostics('..\\Users\\main.c(42): error: #20: identifier "x" is undefined', project.projDir);
  assert.strictEqual(diag.length, 1);
  assert.strictEqual(diag[0].line, 42);
  assert.strictEqual(diag[0].code, '20');
  console.log('PASS diagnostics');

  project.removeTarget('Target 1');
  project.removeGroup(target, 'TestGroup');
  await project.saveAll();
  project = await KeilProject.load(projectPath);
  assert(!project.getTargetNames().includes('Target 1'), 'target removal should persist');
  assert(!project.getGroups(target).some((g) => g.name === 'TestGroup'), 'group removal should persist');
  console.log('PASS cleanup');

  rm(tmpRoot);
  console.log('ALL PASS');
}

main().catch((err) => {
  console.error('FAIL', err);
  process.exitCode = 1;
});

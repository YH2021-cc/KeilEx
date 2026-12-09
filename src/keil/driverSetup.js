'use strict';

const { child, children, textOf, setText, ensureChild } = require('./xml');

function hexValue(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  return text.replace(/^0x/i, '').toUpperCase();
}

function displayHex(value) {
  const text = String(value == null ? '' : value).trim();
  if (!text) return '';
  const hex = text.replace(/^0x/i, '');
  return `0x${hex.padStart(8, '0').toUpperCase()}`;
}

// Keil stores the "Download Function" settings as a decimal bit mask in the
// driver registry string flag -FO<mask> (e.g. -FO15). Bits observed in real
// .uvoptx files: 1=Program, 2=Verify, 4=Erase Sectors, 8=Reset and Run,
// 16=Erase Full Chip (Keil writes 4 together with 16 when full-chip is chosen).
const FLASH_BITS = {
  program: 1,
  verify: 2,
  eraseSectors: 4,
  resetRun: 8,
  eraseFull: 16,
};

function parseFlashOptions(raw) {
  const text = String(raw == null ? '' : raw).trim();
  if (!text) return null;
  const value = Number.parseInt(text, 10);
  if (!Number.isFinite(value) || value < 0) return null;
  return {
    erase: (value & FLASH_BITS.eraseFull) ? 'full' : ((value & FLASH_BITS.eraseSectors) ? 'sectors' : 'none'),
    program: !!(value & FLASH_BITS.program),
    verify: !!(value & FLASH_BITS.verify),
    resetRun: !!(value & FLASH_BITS.resetRun),
    raw: String(value),
  };
}

function encodeFlashOptions(settings) {
  let value = 0;
  if (settings.program) value |= FLASH_BITS.program;
  if (settings.verify) value |= FLASH_BITS.verify;
  if (settings.resetRun) value |= FLASH_BITS.resetRun;
  if (settings.erase === 'full') value |= FLASH_BITS.eraseFull | FLASH_BITS.eraseSectors;
  else if (settings.erase === 'sectors') value |= FLASH_BITS.eraseSectors;
  return String(value);
}

function findRegistryEntry(project, targetName) {
  const target = project.getTarget(targetName);
  if (!target || !target.optElement) return null;
  const targetOption = child(target.optElement, 'TargetOption');
  if (!targetOption) return null;
  const registry = child(targetOption, 'TargetDriverDllRegistry');
  if (!registry) return null;
  const entries = children(registry, 'SetRegEntry');
  const debugOpt = child(targetOption, 'DebugOpt');
  const mon = debugOpt ? textOf(debugOpt, 'pMon') : '';
  const driver = String(mon || '').split(/[\\/]/).pop().replace(/\.dll$/i, '').toLowerCase();
  let fallback = null;
  for (const entry of entries) {
    const name = textOf(entry, 'Name');
    if (!name) continue;
    const key = textOf(entry, 'Key').toLowerCase();
    if (driver && key && (key.includes(driver) || driver.includes(key))) return { entry, name };
    if (!fallback && /(?:^|\s)-F[ON]/.test(name)) fallback = { entry, name };
  }
  if (fallback) return fallback;
  return entries.length ? { entry: entries[0], name: textOf(entries[0], 'Name') } : null;
}

function readDriverSetup(project, targetName) {
  const found = findRegistryEntry(project, targetName);
  if (!found || !found.name) return null;
  const text = found.name;
  const pick = (flag) => {
    const match = new RegExp(`(?:^|\\s)-${flag}([^\\s]+)`).exec(text);
    return match ? match[1] : '';
  };
  return {
    ramStart: displayHex(pick('FD')),
    ramSize: displayHex(pick('FC')),
    algorithm: (/-FF0([^\s]+)/.exec(text) || [])[1] || '',
    algorithmStart: displayHex(pick('FS')),
    algorithmSize: displayHex(pick('FL')),
    flashOptions: pick('FO'),
    flash: parseFlashOptions(pick('FO')),
    connect: pick('C'),
    reset: pick('A'),
    raw: text,
  };
}

async function applyDriverSetup(project, targetName, settings) {
  const found = findRegistryEntry(project, targetName);
  if (!found || !found.entry) return 0;
  let text = found.name || '';
  let changed = 0;
  const replaceFlag = (flag, value, digitsOnly) => {
    if (value == null || value === '') return;
    const next = digitsOnly ? hexValue(value) : String(value).replace(/\s+/g, '');
    if (!next) return;
    const re = new RegExp(`(?:^|\\s)-${flag}([^\\s]+)`);
    if (re.test(text)) {
      const before = text;
      text = text.replace(re, (match, oldValue) => {
        const prefix = match.slice(0, match.length - oldValue.length);
        return prefix + next;
      });
      if (text !== before) changed += 1;
    } else {
      text += ` -${flag}${next}`;
      changed += 1;
    }
  };
  replaceFlag('FD', settings.ramStart, true);
  replaceFlag('FC', settings.ramSize, true);
  replaceFlag('FF0', settings.algorithm, false);
  replaceFlag('FS', settings.algorithmStart, true);
  replaceFlag('FL', settings.algorithmSize, true);
  const hasFlashFlags = settings.erase != null
    || settings.program != null
    || settings.verify != null
    || settings.resetRun != null;
  if (hasFlashFlags) {
    const pick = (flag) => {
      const match = new RegExp(`(?:^|\\s)-${flag}([^\\s]+)`).exec(text);
      return match ? match[1] : '';
    };
    const current = parseFlashOptions(pick('FO')) || {
      erase: 'sectors',
      program: true,
      verify: true,
      resetRun: true,
    };
    const next = {
      erase: settings.erase != null ? settings.erase : current.erase,
      program: settings.program != null ? !!settings.program : current.program,
      verify: settings.verify != null ? !!settings.verify : current.verify,
      resetRun: settings.resetRun != null ? !!settings.resetRun : current.resetRun,
    };
    // ULINK entries use the parenthesized "UL2CM3(... -FD...)" form; do not append
    // flags outside the parentheses when the entry has no -FO flag yet.
    const parenthesized = /^[^(]*\([\s\S]*\)\s*$/.test(text.trim());
    if (!parenthesized || /(?:^|\s)-FO[^\s]/.test(text)) {
      replaceFlag('FO', encodeFlashOptions(next), false);
    }
  }
  if (changed) {
    setText(found.entry, 'Name', text);
    await project.saveOptions();
  }
  return {
    changed,
    unsupported: ['connect', 'reset'],
  };
}

module.exports = { readDriverSetup, applyDriverSetup, parseFlashOptions, encodeFlashOptions };

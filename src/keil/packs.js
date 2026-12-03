'use strict';

const fs = require('fs');
const path = require('path');
const { DOMParser } = require('@xmldom/xmldom');

function childText(node, tag) {
  if (!node) return '';
  const list = node.childNodes || [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item.nodeType === 1 && item.nodeName === tag) return (item.textContent || '').trim();
  }
  return '';
}

function walk(node, tag, out) {
  if (!node) return;
  const list = node.childNodes || [];
  for (let i = 0; i < list.length; i += 1) {
    const item = list[i];
    if (item.nodeType !== 1) continue;
    if (item.nodeName === tag) out.push(item);
    walk(item, tag, out);
  }
}

function normalizeVersion(dir) {
  return /^\d+(?:\.\d+){0,3}$/.test(path.basename(dir)) ? path.basename(dir) : '';
}

function parsePack(file) {
  let text;
  try {
    text = fs.readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  let doc;
  try {
    doc = new DOMParser({ onError: () => {} }).parseFromString(text, 'text/xml');
  } catch {
    return null;
  }
  const root = doc && doc.documentElement;
  if (!root || root.nodeName !== 'package') return null;
  const vendor = childText(root, 'vendor');
  const name = childText(root, 'name');
  const description = childText(root, 'description');
  if (!name) return null;
  const version = normalizeVersion(path.dirname(file)) || childText(root, 'version');
  const pack = `${vendor || 'Keil'}::${name}${version ? '@' + version : ''}`;
  const families = [];
  walk(root, 'family', families);
  const subFamilies = [];
  walk(root, 'subFamily', subFamilies);
  const deviceNodes = [];
  walk(root, 'device', deviceNodes);
  const result = [];
  for (const device of deviceNodes) {
    const deviceName = device.getAttribute('Dname');
    if (!deviceName) continue;
    let family = '';
    let subFamily = '';
    let familyVendor = '';
    let parent = device.parentNode;
    while (parent) {
      if (!subFamily && parent.nodeName === 'subFamily') subFamily = parent.getAttribute('DsubFamily') || '';
      if (!family && parent.nodeName === 'family') {
        family = parent.getAttribute('Dfamily') || '';
        familyVendor = parent.getAttribute('Dvendor') || '';
      }
      parent = parent.parentNode;
    }
    let flash = '';
    let ram = '';
    let iromStart = '';
    let iramStart = '';
    const memories = [];
    walk(device, 'memory', memories);
    for (const memory of memories) {
      const memoryName = (memory.getAttribute('name') || memory.getAttribute('id') || '').toUpperCase();
      const size = memory.getAttribute('size') || childText(memory, 'size');
      const start = memory.getAttribute('start') || childText(memory, 'start');
      if (!flash && (memoryName.includes('IROM') || memoryName.includes('FLASH'))) { flash = size; iromStart = start; }
      if (!ram && (memoryName.includes('IRAM') || memoryName.includes('RAM'))) { ram = size; iramStart = start; }
    }
    const compileNodes = [];
    walk(device, 'compile', compileNodes);
    const debugNodes = [];
    walk(device, 'debug', debugNodes);
    const algorithmNodes = [];
    walk(device, 'algorithm', algorithmNodes);
    const processorNodes = [];
    walk(device, 'processor', processorNodes);
    result.push({
      name: deviceName,
      vendor: (device.getAttribute('Dvendor') || familyVendor || vendor || '').replace(/:\d+$/, ''),
      family,
      subFamily,
      flash,
      ram,
      iromStart,
      iramStart,
      header: compileNodes[0] ? (compileNodes[0].getAttribute('header') || '') : '',
      define: compileNodes[0] ? (compileNodes[0].getAttribute('define') || '') : '',
      svd: debugNodes[0] ? (debugNodes[0].getAttribute('svd') || '') : '',
      algorithm: algorithmNodes[0] ? (algorithmNodes[0].getAttribute('name') || '') : '',
      core: processorNodes[0] ? (processorNodes[0].getAttribute('Dcore') || '') : '',
      clock: processorNodes[0] ? (processorNodes[0].getAttribute('Dclock') || '') : '',
      description,
      pack,
      version,
    });
  }
  return result;
}

function packRoots(uv4Path) {
  const roots = [];
  if (uv4Path) roots.push(path.join(path.dirname(path.dirname(uv4Path)), 'PACK'));
  if (process.env.LOCALAPPDATA) roots.push(path.join(process.env.LOCALAPPDATA, 'Arm', 'Packs'));
  if (process.env.APPDATA) roots.push(path.join(process.env.APPDATA, 'Arm', 'Packs'));
  return roots;
}

function detectDevices(uv4Path) {
  const files = [];
  for (const root of packRoots(uv4Path)) {
    if (!fs.existsSync(root)) continue;
    const stack = [root];
    while (stack.length) {
      const dir = stack.pop();
      let entries;
      try {
        entries = fs.readdirSync(dir, { withFileTypes: true });
      } catch {
        continue;
      }
      for (const entry of entries) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          if (/^\.(?:Download|Web|cache)$/i.test(entry.name)) continue;
          stack.push(full);
        } else if (entry.isFile() && /\.pdsc$/i.test(entry.name)) {
          files.push(full);
        }
      }
    }
  }
  const byName = new Map();
  for (const file of files) {
    const devices = parsePack(file);
    if (!devices) continue;
    for (const device of devices) {
      if (!byName.has(device.name)) byName.set(device.name, device);
    }
  }
  return Array.from(byName.values()).sort((a, b) => a.name.localeCompare(b.name));
}

module.exports = { detectDevices, parsePack };

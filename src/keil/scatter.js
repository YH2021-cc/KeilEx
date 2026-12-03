'use strict';

const fs = require('fs');
const path = require('path');

function findScatterFiles(root, limit = 200) {
  const result = [];
  if (!root) return result;
  const stack = [root];
  while (stack.length && result.length < limit) {
    const dir = stack.pop();
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (result.length >= limit) break;
      if (entry.name === '.git' || entry.name === 'node_modules') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        stack.push(full);
      } else if (entry.isFile() && /\.sct$/i.test(entry.name)) {
        result.push(path.relative(root, full).replace(/\\/g, '\\'));
      }
    }
  }
  return result.sort((a, b) => a.localeCompare(b));
}

module.exports = { findScatterFiles };

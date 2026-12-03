'use strict';

const fs = require('fs');
const path = require('path');

const KNOWN = [
  { name: 'ULINK2/ME Cortex Debugger', dll: 'BIN\\UL2CM3.dll', index: '0' },
  { name: 'ULINK Pro Cortex Debugger', dll: 'BIN\\ULP2CM3.dll', index: '1' },
  { name: 'ULINKplus Debugger', dll: 'BIN\\ULPL2CM3.dll', index: '2' },
  { name: 'CMSIS-DAP Debugger', dll: 'BIN\\CMSIS_AGDI.dll', index: '3' },
  { name: 'J-LINK / J-TRACE Cortex', dll: 'Segger\\JL2CM3.dll', index: '4' },
  { name: 'Models Cortex-M Debugger', dll: 'BIN\\SarmCM3.dll', index: '5' },
  { name: 'ST-Link Debugger', dll: 'STLink\\ST-LINKIII-KEIL_SWO.dll', index: '6' },
  { name: 'NU-Link Debugger', dll: 'BIN\\NuLink.dll', index: '7' },
  { name: 'Pemicrio Debugger', dll: 'BIN\\Pemicrio.dll', index: '8' },
  { name: 'SiLabs UDA Debugger', dll: 'BIN\\SiLabs.dll', index: '9' },
  { name: 'Altera Blaster Cortex Debugger', dll: 'BIN\\AlteraBlaster.dll', index: '10' },
  { name: 'TI XDS Debugger', dll: 'TI_XDS\\XDS2CM3.dll', index: '11' },
];

function fileExists(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function detectDebuggers(uv4Path) {
  const found = [];
  if (!uv4Path) return found;
  const root = path.dirname(path.dirname(uv4Path));
  const arm = path.join(root, 'ARM');
  for (const item of KNOWN) {
    const full = path.join(arm, item.dll);
    if (fileExists(full)) found.push({ ...item, path: full });
  }
  return found;
}

module.exports = { detectDebuggers, KNOWN };

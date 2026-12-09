(function () {
  'use strict';

  const api = typeof acquireVsCodeApi === 'function'
    ? acquireVsCodeApi()
    : { postMessage: function () {}, getState: function () { return null; }, setState: function () {} };

  const initial = window.__KEIL__ || { tabs: [], fields: [], language: 'zh' };
  const fieldsById = {};
  (initial.fields || []).forEach(function (field) { fieldsById[field.id] = field; });
  const tabs = (initial.tabs || []).filter(function (tab) { return tab.id !== 'advanced'; });

  const state = {
    data: initial,
    fieldsById,
    tabs,
    activeTab: 'target',
    values: {},
    dirty: false,
    busy: false,
    banner: null,
    controls: {},
    compilers: initial.compilers || [],
    driverSetup: initial.driverSetup || null,
    driverBase: null,
    driverUnsupportedChanged: false,
    includePaths: [],
    selectedPath: 0,
    pathList: null,
    driver: {
      connect: 'Normal',
      reset: 'Autodetect',
      erase: 'sectors',
      program: true,
      verify: true,
      resetRun: true,
      ramStart: '0x20000000',
      ramSize: '0x00001000',
      algorithmStart: '',
      algorithmSize: '',
      algorithm: '',
    },
  };

  const app = document.getElementById('app');
  app.className = 'win';
  const icons = {
    wand: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 13l7-7"/><path d="M8.6 3.2l1-1 3.2 3.2-1 1z"/><path d="M11.4 5.4l1.8 1.8"/><path d="M3 3.2v2M2 4.2h2M12.2 12v2M11.2 13h2"/></svg>',
    info: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35"><circle cx="8" cy="8" r="6"/><path d="M8 7v4M8 5.1v.1" stroke-linecap="round"/></svg>',
    check: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M2.8 8.4l3.1 3.1 7.3-7.3"/></svg>',
    code: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M5.5 4L2 8l3.5 4M10.5 4L14 8l-3.5 4"/></svg>',
    folder: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linejoin="round"><path d="M2 4.2h4.1l1.1 1.5H14v6.9H2z"/><path d="M2 6h12" opacity=".65"/></svg>',
    open: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.35" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 3H3v10h10V9.5"/><path d="M9 2.5h4.5V7M13.5 2.5L7.8 8.2"/></svg>',
    chev: '<svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M4 6l4 4 4-4"/></svg>',
  };

  function h(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }
  function hc(tag, className, children) {
    const node = h(tag, className);
    (children || []).forEach(function (child) {
      if (child) node.appendChild(child);
    });
    return node;
  }
  function iconSvg(markup) {
    const span = h('span');
    span.innerHTML = markup;
    return span.firstChild;
  }
  function label(key, fallback) {
    const dict = (state.data && state.data.strings) || {};
    return dict[key] || fallback;
  }
  function escapeHtml(value) {
    return String(value == null ? '' : value)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
  }
  function fieldOf(id) { return state.fieldsById[id] || null; }
  function valueOf(id) {
    if (Object.prototype.hasOwnProperty.call(state.values, id)) return state.values[id];
    return fieldOf(id) ? fieldOf(id).value : '';
  }
  function uniqueId(field) { return 'f_' + field.tab + '_' + field.id; }
  function markDirty() {
    if (!state.dirty) {
      state.dirty = true;
      api.postMessage({ type: 'dirty', dirty: true });
    }
    updateFooter();
  }
  function setValue(id, value) {
    state.values[id] = value;
    (state.controls[id] || []).forEach(function (control) {
      if (control === document.activeElement) return;
      if (control.type === 'checkbox') control.checked = !!value;
      else control.value = value == null ? '' : String(value);
    });
    markDirty();
  }

  function buildControl(field) {
    let input;
    if (field.type === 'select') {
      const holder = document.createElement('div');
      holder.className = 'ks-field';
      const value = valueOf(field.id) == null ? '' : String(valueOf(field.id));
      const select = window.KeilSelect.create(holder, {
        id: uniqueId(field),
        value: value,
        disabled: !!field.readonly,
        options: (field.options || []).map(function (opt) {
          return { value: String(opt.value), label: opt.label };
        }),
        onChange: function (next) { setValue(field.id, next); },
      });
      if (!state.controls[field.id]) state.controls[field.id] = [];
      state.controls[field.id].push(select.control);
      return holder;
    }
    if (field.type === 'textarea') {
      input = document.createElement('textarea');
      input.rows = Math.max(2, Number(field.rows) || 2);
      input.value = valueOf(field.id) == null ? '' : String(valueOf(field.id));
      input.spellcheck = false;
    } else {
      input = document.createElement('input');
      input.type = field.type === 'number' ? 'number' : 'text';
      if (field.step) input.step = field.step;
      input.value = valueOf(field.id) == null ? '' : String(valueOf(field.id));
      input.spellcheck = false;
    }
    input.id = uniqueId(field);
    input.dataset.field = field.id;
    input.disabled = !!field.readonly;
    input.addEventListener('input', function () { setValue(field.id, input.value); });
    input.addEventListener('change', function () { setValue(field.id, input.value); });
    if (!state.controls[field.id]) state.controls[field.id] = [];
    state.controls[field.id].push(input);
    return input;
  }

  const FIELD_TIPS = {
    strict: '严格按照 ANSI C 标准编译，不启用编译器扩展。',
    gnu: '启用 GNU 编译器扩展。',
    c99: '启用 C99 语言特性。',
    optimTime: '优先优化执行速度。',
    enumInt: '枚举类型始终使用 int 作为底层容器类型。',
    plainCh: '将 char 视为有符号类型。',
    ropi: '生成只读段位置无关代码。',
    rwpi: '生成读写段位置无关代码。',
    thumb: '使用 Thumb/Thumb-2 指令集。',
    surpInc: '不自动包含编译器默认头文件。',
    oneElfS: '每个函数单独生成一个 ELF 段。',
    splitLS: '拆分 LDM/STM 多寄存器加载与存储。',
    aRopi: '生成只读段位置无关代码。',
    aRwpi: '生成读写段位置无关代码。',
    aThumb: '使用 Thumb/Thumb-2 指令集。',
    aSplitLS: '拆分 LDM/STM 多寄存器加载与存储。',
    aNoWarn: '关闭汇编器警告。',
    aSurpInc: '不自动包含汇编器默认头文件。',
    aUseXO: '使用 .xo 目标文件。',
    swStkChk: '启用软件栈检查。',
    aInterw: '允许 ARM 与 Thumb 代码交互。',
    lRopi: '使只读段位置无关。',
    lRwpi: '使读写段位置无关。',
    noStLib: '链接时不搜索标准库。',
    repFail: "将“可能失败”的条件报告为错误。",
    useFile: '使用指定的 Scatter 文件。',
    umfTarg: '使用目标对话框中的存储布局。',
  };

  function buildCheckbox(field, labelText) {
    const wrap = h('label', 'check' + (field.readonly ? ' readonly' : ''));
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.id = uniqueId(field);
    input.dataset.field = field.id;
    input.checked = !!valueOf(field.id);
    input.disabled = !!field.readonly;
    input.addEventListener('change', function () { setValue(field.id, input.checked); });
    wrap.appendChild(input);
    wrap.appendChild(document.createTextNode(labelText || field.label));
    const tip = field.hint ? (field.hint[state.language] || field.hint.zh) : FIELD_TIPS[field.id];
    if (tip) wrap.title = tip;
    if (!state.controls[field.id]) state.controls[field.id] = [];
    state.controls[field.id].push(input);
    return wrap;
  }

  function section(title, children, className) {
    const sec = h('div', 'section' + (className ? ' ' + className : ''));
    sec.appendChild(h('h3', null, title));
    (children || []).forEach(function (child) { if (child) sec.appendChild(child); });
    return sec;
  }

  function kfieldset(title, children, className) {
    const box = document.createElement('fieldset');
    box.className = 'kfieldset' + (className ? ' ' + className : '');
    if (title) box.appendChild(h('legend', null, title));
    (children || []).forEach(function (child) { if (child) box.appendChild(child); });
    return box;
  }

  function krow(id, labelText, options) {
    const field = fieldOf(id);
    if (!field) return null;
    const opts = options || {};
    const row = h('div', 'krow' + (field.type === 'textarea' || opts.wide ? ' kwide' : ''));
    row.appendChild(h('label', null, labelText || field.label));
    row.appendChild(buildControl(field));
    return row;
  }

  function kchecks(ids, columns) {
    const box = h('div', 'kchecks' + (columns === 2 ? ' two' : ''));
    (ids || []).forEach(function (id) {
      const node = checkField(id);
      if (node) box.appendChild(node);
    });
    return box;
  }

  function kstatic(labelText, value) {
    const row = h('div', 'krow kstatic');
    row.appendChild(h('label', null, labelText));
    row.appendChild(h('div', 'kvalue', value == null ? '' : String(value)));
    return row;
  }

  function v3Section(title, children, className, meta) {
    const sec = h('div', 'section' + (className ? ' ' + className : ''));
    if (title) {
      const head = h('div', 'section-head');
      head.appendChild(h('h2', null, title));
      if (meta) head.appendChild(h('span', 'meta', meta));
      sec.appendChild(head);
    }
    (children || []).forEach(function (child) { if (child) sec.appendChild(child); });
    return sec;
  }

  function v3Field(id, text) {
    const field = fieldOf(id);
    if (!field) return null;
    const row = h('div', 'field');
    row.appendChild(h('label', null, text || field.label));
    row.appendChild(buildControl(field));
    return row;
  }

  function v3Input(id) {
    const field = fieldOf(id);
    const input = document.createElement('input');
    input.type = 'text';
    input.value = valueOf(id) == null ? '' : String(valueOf(id));
    input.id = uniqueId(field);
    input.dataset.field = id;
    input.addEventListener('input', function () { setValue(id, input.value); });
    if (!state.controls[id]) state.controls[id] = [];
    state.controls[id].push(input);
    return input;
  }

  function radioField(id, text, name, others) {
    const field = fieldOf(id);
    const label = h('label', 'check');
    const input = document.createElement('input');
    input.type = 'radio';
    input.name = name;
    input.checked = !!valueOf(id);
    input.id = uniqueId(field);
    input.dataset.field = id;
    input.addEventListener('change', function () {
      setValue(id, true);
      (others || []).forEach(function (other) { setValue(other, false); });
    });
    if (!state.controls[id]) state.controls[id] = [];
    state.controls[id].push(input);
    label.appendChild(input);
    label.appendChild(document.createTextNode(' ' + text));
    return label;
  }

  function tipCheck(id, english, tip) {
    const field = fieldOf(id);
    if (!field) return null;
    const label = h('label', 'check');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!valueOf(id);
    input.id = uniqueId(field);
    input.dataset.field = id;
    input.addEventListener('change', function () { setValue(id, input.checked); });
    if (!state.controls[id]) state.controls[id] = [];
    state.controls[id].push(input);
    label.appendChild(input);
    const span = h('span', 'tip', english);
    span.dataset.tip = tip;
    label.appendChild(span);
    return label;
  }

  function rowField(id, options) {
    const field = fieldOf(id);
    if (!field) return null;
    const opts = options || {};
    const wide = field.type === 'textarea' || opts.wide;
    const row = h('div', 'row' + (wide ? ' wide' : ''));
    const labelEl = h('label', null, opts.label || field.label);
    labelEl.htmlFor = uniqueId(field);
    row.appendChild(labelEl);
    row.appendChild(buildControl(field));
    if (field.hint) row.appendChild(h('div', 'hint', field.hint));
    return row;
  }
  function checkField(id) {
    const field = fieldOf(id);
    return field ? buildCheckbox(field) : null;
  }

  function compilerLabel(raw) {
    const value = String(raw == null ? '' : raw);
    const parts = value.split('::');
    if (parts.length >= 3) return `${parts[2]} ${parts[1]}`;
    return value;
  }

  function compilerRow() {
    const field = fieldOf('compiler');
    if (!field) return null;
    const row = h('div', 'row');
    row.appendChild(h('label', null, field.label));
    const holder = document.createElement('div');
    holder.className = 'ks-field';
    const kindOf = function (c) {
      return /ARMCLANG|clang/i.test(String((c && c.kind) || (c && c.value) || '')) ? 'ARMCLANG' : 'ARMCC';
    };
    const exact = (state.data.compilers || []).slice();
    const current = String(valueOf('compiler') || '');
    if (current && !exact.some(function (c) { return c.value === current; })) {
      exact.push({ value: current, label: compilerLabel(current), kind: kindOf({ value: current }) });
    }
    exact.sort(function (a, b) {
      const ak = kindOf(a) === 'ARMCLANG' ? 0 : 1;
      const bk = kindOf(b) === 'ARMCLANG' ? 0 : 1;
      return ak - bk;
    });
    const armclang = exact.find(function (c) { return kindOf(c) === 'ARMCLANG'; });
    const armcc = exact.find(function (c) { return kindOf(c) === 'ARMCC'; });
    const options = [];
    if (armclang) {
      options.push({
        value: '__default_armclang__',
        label: 'Use default compiler version 6',
        description: '自动选择本机 ARM Compiler 6',
        real: armclang.value,
        kind: 'ARMCLANG',
      });
    }
    if (armcc) {
      options.push({
        value: '__default_armcc__',
        label: 'Use default compiler version 5',
        description: '自动选择本机 ARM Compiler 5',
        real: armcc.value,
        kind: 'ARMCC',
      });
    }
    exact.forEach(function (c) {
      options.push({
        value: String(c.value),
        label: c.label || compilerLabel(c.value),
        description: kindOf(c) === 'ARMCLANG' ? 'Arm Compiler 6 · 已安装' : '经典 ARM Compiler · 已安装',
        badge: kindOf(c),
        badgeKind: kindOf(c) === 'ARMCLANG' ? 'armclang' : 'armcc',
        kind: kindOf(c),
        real: c.value,
      });
    });
    if (!options.length) options.push({ value: current, label: compilerLabel(current) || '—', real: current, kind: 'ARMCC' });
    const currentKind = kindOf({ value: current });
    const currentDefault = options.find(function (o) { return o.value === '__default_' + currentKind.toLowerCase() + '__'; });
    const displayValue = currentDefault ? currentDefault.value : (current || options[0].value);
    if (!current && currentDefault) state.values.compiler = currentDefault.real;
    const select = window.KeilSelect.create(holder, {
      id: 'compilerSelect',
      value: displayValue,
      options: options,
      onChange: function (next) {
        const chosen = options.find(function (o) { return o.value === next; });
        const actual = chosen && chosen.real ? chosen.real : next;
        state.values.compiler = actual;
        markDirty();
      },
    });
    if (!state.controls.compiler) state.controls.compiler = [];
    state.controls.compiler.push(select.control);
    row.appendChild(holder);
    row.appendChild(h('div', 'hint', label('compilerHint', '自动识别本机已安装的 ARMCC / ARMCLANG；默认项会选择对应版本，切换后写入 pCCUsed 和 uAC6。')));
    return row;
  }

  function memorySection(title, prefix, name, name2) {
    const start = fieldOf(prefix + 'Start');
    const size = fieldOf(prefix + 'Size');
    if (!start || !size) return null;
    const sec = kfieldset(title, []);
    const head = h('div', 'mem-grid head');
    head.appendChild(h('span'));
    head.appendChild(h('span', null, label('startAddress', '起始地址')));
    head.appendChild(h('span', null, label('size', '大小')));
    sec.appendChild(head);
    const row1 = h('div', 'mem-grid');
    const enable = fieldOf(prefix + 'Enable');
    if (enable) row1.appendChild(buildCheckbox(enable, name));
    else row1.appendChild(h('span'));
    row1.appendChild(buildControl(start));
    row1.appendChild(buildControl(size));
    sec.appendChild(row1);
    const row2 = h('div', 'mem-grid');
    const disabled = h('label', 'check readonly');
    const cb = document.createElement('input');
    cb.type = 'checkbox';
    cb.disabled = true;
    disabled.appendChild(cb);
    disabled.appendChild(document.createTextNode(name2));
    row2.appendChild(disabled);
    const empty1 = document.createElement('input');
    empty1.disabled = true;
    empty1.placeholder = '—';
    const empty2 = document.createElement('input');
    empty2.disabled = true;
    empty2.placeholder = '—';
    row2.appendChild(empty1);
    row2.appendChild(empty2);
    sec.appendChild(row2);
    return sec;
  }

  function buildTargetPanel() {
    const panel = h('div', 'panel active');
    panel.dataset.tab = 'target';
    const top = h('div', 'two-col');
    top.appendChild(v3Section('器件', [
      v3Field('xtal'), v3Field('rtos'), v3Field('sfdFile'),
    ]));
    const cpuText = String(valueOf('cpu') || '');
    const deviceText = String(valueOf('device') || '');
    const fpuKind = /FPU3\(DFPU\)/i.test(cpuText) ? 'double'
      : (/FPU3\(SFPU\)|FPU2/i.test(cpuText) || /CORTEX-M(?:4|7|33|35P|55|85)/i.test(cpuText)
        || /STM32F4|STM32F7|STM32H7|STM32G4|STM32L4|STM32L5|STM32U5/i.test(deviceText) ? 'single' : '');
    const codeChildren = [compilerRow(), checkField('microLib'), checkField('bigEndian'), checkField('crossModule')];
    if (fpuKind) {
      const fpuField = fieldOf('fpuMode');
      if (fpuField) {
        const row = h('div', 'field');
        row.appendChild(h('label', null, 'Floating Point Hardware'));
        const holder = h('div', 'select-wrap');
        const host = h('div', 'ks-host');
        holder.appendChild(host);
        const options = [{ value: '0', label: 'Not Used' }, { value: '2', label: 'Single Precision' }];
        if (fpuKind === 'double') options.push({ value: '3', label: 'Double Precision' });
        window.KeilSelect.create(host, {
          value: String(valueOf('fpuMode') || '0'),
          options: options,
          onChange: function (value) { setValue('fpuMode', value); },
        });
        row.appendChild(holder);
        codeChildren.push(row);
      }
    }
    top.appendChild(v3Section('代码生成', codeChildren));
    const memStack = h('div', 'mem-stack');
    const memRow = function (labelText, startId, sizeId, enableId, onchip, startup) {
      const row = h('div', 'mem-row' + (onchip ? ' onchip' : ''));
      const first = h('span');
      if (enableId && fieldOf(enableId)) first.appendChild(buildCheckbox(fieldOf(enableId), ' '));
      else { const cb = document.createElement('input'); cb.type = 'checkbox'; cb.disabled = true; first.appendChild(cb); }
      row.appendChild(first);
      const second = h('span'); const cb2 = document.createElement('input'); cb2.type = 'checkbox'; cb2.disabled = true; second.appendChild(cb2); row.appendChild(second);
      row.appendChild(h('span', 'mem-label', labelText));
      if (startId && fieldOf(startId)) row.appendChild(buildControl(fieldOf(startId)));
      else { const input = document.createElement('input'); input.type = 'text'; input.disabled = true; row.appendChild(input); }
      if (sizeId && fieldOf(sizeId)) row.appendChild(buildControl(fieldOf(sizeId)));
      else { const input = document.createElement('input'); input.type = 'text'; input.disabled = true; row.appendChild(input); }
      const last = h('span', 'radio-dot');
      const radio = document.createElement('input');
      radio.type = startup ? 'radio' : 'checkbox';
      radio.disabled = true;
      radio.checked = !!startup;
      last.appendChild(radio);
      row.appendChild(last);
      return row;
    };
    const rom = v3Section('只读存储区', [], 'mem-card');
    const romTable = h('div', 'mem-table');
    const romHead = h('div', 'mem-head');
    ['默认', 'off-chip', '', 'Start', 'Size', 'Startup'].forEach(function (t) { romHead.appendChild(h('span', null, t)); });
    romTable.appendChild(romHead);
    romTable.appendChild(memRow('ROM1', '', '', '', false, false));
    romTable.appendChild(memRow('ROM2', '', '', '', false, false));
    romTable.appendChild(memRow('ROM3', '', '', '', false, false));
    romTable.appendChild(h('div', 'subhead', 'on-chip'));
    romTable.appendChild(memRow('IROM1', 'iromStart', 'iromSize', 'iromEnable', true, true));
    romTable.appendChild(memRow('IROM2', '', '', '', false, false));
    rom.appendChild(romTable);
    const ram = v3Section('读写存储区', [], 'mem-card');
    const ramTable = h('div', 'mem-table');
    const ramHead = h('div', 'mem-head');
    ['默认', 'off-chip', '', 'Start', 'Size', 'NoInit'].forEach(function (t) { ramHead.appendChild(h('span', null, t)); });
    ramTable.appendChild(ramHead);
    ramTable.appendChild(memRow('RAM1', '', '', '', false, false));
    ramTable.appendChild(memRow('RAM2', '', '', '', false, false));
    ramTable.appendChild(memRow('RAM3', '', '', '', false, false));
    ramTable.appendChild(h('div', 'subhead', 'on-chip'));
    ramTable.appendChild(memRow('IRAM1', 'iramStart', 'iramSize', 'iramEnable', true, false));
    ramTable.appendChild(memRow('IRAM2', '', '', '', false, false));
    ram.appendChild(ramTable);
    memStack.appendChild(rom);
    memStack.appendChild(ram);
    panel.appendChild(top);
    panel.appendChild(memStack);
    return panel;
  }

  function buildDevicePanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'device';
    const device = String(valueOf('device') || '');
    const vendor = String(valueOf('vendor') || '');
    const toolset = String(valueOf('toolset') || 'ARM');
    const rawPack = String(valueOf('packId') || '');
    const packMatch = /^([^.:]+)\.(.+?)\.(\d+(?:\.\d+)+)$/.exec(rawPack) || /^([^:]+)::(.+?)@(.+)$/.exec(rawPack);
    const packDisplay = packMatch ? `${packMatch[1]}::${packMatch[2]}@${packMatch[3]}` : (rawPack || '—');
    const packBar = v3Section('Software Packs', [
      (function () {
        const holder = h('div', 'select-wrap ks-host-wrap');
        const host = h('div', 'ks-host');
        holder.appendChild(host);
        window.KeilSelect.create(host, {
          value: 'Software Packs',
          options: [{ value: 'Software Packs', label: 'Software Packs' }],
          onChange: function () {},
        });
        return holder;
      })(),
    ]);
    const left = v3Section('', []);
    const kv = function (name, value, cls) {
      const row = h('div', 'kv');
      row.appendChild(h('span', null, name));
      row.appendChild(h('b', cls || null, value));
      return row;
    };
    left.appendChild(kv('Vendor', vendor));
    left.appendChild(kv('Device', device, 'device-name'));
    left.appendChild(kv('Toolset', toolset));
    const searchField = h('div', 'field');
    searchField.style.gridTemplateColumns = '58px 1fr';
    searchField.style.marginTop = '10px';
    searchField.appendChild(h('label', null, 'Search'));
    const search = document.createElement('input');
    search.type = 'text';
    search.id = 'deviceSearch';
    search.placeholder = 'Search devices...';
    searchField.appendChild(search);
    left.appendChild(searchField);
    const right = v3Section('Software Pack', []);
    const packBox = h('div', 'pack');
    const packLine = h('div', 'pack-line');
    packLine.appendChild(h('span', null, 'Pack:'));
    packLine.appendChild(h('b', 'pack-name', packDisplay));
    packBox.appendChild(packLine);
    const urlLine = h('div', 'pack-line');
    urlLine.appendChild(h('span', null, 'URL:'));
    const link = document.createElement('a');
    link.href = '#';
    link.textContent = 'https://www.keil.com/pack/';
    urlLine.appendChild(link);
    packBox.appendChild(urlLine);
    right.appendChild(packBox);
    const layout = h('div', 'device-layout');
    layout.appendChild(left);
    layout.appendChild(right);
    panel.appendChild(packBar);
    panel.appendChild(layout);
    return panel;
  }

  function buildListingPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'listing';
    const sec = v3Section('', []);
    const toolbar = h('div', 'toolbar');
    const folder = h('button', 'icon-btn', '选择列表文件夹…');
    folder.type = 'button';
    folder.addEventListener('click', function () { api.postMessage({ type: 'browseFolder', kind: 'listing' }); });
    toolbar.appendChild(folder);
    const tools = h('div');
    tools.style.display = 'flex';
    tools.style.gap = '18px';
    tools.style.alignItems = 'center';
    const widthField = h('div', 'field');
    widthField.style.gridTemplateColumns = '72px 80px';
    widthField.style.margin = '0';
    widthField.appendChild(h('label', null, 'Page Width'));
    widthField.appendChild(buildControl(fieldOf('pageWidth')));
    tools.appendChild(widthField);
    const lengthField = h('div', 'field');
    lengthField.style.gridTemplateColumns = '76px 80px';
    lengthField.style.margin = '0';
    lengthField.appendChild(h('label', null, 'Page Length'));
    lengthField.appendChild(buildControl(fieldOf('pageLength')));
    tools.appendChild(lengthField);
    toolbar.appendChild(tools);
    sec.appendChild(toolbar);
    sec.appendChild(h('div', 'divider'));
    const inner = function (children) {
      const box = h('div', 'section');
      box.style.background = '#171c20';
      box.style.padding = '11px 13px';
      (children || []).forEach(function (c) { if (c) box.appendChild(c); });
      return box;
    };
    const asm = checkField('asmListing');
    asm.appendChild(h('span', 'mono listing-path', '  .\\build\\Keil\\*.lst'));
    const asmBox = inner([asm]);
    const xref = checkField('asmListingXref');
    const xrefWrap = h('div'); xrefWrap.style.paddingLeft = '22px'; xrefWrap.appendChild(xref);
    asmBox.appendChild(xrefWrap);
    sec.appendChild(asmBox);
    const c = checkField('cListing');
    c.appendChild(h('span', 'mono listing-path', '  .\\build\\Keil\\*.txt'));
    const pre = checkField('cPreListing');
    pre.appendChild(h('span', 'mono listing-path', '  .\\build\\Keil\\*.i'));
    sec.appendChild(inner([c, pre]));
    const linker = checkField('linkerListing');
    linker.appendChild(h('span', 'mono listing-path', '  .\\build\\Keil\\' + (valueOf('outputName') || 'project') + '.map'));
    const linkerBox = inner([linker]);
    const grid = h('div', 'check-grid');
    grid.style.marginTop = '4px';
    ['linkerMemoryMap', 'linkerSymbols', 'linkerSizeInfo', 'linkerCallgraph', 'linkerXref', 'linkerTotals', 'linkerUnused', 'linkerVeneers'].forEach(function (id) {
      const node = checkField(id);
      if (!node) return;
      const input = node.querySelector('input');
      if (input) { input.checked = true; input.disabled = false; input.style.pointerEvents = 'none'; }
      state.values[id] = true;
      grid.appendChild(node);
    });
    linkerBox.appendChild(grid);
    linkerBox.style.marginBottom = '0';
    sec.appendChild(linkerBox);
    panel.appendChild(sec);
    return panel;
  }

  function buildOutputPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'output';
    const sec = v3Section('', []);
    const toolbar = h('div', 'toolbar');
    const left = h('div', 'left');
    const folder = h('button', 'icon-btn', '选择对象文件夹…');
    folder.type = 'button';
    folder.addEventListener('click', function () { api.postMessage({ type: 'browseFolder', kind: 'output' }); });
    left.appendChild(folder);
    toolbar.appendChild(left);
    const nameField = h('div', 'field');
    nameField.style.gridTemplateColumns = '110px 260px';
    nameField.style.margin = '0';
    nameField.appendChild(h('label', null, '可执行文件名'));
    nameField.appendChild(buildControl(fieldOf('outputName')));
    toolbar.appendChild(nameField);
    sec.appendChild(toolbar);
    sec.appendChild(h('div', 'divider'));
    const executable = radioField('createExecutable', '创建可执行文件：', 'outmode', ['createLib']);
    executable.appendChild(h('span', 'mono output-path', valueOf('outputDirectory') || ''));
    sec.appendChild(executable);
    const checks = h('div', 'output-checks');
    ['debugInfo', 'createHex', 'browseInfo', 'createBatch'].forEach(function (id) { const node = checkField(id); if (node) checks.appendChild(node); });
    sec.appendChild(checks);
    sec.appendChild(h('div', 'divider'));
    const library = radioField('createLib', '创建库：', 'outmode', ['createExecutable']);
    library.appendChild(h('span', 'mono output-path', (valueOf('outputDirectory') || '') + (valueOf('outputName') || '') + '.lib'));
    sec.appendChild(library);
    panel.appendChild(sec);
    return panel;
  }

  function buildAsmPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'asm';
    panel.appendChild(v3Section('Conditional Assembly', [
      v3Field('aDefine', 'Define'), v3Field('aUndefine', 'Undefine'),
    ]));
    const grid = h('div', 'check-grid two');
    [
      ['aRopi', 'Read-Only Position Independent', '生成只读段位置无关代码。'],
      ['aSplitLS', 'Split Load and Store Multiple', '拆分 LDM/STM 多寄存器加载与存储。'],
      ['aRwpi', 'Read-Write Position Independent', '生成读写段位置无关代码。'],
      ['aUseXO', 'Use .xo File', '使用 .xo 目标文件。'],
      ['aThumb', 'Thumb Mode', '使用 Thumb/Thumb-2 指令集。'],
      ['aSurpInc', 'No Auto Includes', '不自动包含汇编器默认头文件。'],
      ['aNoWarn', 'No Warnings', '关闭汇编器警告。'],
    ].forEach(function (item) {
      const node = tipCheck(item[0], item[1], item[2]);
      if (node) grid.appendChild(node);
    });
    panel.appendChild(v3Section('Language / Code Generation', [grid]));
    const path = v3Section('', [], 'path-card');
    const includeRow = h('div', 'path-row');
    includeRow.appendChild(h('label', null, 'Include Paths'));
    includeRow.appendChild(v3Input('aInclude'));
    const browse = h('button', 'icon-btn', '…');
    browse.type = 'button';
    browse.title = label('browseInclude', '选择文件夹并加入 Include Paths');
    browse.addEventListener('click', function () {
      api.postMessage({ type: 'browseInclude', insert: false, field: 'aInclude' });
    });
    includeRow.appendChild(browse);
    path.appendChild(includeRow);
    const miscRow = h('div', 'path-row');
    miscRow.appendChild(h('label', null, 'Misc Controls'));
    miscRow.appendChild(v3Input('aMisc'));
    miscRow.appendChild(h('span'));
    path.appendChild(miscRow);
    const codeRow = h('div', 'path-row');
    codeRow.appendChild(h('label', null, 'Assembler control string'));
    const code = document.createElement('textarea');
    code.readOnly = true;
    code.value = '-cpu Cortex-M3 -g -apcs=interwork -pd "__MICROLIB SETA 1"';
    codeRow.appendChild(code);
    codeRow.appendChild(h('span'));
    path.appendChild(codeRow);
    panel.appendChild(path);
    return panel;
  }

  function buildLinkerPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'linker';
    const first = v3Section('', []);
    const useTarget = checkField('umfTarg');
    if (useTarget) first.appendChild(useTarget);
    const cols = h('div', 'two-col');
    cols.style.marginTop = '9px';
    const left = h('div');
    left.appendChild(v3Field('xoBase', 'X/O Base'));
    left.appendChild(v3Field('textAddressRange', 'R/O Base'));
    left.appendChild(v3Field('dataAddressRange', 'R/W Base'));
    left.appendChild(v3Field('disabledWarnings', 'disable Warnings'));
    const right = h('div');
    ['lRwpi', 'lRopi', 'noStLib', 'repFail'].forEach(function (id) {
      const node = checkField(id);
      if (node) right.appendChild(node);
    });
    cols.appendChild(left); cols.appendChild(right); first.appendChild(cols);
    panel.appendChild(first);
    const scatter = v3Section('', [], 'scatter-card');
    const row = h('div', 'path-row scatter');
    row.appendChild(h('label', null, 'Scatter File'));
    const ctl = h('div', 'ctl');
    const holder = h('div', 'select-wrap scatter-select');
    const host = h('div', 'ks-host');
    holder.appendChild(host);
    const current = String(valueOf('scatterFile') || '');
    const files = (state.data.scatterFiles || []).slice();
    if (current && files.indexOf(current) < 0) files.unshift(current);
    const scatterSelect = window.KeilSelect.create(host, {
      value: current,
      options: files.map(function (file) { return { value: file, label: file || '(none)' }; }),
      onChange: function (value) { setValue('scatterFile', value); },
    });
    if (!state.controls.scatterFile) state.controls.scatterFile = [];
    state.controls.scatterFile.push(scatterSelect.control);
    ctl.appendChild(holder);
    const browse = h('button', 'icon-btn', '…');
    browse.type = 'button';
    browse.addEventListener('click', function () { api.postMessage({ type: 'browseScatter' }); });
    ctl.appendChild(browse);
    const edit = h('button', 'icon-btn', 'Edit…');
    edit.type = 'button';
    edit.addEventListener('click', function () { api.postMessage({ type: 'openFile', path: valueOf('scatterFile') || '' }); });
    ctl.appendChild(edit);
    row.appendChild(ctl); row.appendChild(h('span')); scatter.appendChild(row);
    const syncScatterEnabled = function () {
      const checked = !!valueOf('umfTarg');
      holder.style.opacity = checked ? '0.45' : '1';
      holder.style.pointerEvents = checked ? 'none' : '';
      browse.disabled = checked;
      edit.disabled = checked;
    };
    if (useTarget) {
      const input = useTarget.querySelector('input');
      if (input) input.addEventListener('change', syncScatterEnabled);
      syncScatterEnabled();
    }
    const miscRow = h('div', 'path-row');
    miscRow.appendChild(h('label', null, 'Misc controls'));
    miscRow.appendChild(v3Input('linkerMisc'));
    miscRow.appendChild(h('span'));
    scatter.appendChild(miscRow);
    const codeRow = h('div', 'path-row');
    codeRow.appendChild(h('label', null, 'Linker control string'));
    const code = document.createElement('textarea');
    code.readOnly = true;
    code.value = '--cpu Cortex-M3 *.o\n--library_type=microlib --strict --scatter ".\\build\\Keil\\' + (valueOf('outputName') || 'project') + '.sct"';
    codeRow.appendChild(code); codeRow.appendChild(h('span')); scatter.appendChild(codeRow);
    panel.appendChild(scatter);
    return panel;
  }


  function buildGenericPanel(tab) {
    const panel = h('div', 'panel');
    panel.dataset.tab = tab.id;
    const fields = (state.data.fields || []).filter(function (f) { return f.tab === tab.id; });
    if (!fields.length) {
      panel.appendChild(h('div', 'empty', label('noFields', '这个页签暂时没有可编辑字段。')));
      return panel;
    }
    let currentGroup = null;
    let sec = null;
    fields.forEach(function (field) {
      if (field.group !== currentGroup) {
        currentGroup = field.group;
        sec = v3Section(field.group || '');
        panel.appendChild(sec);
      }
      if (!sec) return;
      const node = field.type === 'checkbox' ? checkField(field.id) : v3Field(field.id);
      if (node) sec.appendChild(node);
    });
    return panel;
  }

  function pathRow(pathValue, index) {
    const row = h('div', 'path-row' + (index === state.selectedPath ? ' sel' : ''));
    row.title = pathValue;
    row.appendChild(iconSvg(icons.folder));
    row.appendChild(h('span', null, pathValue));
    const open = h('button', 'path-open');
    open.type = 'button';
    open.title = label('openPath', '打开路径');
    open.appendChild(iconSvg(icons.open));
    open.addEventListener('click', function (event) {
      event.stopPropagation();
      api.postMessage({ type: 'openIncludePath', path: pathValue });
    });
    row.appendChild(open);
    row.addEventListener('click', function () { state.selectedPath = index; refreshPathList(); });
    row.addEventListener('dblclick', function () { api.postMessage({ type: 'openIncludePath', path: pathValue }); });
    return row;
  }

  function refreshPathList() {
    if (!state.pathList) return;
    state.pathList.textContent = '';
    state.includePaths.forEach(function (pathValue, index) {
      state.pathList.appendChild(pathRow(pathValue, index));
    });
  }

  function syncIncludePaths() {
    setValue('cInclude', state.includePaths.join(';'));
  }

  function appendIncludePaths(paths, insert, fieldId) {
    const target = fieldId === 'aInclude' ? 'aInclude' : 'cInclude';
    const clean = (paths || []).map(function (p) { return String(p == null ? '' : p).trim(); }).filter(Boolean);
    if (!clean.length) return;
    const keyOf = function (p) { return String(p).replace(/\//g, '\\').toLowerCase(); };
    const current = target === 'cInclude'
      ? state.includePaths.slice()
      : String(valueOf('aInclude') || '').split(';').map(function (s) { return s.trim(); }).filter(Boolean);
    const seen = {};
    current.forEach(function (p) { seen[keyOf(p)] = true; });
    const added = clean.filter(function (p) {
      const key = keyOf(p);
      if (seen[key]) return false;
      seen[key] = true;
      return true;
    });
    if (!added.length) {
      showToast(label('includePathExists', '该文件夹已在 Include Paths 中'));
      return;
    }
    let next;
    if (insert && target === 'cInclude') {
      const at = Math.max(0, Math.min(state.selectedPath + 1, current.length));
      next = current.slice(0, at).concat(added, current.slice(at));
      state.selectedPath = at + added.length - 1;
    } else {
      next = current.concat(added);
      if (target === 'cInclude') state.selectedPath = next.length - 1;
    }
    if (target === 'cInclude') {
      state.includePaths = next;
      setValue('cInclude', next.join(';'));
      refreshPathList();
    } else {
      setValue('aInclude', next.join(';'));
    }
    showToast(label('includeAdded', '已加入 Include Paths：') + added.length);
  }

  function buildPathEditor() {
    const wrap = h('div', 'path-editor');
    const tools = h('div', 'path-tools');
    const add = function (text, action) {
      const btn = h('button', null, text);
      btn.type = 'button';
      btn.addEventListener('click', action);
      tools.appendChild(btn);
    };
    add(label('newPath', '新建'), function () { api.postMessage({ type: 'browseInclude', insert: false }); });
    add(label('insertPath', '插入'), function () { api.postMessage({ type: 'browseInclude', insert: true }); });
    add(label('deletePath', '删除'), function () {
      if (state.selectedPath >= 0 && state.selectedPath < state.includePaths.length) {
        state.includePaths.splice(state.selectedPath, 1);
        state.selectedPath = Math.max(0, Math.min(state.selectedPath, state.includePaths.length - 1));
        syncIncludePaths();
        refreshPathList();
      }
    });
    add(label('moveUp', '上移'), function () {
      const i = state.selectedPath;
      if (i > 0 && i < state.includePaths.length) {
        const tmp = state.includePaths[i - 1];
        state.includePaths[i - 1] = state.includePaths[i];
        state.includePaths[i] = tmp;
        state.selectedPath = i - 1;
        syncIncludePaths();
        refreshPathList();
      }
    });
    add(label('moveDown', '下移'), function () {
      const i = state.selectedPath;
      if (i >= 0 && i < state.includePaths.length - 1) {
        const tmp = state.includePaths[i + 1];
        state.includePaths[i + 1] = state.includePaths[i];
        state.includePaths[i] = tmp;
        state.selectedPath = i + 1;
        syncIncludePaths();
        refreshPathList();
      }
    });
    add(label('openPath', '打开'), function () {
      const p = state.includePaths[state.selectedPath];
      if (p) api.postMessage({ type: 'openIncludePath', path: p });
    });
    tools.appendChild(h('span', 'spacer'));
    add(label('browse', '浏览…'), function () { api.postMessage({ type: 'browseInclude', insert: false }); });
    wrap.appendChild(tools);
    const list = h('div', 'path-list');
    list.id = 'includePathList';
    state.pathList = list;
    wrap.appendChild(list);
    refreshPathList();
    return wrap;
  }

  function buildCPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'c';
    panel.appendChild(v3Section('Preprocessor Symbols', [
      v3Field('cDefine'), v3Field('cUndefine'),
    ]));
    const grid = h('div', 'check-grid');
    grid.style.gridTemplateColumns = 'repeat(3,minmax(0,1fr))';
    grid.style.gap = '9px 22px';
    const optim = v3Field('optim', 'Optimization');
    const warn = v3Field('wLevel', 'Warnings');
    grid.appendChild(optim);
    grid.appendChild(warn);
    [
      ['optimTime', 'Optimize for Time', '优先优化执行速度。'],
      ['c99', 'C99 Mode', '启用 C99 语言特性。'],
      ['gnu', 'GNU extensions', '启用 GNU 编译器扩展。'],
      ['oneElfS', 'One ELF Section per Function', '每个函数单独生成一个 ELF 段。'],
      ['splitLS', 'Split Load and Store Multiple', '拆分 LDM/STM 多寄存器加载与存储。'],
      ['strict', 'Strict ANSI C', '严格按照 ANSI C 标准编译，不启用编译器扩展。'],
      ['enumInt', 'Enum Container always int', '枚举类型始终使用 int 作为底层容器类型。'],
      ['plainCh', 'Plain Char is Signed', '将 char 视为有符号类型。'],
      ['ropi', 'Read-Only Position Independent', '生成只读段位置无关代码。'],
      ['rwpi', 'Read-Write Position Independent', '生成读写段位置无关代码。'],
      ['thumb', 'Thumb Mode', '使用 Thumb/Thumb-2 指令集。'],
      ['surpInc', 'No Auto Includes', '不自动包含编译器默认头文件。'],
    ].forEach(function (item) {
      const node = tipCheck(item[0], item[1], item[2]);
      if (node) grid.appendChild(node);
    });
    panel.appendChild(v3Section('Language / Code Generation', [grid]));
    const path = v3Section('', [], 'path-card');
    const includeRow = h('div', 'path-row');
    includeRow.appendChild(h('label', null, 'Include Paths'));
    const includeCtl = h('div', 'ctl');
    includeCtl.appendChild(v3Input('cInclude'));
    const browse = h('button', 'icon-btn path-open', '…');
    browse.type = 'button';
    browse.title = label('browseInclude', '选择文件夹并加入 Include Paths');
    browse.addEventListener('click', function () {
      api.postMessage({ type: 'browseInclude', insert: false });
    });
    includeCtl.appendChild(browse);
    includeRow.appendChild(includeCtl);
    path.appendChild(includeRow);
    const miscRow = h('div', 'path-row');
    miscRow.appendChild(h('label', null, 'Misc Controls'));
    miscRow.appendChild(v3Input('cMisc'));
    miscRow.appendChild(h('span'));
    path.appendChild(miscRow);
    const codeRow = h('div', 'path-row');
    codeRow.appendChild(h('label', null, 'Compiler control string'));
    const code = document.createElement('textarea');
    code.readOnly = true;
    code.value = '-c99 -gnu -c -cpu Cortex-M3 -D__MICROLIB -g -O0 -apcs=interwork -split_sections';
    codeRow.appendChild(code);
    codeRow.appendChild(h('span'));
    path.appendChild(codeRow);
    panel.appendChild(path);
    return panel;
  }

  function debuggerRow() {
    const field = fieldOf('driverDll');
    if (!field) return null;
    const row = h('div');
    row.style.display = 'flex';
    row.style.alignItems = 'center';
    row.style.justifyContent = 'space-between';
    row.style.gap = '6px';
    const fieldWrap = h('div', 'field');
    fieldWrap.style.gridTemplateColumns = '30px 1fr';
    fieldWrap.style.flex = '1';
    fieldWrap.style.margin = '0';
    fieldWrap.appendChild(h('label', null, 'Use:'));
    const holder = document.createElement('div');
    holder.className = 'ks-field';
    const list = (state.data.debuggers && state.data.debuggers.length) ? state.data.debuggers.map(function (item) {
      return { name: item.name, dll: item.dll, index: String(item.index == null ? '' : item.index) };
    }) : [
      { name: 'ULINK2/ME Cortex Debugger', dll: 'BIN\\UL2CM3.DLL', index: '0' },
      { name: 'ULINK Pro Cortex Debugger', dll: 'BIN\\ULP2CM3.DLL', index: '1' },
      { name: 'ULINKplus Debugger', dll: 'BIN\\ULP2CM3.DLL', index: '2' },
      { name: 'CMSIS-DAP Debugger', dll: 'BIN\\CMSIS_AGDI.DLL', index: '3' },
      { name: 'J-LINK / J-TRACE Cortex', dll: 'BIN\\JLink\\JLinkARM.dll', index: '4' },
      { name: 'Models Cortex-M Debugger', dll: 'BIN\\SARMCM3.DLL', index: '5' },
      { name: 'ST-Link Debugger', dll: 'STLink\\ST-LINKIII-KEIL_SWO.dll', index: '6' },
      { name: 'NU-Link Debugger', dll: 'BIN\\NuLink.DLL', index: '7' },
      { name: 'Pemicrio Debugger', dll: 'BIN\\Pemicrio.DLL', index: '8' },
      { name: 'SiLabs UDA Debugger', dll: 'BIN\\SiLabs.DLL', index: '9' },
      { name: 'Altera Blaster Cortex Debugger', dll: 'BIN\\AlteraBlaster.DLL', index: '10' },
    ];
    const current = String(valueOf('driverDll') || '');
    if (current && !list.some(function (item) { return item.dll.toLowerCase() === current.toLowerCase(); })) {
      list.push({ name: current.split(/[\\/]/).pop(), dll: current, index: '' });
    }
    const currentItem = list.find(function (item) { return item.dll.toLowerCase() === current.toLowerCase(); }) || list[0];
    const select = window.KeilSelect.create(holder, {
      value: currentItem.dll,
      options: list.map(function (item) {
        return { value: item.dll, label: item.name, description: item.dll };
      }),
      onChange: function (value) {
        const item = list.find(function (entry) { return entry.dll === value; });
        setValue('driverDll', value);
        if (item && item.index !== '') setValue('driverIndex', item.index);
        const old = document.getElementById('debugOverlay');
        if (old) {
          old.remove();
          app.appendChild(buildDebugDialog());
        }
      },
    });
    if (!state.controls.driverDll) state.controls.driverDll = [];
    state.controls.driverDll.push(select.control);
    fieldWrap.appendChild(holder);
    row.appendChild(fieldWrap);
    const settings = h('button', 'icon-btn btn', label('debugSettings', 'Settings'));
    settings.type = 'button';
    settings.addEventListener('click', function () { showDebugDialog('debug'); });
    row.appendChild(settings);
    return row;
  }


  function buildDebugPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'debug';
    const cols = h('div', 'two-col');
    const sim = v3Section('仿真器', []);
    sim.appendChild(radioField('useSim', '使用仿真器', 'debugmode', ['useTarget']));
    sim.appendChild(h('div', 'divider'));
    sim.appendChild(checkField('limitRealTime'));
    sim.appendChild(checkField('loadApp'));
    sim.appendChild(checkField('runToMain'));
    sim.appendChild(v3Field('initFile', '初始化文件'));
    sim.appendChild(h('div', 'divider'));
    sim.appendChild(h('div', 'hint', '恢复调试会话设置'));
    const simRestore = h('div', 'check-grid two');
    ['simRestoreBreak', 'simRestoreBox', 'simRestoreWatch', 'simRestoreFunc', 'simRestoreMem', 'simRestoreSys'].forEach(function (id) {
      const node = checkField(id); if (node) simRestore.appendChild(node);
    });
    sim.appendChild(simRestore);
    sim.appendChild(h('div', 'divider'));
    sim.appendChild(v3Field('simDll', 'CPU DLL'));
    sim.appendChild(v3Field('simDllParams', 'Parameter'));
    sim.appendChild(checkField('simWarnOutdated'));
    const target = v3Section('调试器', []);
    target.appendChild(radioField('useTarget', '使用目标驱动', 'debugmode', ['useSim']));
    target.appendChild(debuggerRow());
    target.appendChild(h('div', 'divider'));
    target.appendChild(checkField('targetLoadApp'));
    target.appendChild(checkField('targetRunMain'));
    target.appendChild(v3Field('targetInitFile', '初始化文件'));
    target.appendChild(h('div', 'divider'));
    target.appendChild(h('div', 'hint', '恢复调试会话设置'));
    const targetRestore = h('div', 'check-grid two');
    ['targetRestoreBreak', 'targetRestoreBox', 'targetRestoreWatch', 'targetRestoreFunc', 'targetRestoreMem', 'targetRestoreSys'].forEach(function (id) {
      const node = checkField(id); if (node) targetRestore.appendChild(node);
    });
    target.appendChild(targetRestore);
    target.appendChild(h('div', 'divider'));
    target.appendChild(v3Field('targetDll', 'CPU DLL'));
    target.appendChild(v3Field('targetDllParams', 'Parameter'));
    target.appendChild(checkField('targetWarnOutdated'));
    cols.appendChild(sim); cols.appendChild(target);
    panel.appendChild(cols);
    panel.appendChild(v3Section('调试描述', [
      checkField('debugEnable'), checkField('flashSeq'), v3Field('debugProtocol'), v3Field('debugClock'),
    ]));
    return panel;
  }

  function buildUtilitiesPanel() {
    const panel = h('div', 'panel');
    panel.dataset.tab = 'utilities';
    const flash = v3Section('配置 Flash 菜单命令', []);
    const targetRadio = radioField('utilUseTargetDll', 'Use Target Driver for Flash Programming', 'flashmode', ['utilUseExternal']);
    const useDebug = tipCheck('utilUseTdr', 'Use Debug Driver', '使用调试驱动进行 Flash 编程。');
    const targetTop = h('div');
    targetTop.style.display = 'flex';
    targetTop.style.alignItems = 'center';
    targetTop.style.justifyContent = 'space-between';
    targetTop.style.gap = '8px';
    targetTop.appendChild(targetRadio);
    if (useDebug) targetTop.appendChild(useDebug);
    flash.appendChild(targetTop);
    const targetWrap = h('div');
    targetWrap.style.paddingLeft = '24px';
    const debugRow = h('div');
    debugRow.style.display = 'flex';
    debugRow.style.alignItems = 'center';
    debugRow.style.justifyContent = 'space-between';
    debugRow.style.gap = '8px';
    debugRow.appendChild(h('span', 'hint', '-- Use Debug Driver --'));
    const settings = h('button', 'icon-btn', 'Settings');
    settings.type = 'button';
    settings.addEventListener('click', function () { showDebugDialog('flash'); });
    debugRow.appendChild(settings);
    targetWrap.appendChild(debugRow);
    targetWrap.appendChild(tipCheck('utilUpdateBefore', 'Update Target before Debugging', '调试前更新目标 Flash。'));
    const initField = h('div', 'field');
    initField.appendChild(h('label', null, 'Init File'));
    const initCtl = h('div', 'ctl');
    initCtl.appendChild(v3Input('utilFlash2'));
    const initBrowse = h('button', 'icon-btn', '…'); initBrowse.type = 'button';
    initBrowse.addEventListener('click', function () { api.postMessage({ type: 'browseFile', kind: 'init' }); });
    const initEdit = h('button', 'icon-btn', 'Edit…'); initEdit.type = 'button';
    initEdit.addEventListener('click', function () { api.postMessage({ type: 'openFile', path: valueOf('utilFlash2') || '' }); });
    initCtl.appendChild(initBrowse); initCtl.appendChild(initEdit);
    initField.appendChild(initCtl);
    targetWrap.appendChild(initField);
    flash.appendChild(targetWrap);
    flash.appendChild(h('div', 'divider'));
    flash.appendChild(radioField('utilUseExternal', 'Use External Tool for Flash Programming', 'flashmode', ['utilUseTargetDll']));
    const externalWrap = h('div');
    externalWrap.style.paddingLeft = '24px';
    const cmdField = h('div', 'field');
    cmdField.appendChild(h('label', null, 'Command'));
    const cmdCtl = h('div', 'ctl');
    cmdCtl.appendChild(v3Input('utilFlash3'));
    const cmdBrowse = h('button', 'icon-btn', '…'); cmdBrowse.type = 'button';
    cmdBrowse.addEventListener('click', function () { api.postMessage({ type: 'browseFile', kind: 'command' }); });
    cmdCtl.appendChild(cmdBrowse);
    cmdField.appendChild(cmdCtl);
    externalWrap.appendChild(cmdField);
    externalWrap.appendChild(v3Field('utilFlash4', 'Arguments'));
    const independent = tipCheck('utilRunIndependent', 'Run Independent', '外部工具独立运行。');
    if (independent) { const input = independent.querySelector('input'); if (input) input.disabled = true; }
    externalWrap.appendChild(independent);
    flash.appendChild(externalWrap);
    panel.appendChild(flash);
    panel.appendChild(v3Section('配置图像文件处理 (FCARM)', [
      v3Field('utilFcarmOut', 'Output File'),
      v3Field('utilFcarmGrp', 'Add Output File to Group'),
      v3Field('utilFcarmRoot', 'Image Files Root Folder'),
      tipCheck('utilFcarmList', 'Generate Listing', '生成 FCARM 图像文件列表。'),
    ]));
    return panel;
  }

  function buildHeader() {
    const header = h('div', 'titlebar');
    const left = h('div', 'title-left');
    const mark = h('div', 'mark');
    mark.innerHTML = icons.wand;
    left.appendChild(mark);
    const title = h('div');
    const h1 = h('h1');
    h1.appendChild(document.createTextNode(label('optionsForTarget', '目标选项') + " "));
    h1.appendChild(h('b', null, "'" + (state.data.targetName || '') + "'"));
    title.appendChild(h1);
    title.appendChild(h('div', 'sub', label('optionsSubtitle', 'KeilEx · 与 Keil MDK 目标选项一一对应')));
    left.appendChild(title);
    header.appendChild(left);
    const right = h('div', 'title-right');
    const sync = state.data.sync || {};
    const syncBadge = h('span', 'sync');
    syncBadge.appendChild(h('i'));
    syncBadge.appendChild(document.createTextNode(label('synced', '已同步') + ' · ' + label('noConflicts', '0 冲突')));
    right.appendChild(syncBadge);
    const chip = h('span', 'target-chip');
    chip.innerHTML = icons.wand;
    chip.appendChild(h('b', null, state.data.targetName || ''));
    right.appendChild(chip);
    if (fieldOf('rawTargetOption')) {
      const xmlBtn = h('button', 'xml-btn', '</>');
      xmlBtn.type = 'button';
      xmlBtn.title = label('advancedXml', '高级 XML');
      xmlBtn.addEventListener('click', openRawModal);
      right.appendChild(xmlBtn);
    }
    header.appendChild(right);
    return header;
  }

  function buildTabs() {
    const tabsEl = h('div', 'tabs');
    state.tabs.forEach(function (tab) {
      const btn = h('button', 'tab' + (tab.id === state.activeTab ? ' active' : ''), tab.label);
      btn.type = 'button';
      btn.dataset.tab = tab.id;
      btn.addEventListener('click', function () {
        state.activeTab = tab.id;
        Array.prototype.forEach.call(tabsEl.querySelectorAll('.tab'), function (n) {
          n.classList.toggle('active', n.dataset.tab === tab.id);
        });
        Array.prototype.forEach.call(app.querySelectorAll('.panel'), function (p) {
          p.classList.toggle('active', p.dataset.tab === tab.id);
        });
        const body = app.querySelector('.content');
        if (body) body.scrollTop = 0;
      });
      tabsEl.appendChild(btn);
    });
    return tabsEl;
  }

  function buildBody() {
    const body = h('div', 'content');
    state.controls = {};
    state.pathList = null;
    state.tabs.forEach(function (tab) {
      let panel;
      if (tab.id === 'target') panel = buildTargetPanel();
      else if (tab.id === 'device') panel = buildDevicePanel();
      else if (tab.id === 'listing') panel = buildListingPanel();
      else if (tab.id === 'output') panel = buildOutputPanel();
      else if (tab.id === 'c') panel = buildCPanel();
      else if (tab.id === 'asm') panel = buildAsmPanel();
      else if (tab.id === 'linker') panel = buildLinkerPanel();
      else if (tab.id === 'debug') panel = buildDebugPanel();
      else if (tab.id === 'utilities') panel = buildUtilitiesPanel();
      else panel = buildGenericPanel(tab);
      body.appendChild(panel);
    });
    return body;
  }

  function buildFooter() {
    const footer = h('div', 'editor-footer footer');
    const note = h('div', 'note');
    footer.appendChild(note);
    footer.appendChild(h('div', 'footer-spacer'));
    const reset = h('button', 'btn', label('reset', '重置'));
    reset.type = 'button';
    reset.addEventListener('click', function () {
      api.postMessage({ type: 'reset' });
      state.dirty = false;
      state.values = {};
      updateFooter();
      closeRawModal();
    });
    const cancel = h('button', 'btn', label('cancel', '取消'));
    cancel.type = 'button';
    cancel.addEventListener('click', function () { api.postMessage({ type: 'cancel' }); });
    const apply = h('button', 'btn', label('apply', '应用'));
    apply.type = 'button';
    apply.addEventListener('click', function () { applyChanges(false); });
    const ok = h('button', 'btn primary', label('ok', '确定'));
    ok.type = 'button';
    ok.addEventListener('click', function () { applyChanges(true); });
    const buttons = h('div', 'buttons');
    buttons.appendChild(reset);
    buttons.appendChild(cancel);
    buttons.appendChild(apply);
    buttons.appendChild(ok);
    footer.appendChild(buttons);
    state.footer = { note: note, reset: reset, cancel: cancel, apply: apply, ok: ok };
    return footer;
  }

  function updateFooter() {
    if (!state.footer) return;
    const sync = state.data.sync || {};
    const lastWrite = sync.lastWrite || '—';
    const stateText = sync.keilRunning ? label('keilRunningShort', 'Keil 运行中，保存后需重载') : label('keilConnected', 'Keil 已连接');
    const dirtyPrefix = state.dirty ? '<span style="color:#e2c08d">●</span> ' : '';
    state.footer.note.innerHTML = dirtyPrefix + '<span class="mono" style="color:#95a2ac">' + escapeHtml(state.data.targetName || '') + '</span><span> 修改保存到 .uvprojx / .uvoptx</span>';
    state.footer.apply.disabled = !state.dirty || state.busy;
    state.footer.ok.disabled = state.busy;
    state.footer.reset.disabled = state.busy;
    state.footer.cancel.disabled = state.busy;
  }

  function applyChanges(close) {
    if (state.busy) return;
    state.busy = true;
    updateFooter();
    api.postMessage({ type: 'apply', values: state.values, close: !!close });
  }

  function debugRow(labelText, control) {
    const row = h('div', 'dbg-row');
    row.appendChild(h('label', null, labelText));
    row.appendChild(control);
    return row;
  }
  function debugCheck(labelText, checked) {
    const l = h('label', 'dbg-check');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = !!checked;
    l.appendChild(input);
    l.appendChild(document.createTextNode(labelText));
    return l;
  }
  function debugSelect(labelText, current, options, onSelect) {
    const row = h('div', 'dbg-row');
    row.appendChild(h('label', null, labelText));
    const holder = document.createElement('div');
    holder.className = 'ks-field';
    const descriptions = {
      Normal: '普通连接',
      'with Pre-reset': '连接前复位',
      'under Reset': '复位保持中连接',
      'Hw reset pulse without Stop': '硬件复位脉冲，不停止',
      Autodetect: '自动选择复位方式',
      'HW RESET': '硬件复位引脚',
      SYSRESETREQ: '内核软复位',
      VECTRESET: '向量复位',
      'ST-Link': 'ST-LINK/V2',
      'J-Link': 'SEGGER',
      ULINK2: 'Keil',
      SW: 'Serial Wire',
      JTAG: '5-wire',
    };
    window.KeilSelect.create(holder, {
      value: current,
      compact: true,
      options: options.map(function (option) {
        return { value: option, label: option, description: descriptions[option] || '' };
      }),
      onChange: function (value) { if (onSelect) onSelect(value); },
    });
    row.appendChild(holder);
    return row;
  }
  function debugGroup(title, children) {
    const group = h('div', 'dbg-group');
    group.appendChild(h('span', 'legend', title));
    (children || []).forEach(function (c) { if (c) group.appendChild(c); });
    return group;
  }

  function currentDebuggerName() {
    const dll = String(valueOf('driverDll') || '').toLowerCase();
    const entry = (state.data.debuggers || []).find(function (item) { return String(item.dll || '').toLowerCase() === dll; });
    return entry ? entry.name : (dll ? dll.split(/[\\/]/).pop() : 'ST-Link Debugger');
  }

  function buildDebugDialog() {
    state.driverBase = JSON.parse(JSON.stringify(state.driver));
    const overlay = h('div', 'debug-overlay');
    overlay.id = 'debugOverlay';
    const dialog = h('div', 'debug-dialog');
    const title = h('div', 'debug-title');
    title.appendChild(iconSvg(icons.code));
    title.appendChild(document.createTextNode(label('debugSetupTitle', 'Cortex-M 目标驱动设置')));
    dialog.appendChild(title);

    const tabsEl = h('div', 'debug-tabs');
    const defs = [
      ['debug', label('debugTab', '调试')],
      ['trace', label('traceTab', '跟踪')],
      ['flash', label('flashTab', 'Flash 下载')],
      ['pack', label('packTab', '器件包')],
    ];
    const body = h('div', 'debug-body');
    const panels = {};
    defs.forEach(function (def, index) {
      const btn = h('button', 'debug-tab' + (index === 0 ? ' active' : ''), def[1]);
      btn.type = 'button';
      btn.dataset.tab = def[0];
      btn.addEventListener('click', function () {
        Array.prototype.forEach.call(tabsEl.querySelectorAll('.debug-tab'), function (n) { n.classList.toggle('active', n === btn); });
        Object.keys(panels).forEach(function (key) { panels[key].classList.toggle('active', key === def[0]); });
      });
      tabsEl.appendChild(btn);
    });
    dialog.appendChild(tabsEl);

    const dbgPanel = h('div', 'debug-panel active');
    dbgPanel.dataset.panel = 'debug';
    const currentUnit = currentDebuggerName();
    const unitNames = (state.data.debuggers && state.data.debuggers.length ? state.data.debuggers.map(function (d) { return d.name; }) : ['ST-Link Debugger', 'J-LINK / J-TRACE Cortex', 'ULINK2/ME Cortex Debugger', 'CMSIS-DAP Debugger']);
    const isStlink = /ST-Link/i.test(currentUnit);
    const adapterChildren = [
      debugSelect('单元', currentUnit, unitNames, function () {}),
    ];
    if (isStlink) {
      adapterChildren.push(debugCheck('共享 ST-Link', false));
      adapterChildren.push(debugRow('序列号', (function () { const i = document.createElement('input'); i.placeholder = 'ST-Link 序列号'; return i; }())));
      adapterChildren.push((function () { const r = h('div', 'dbg-pair'); const a = document.createElement('input'); a.placeholder = 'HW 版本'; const b = document.createElement('input'); b.placeholder = 'FW 版本'; r.appendChild(a); r.appendChild(b); return r; }()));
    } else {
      adapterChildren.push(debugRow('接口', (function () { const i = document.createElement('input'); i.value = 'SWD'; return i; }())));
    }
    adapterChildren.push(debugCheck('启动时检查版本', true));
    dbgPanel.appendChild(debugGroup('调试适配器', adapterChildren));
    dbgPanel.appendChild(debugGroup('目标通信', [
      debugSelect('端口', 'SW', ['SW', 'JTAG'], function () {}),
      debugCheck('SWD 多核', false),
      debugRow('时钟', (function () { const r = h('div', 'dbg-pair'); const a = document.createElement('input'); a.value = '请求 10 MHz'; const b = document.createElement('input'); b.value = '选中 0 MHz'; r.appendChild(a); r.appendChild(b); return r; }())),
    ]));
    dbgPanel.appendChild(debugGroup('调试', [
      debugSelect(label('debugConnect', '连接'), state.driver.connect, ['Normal', 'with Pre-reset', 'under Reset', 'Hw reset pulse without Stop'], function (v) { state.driver.connect = v; }),
      debugSelect(label('debugReset', '复位'), state.driver.reset, ['Autodetect', 'HW RESET', 'SYSRESETREQ', 'VECTRESET'], function (v) { state.driver.reset = v; }),
      debugCheck('连接后复位', true),
      debugCheck('复位后停止', false),
      debugRow('复位延时', (function () { const i = document.createElement('input'); i.value = '0 ms'; return i; }())),
    ]));
    dbgPanel.appendChild(debugGroup('SW 设备', [
      (function () {
        const table = h('div', 'dbg-table');
        const th = h('div', 'dbg-th'); th.appendChild(h('span', null, '错误')); th.appendChild(h('span', null, 'SWDIO')); table.appendChild(th);
        const tr = h('div', 'dbg-tr'); tr.appendChild(h('span', null, 'ST-LINK 连接错误')); tr.appendChild(h('span', null, '')); table.appendChild(tr);
        return table;
      }()),
      debugCheck('自动检测', true),
      debugCheck('手动配置', false),
      debugRow('ID CODE', (function () { const i = document.createElement('input'); return i; }())),
      debugRow('器件名称', (function () { const i = document.createElement('input'); return i; }())),
      (function () { const r = h('div', 'dbg-actions'); ['添加', '删除', '更新', '上移', '下移'].forEach(function (v) { const b = h('button', null, v); b.type = 'button'; r.appendChild(b); }); return r; }()),
    ]));
    dbgPanel.appendChild(debugGroup('缓存选项', [debugCheck('缓存代码', true), debugCheck('缓存存储器', true)]));
    dbgPanel.appendChild(debugGroup('下载选项', [debugCheck('校验代码下载', false), debugCheck('下载到 Flash', false)]));
    panels.debug = dbgPanel;
    body.appendChild(dbgPanel);

    const tracePanel = h('div', 'debug-panel');
    tracePanel.dataset.panel = 'trace';
    tracePanel.appendChild(debugGroup('跟踪', [debugCheck('启用跟踪', true), debugRow('核心时钟', (function () { const i = document.createElement('input'); i.value = '8 MHz'; return i; }())), debugRow('跟踪时钟', (function () { const i = document.createElement('input'); i.value = '2 MHz'; return i; }()))]));
    panels.trace = tracePanel;
    body.appendChild(tracePanel);

    const flashPanel = h('div', 'debug-panel');
    flashPanel.dataset.panel = 'flash';
    const flashTop = h('div', 'flash-top');
    flashTop.appendChild(debugGroup(label('downloadFunction', '下载功能'), [
      (function () {
        const wrap = h('div', 'flash-download');
        const icon = h('div', 'flash-icon'); icon.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3"><rect x="5" y="5" width="14" height="14" rx="2"/><rect x="9" y="9" width="6" height="6" rx="1"/><path d="M8 2.5v2.5M12 2.5v2.5M16 2.5v2.5M8 19v2.5M12 19v2.5M16 19v2.5M2.5 8H5M2.5 12H5M2.5 16H5M19 8h2.5M19 12h2.5M19 16h2.5" stroke-linecap="round"/></svg>';
        wrap.appendChild(icon);
        const radios = h('div', 'flash-radios');
        [['full', label('eraseFull', '擦除全片')], ['sectors', label('eraseSectors', '擦除扇区')], ['none', label('doNotErase', '不擦除')]].forEach(function (item) {
          const l = h('label', 'dbg-check');
          const r = document.createElement('input'); r.type = 'radio'; r.name = 'eraseMode'; r.checked = state.driver.erase === item[0];
          r.addEventListener('change', function () { if (r.checked) state.driver.erase = item[0]; });
          l.appendChild(r); l.appendChild(document.createTextNode(item[1])); radios.appendChild(l);
        });
        wrap.appendChild(radios);
        const checks = h('div', 'flash-checks');
        [['program', '编程'], ['verify', '校验'], ['resetRun', '复位并运行']].forEach(function (item) {
          const l = h('label', 'dbg-check');
          const c = document.createElement('input'); c.type = 'checkbox'; c.checked = !!state.driver[item[0]];
          c.addEventListener('change', function () { state.driver[item[0]] = c.checked; });
          l.appendChild(c); l.appendChild(document.createTextNode(item[1])); checks.appendChild(l);
        });
        wrap.appendChild(checks);
        return wrap;
      }()),
    ]));
    flashTop.appendChild(debugGroup(label('ramForAlgorithm', 'RAM 用于算法'), [
      (function () {
        const r = h('div', 'flash-ram');
        const a = document.createElement('label'); a.appendChild(document.createTextNode('起始 ')); const ia = document.createElement('input'); ia.value = state.driver.ramStart; ia.addEventListener('change', function () { state.driver.ramStart = ia.value; }); a.appendChild(ia);
        const b = document.createElement('label'); b.appendChild(document.createTextNode('大小 ')); const ib = document.createElement('input'); ib.value = state.driver.ramSize; ib.addEventListener('change', function () { state.driver.ramSize = ib.value; }); b.appendChild(ib);
        r.appendChild(a); r.appendChild(b); return r;
      }()),
    ]));
    flashPanel.appendChild(flashTop);
    flashPanel.appendChild(debugGroup(label('programmingAlgorithm', '编程算法'), [
      (function () {
        const table = h('table', 'flash-table');
        const thead = document.createElement('thead');
        const tr = document.createElement('tr');
        [label('description', '描述'), label('deviceSize', '器件容量'), label('deviceType', '器件类型'), label('addressRange', '地址范围')].forEach(function (t) { tr.appendChild(h('th', null, t)); });
        thead.appendChild(tr); table.appendChild(thead);
        const tbody = document.createElement('tbody');
        const row = document.createElement('tr');
        ['STM32F10x High-density Flash', '512k', 'On-chip Flash', '08000000H - 0807FFFFH'].forEach(function (t) { row.appendChild(h('td', null, t)); });
        tbody.appendChild(row); table.appendChild(tbody);
        return table;
      }()),
      (function () {
        const r = h('div', 'flash-algo-foot');
        const a = document.createElement('label');
        a.appendChild(document.createTextNode('起始 '));
        const start = document.createElement('input');
        start.id = 'driverAlgoStart';
        start.value = state.driver.algorithmStart || '';
        start.addEventListener('change', function () { state.driver.algorithmStart = start.value; });
        a.appendChild(start);
        const b = document.createElement('label');
        b.appendChild(document.createTextNode('大小 '));
        const size = document.createElement('input');
        size.id = 'driverAlgoSize';
        size.value = state.driver.algorithmSize || '';
        size.addEventListener('change', function () { state.driver.algorithmSize = size.value; });
        b.appendChild(size);
        r.appendChild(a); r.appendChild(b); return r;
      }()),
    ]));
    const flashButtons = h('div', 'flash-buttons');
    const addBtn = h('button', null, label('addAlgorithm', '添加')); addBtn.type = 'button';
    const removeBtn = h('button', null, label('removeAlgorithm', '删除')); removeBtn.type = 'button'; removeBtn.disabled = true;
    flashButtons.appendChild(addBtn); flashButtons.appendChild(removeBtn);
    flashPanel.appendChild(flashButtons);
    panels.flash = flashPanel;
    body.appendChild(flashPanel);

    const packPanel = h('div', 'debug-panel');
    packPanel.dataset.panel = 'pack';
    packPanel.appendChild(debugGroup('器件包', [debugRow('器件包', (function () { const i = document.createElement('input'); i.value = 'Keil.STM32F1xx_DFP.2.3.0'; return i; }())), debugRow('器件', (function () { const i = document.createElement('input'); i.value = 'STM32F103ZE'; return i; }())), debugRow('厂商', (function () { const i = document.createElement('input'); i.value = 'STMicroelectronics'; return i; }()))]));
    panels.pack = packPanel;
    body.appendChild(packPanel);
    dialog.appendChild(body);

    const foot = h('div', 'debug-foot');
    const cancel = h('button', null, label('cancel', '取消'));
    cancel.type = 'button';
    cancel.addEventListener('click', closeDebugDialog);
    const ok = h('button', 'primary', label('ok', '确定'));
    ok.type = 'button';
    ok.addEventListener('click', function () {
      const keys = ['connect', 'reset'];
      state.driverUnsupportedChanged = keys.some(function (key) {
        return state.driverBase && state.driver[key] !== state.driverBase[key];
      });
      api.postMessage({
        type: 'applyDriverSetup',
        settings: {
          ramStart: state.driver.ramStart,
          ramSize: state.driver.ramSize,
          algorithm: state.driverSetup ? state.driverSetup.algorithm : state.driver.algorithm,
          algorithmStart: state.driver.algorithmStart,
          algorithmSize: state.driver.algorithmSize,
          connect: state.driver.connect,
          reset: state.driver.reset,
          erase: state.driver.erase,
          program: state.driver.program,
          verify: state.driver.verify,
          resetRun: state.driver.resetRun,
        },
      });
      closeDebugDialog();
    });
    const apply = h('button', null, '应用(A)');
    apply.type = 'button';
    apply.disabled = true;
    foot.appendChild(cancel); foot.appendChild(ok); foot.appendChild(apply);
    dialog.appendChild(foot);
    overlay.appendChild(dialog);
    overlay.addEventListener('click', function (e) { if (e.target === overlay) closeDebugDialog(); });
    state.debugPanels = panels;
    return overlay;
  }

  function showDebugDialog(tab) {
    const overlay = document.getElementById('debugOverlay');
    if (!overlay) return;
    overlay.classList.add('show');
    if (tab) {
      const btn = overlay.querySelector('.debug-tab[data-tab="' + tab + '"]');
      if (btn) btn.click();
    }
  }
  function closeDebugDialog() {
    const overlay = document.getElementById('debugOverlay');
    if (overlay) overlay.classList.remove('show');
  }

  function buildRawModal() {
    const field = fieldOf('rawTargetOption');
    if (!field) return null;
    const overlay = h('div', 'raw-overlay');
    overlay.id = 'rawOverlay';
    const dialog = h('div', 'raw-dialog');
    const title = h('div', 'raw-title');
    title.appendChild(iconSvg(icons.code));
    title.appendChild(document.createTextNode(label('advancedXmlTitle', 'Advanced XML · TargetOption')));
    const x = h('button', 'x', '×');
    x.type = 'button';
    x.addEventListener('click', closeRawModal);
    title.appendChild(x);
    dialog.appendChild(title);
    const body = h('div', 'raw-body');
    body.appendChild(h('div', 'raw-note', label('advancedXmlNote', '高级编辑：保存前会校验 XML。用于覆盖本页未暴露的 Keil 字段。')));
    const textarea = document.createElement('textarea');
    textarea.id = 'rawXml';
    textarea.value = field.value || '';
    textarea.spellcheck = false;
    body.appendChild(textarea);
    dialog.appendChild(body);
    const foot = h('div', 'raw-foot');
    const cancel = h('button', 'btn', label('cancel', '取消'));
    cancel.type = 'button';
    cancel.addEventListener('click', closeRawModal);
    const apply = h('button', 'btn primary', label('apply', '应用'));
    apply.type = 'button';
    apply.addEventListener('click', function () {
      state.values.rawTargetOption = textarea.value;
      markDirty();
      closeRawModal();
    });
    foot.appendChild(cancel);
    foot.appendChild(apply);
    dialog.appendChild(foot);
    overlay.appendChild(dialog);
    return overlay;
  }
  function openRawModal() {
    const overlay = document.getElementById('rawOverlay');
    const field = fieldOf('rawTargetOption');
    if (!overlay || !field) return;
    const textarea = overlay.querySelector('#rawXml');
    if (textarea) textarea.value = state.values.rawTargetOption != null ? state.values.rawTargetOption : (field.value || '');
    overlay.classList.add('show');
  }
  function closeRawModal() {
    const overlay = document.getElementById('rawOverlay');
    if (overlay) overlay.classList.remove('show');
  }

  function showToast(message, isError) {
    let toast = document.querySelector('.toast');
    if (!toast) { toast = h('div', 'toast'); document.body.appendChild(toast); }
    toast.textContent = message;
    toast.className = 'toast show' + (isError ? ' error' : '');
    clearTimeout(showToast._timer);
    showToast._timer = setTimeout(function () { toast.className = 'toast'; }, 3200);
  }

  function syncDriverSetup(data) {
    const setup = data && data.driverSetup;
    state.driverSetup = setup || null;
    if (!setup) return;
    if (setup.ramStart) state.driver.ramStart = setup.ramStart;
    if (setup.ramSize) state.driver.ramSize = setup.ramSize;
    if (setup.algorithmStart) state.driver.algorithmStart = setup.algorithmStart;
    if (setup.algorithmSize) state.driver.algorithmSize = setup.algorithmSize;
    if (setup.algorithm) state.driver.algorithm = setup.algorithm;
    // Flash Download (Download Function) is stored as -FO<mask> in the driver registry.
    if (setup.flash) {
      if (setup.flash.erase) state.driver.erase = setup.flash.erase;
      state.driver.program = !!setup.flash.program;
      state.driver.verify = !!setup.flash.verify;
      state.driver.resetRun = !!setup.flash.resetRun;
    }
  }

  function updateData(data, force) {
    if (!data) return;
    if (state.dirty && !force) {
      showToast(label('syncConflict', '工程文件已被外部修改；当前面板有未保存内容'), true);
      return;
    }
    state.data = data;
    state.fieldsById = {};
    (data.fields || []).forEach(function (field) { state.fieldsById[field.id] = field; });
    state.tabs = (data.tabs || []).filter(function (tab) { return tab.id !== 'advanced'; });
    state.compilers = data.compilers || [];
    syncDriverSetup(data);
    if (!state.tabs.some(function (tab) { return tab.id === state.activeTab; })) state.activeTab = 'target';
    const includeField = fieldOf('cInclude');
    state.includePaths = includeField && includeField.value
      ? String(includeField.value).split(';').map(function (s) { return s.trim(); }).filter(Boolean)
      : [];
    state.selectedPath = 0;
    state.values = {};
    state.dirty = false;
    state.busy = false;
    api.postMessage({ type: 'dirty', dirty: false });
    render();
    showToast(label('reloaded', '已从工程文件重新加载'));
  }

  function render() {
    app.textContent = '';
    state.controls = {};
    state.pathList = null;
    app.appendChild(buildHeader());
    app.appendChild(buildTabs());
    app.appendChild(buildBody());
    app.appendChild(buildFooter());
    const raw = buildRawModal();
    if (raw) app.appendChild(raw);
    app.appendChild(buildDebugDialog());
    updateFooter();
  }

  window.addEventListener('message', function (event) {
    const msg = event.data || {};
    if (msg.type === 'update' || msg.type === 'refresh') {
      updateData(msg.data, !!msg.force);
    } else if (msg.type === 'externalChange') {
      if (!state.dirty && msg.data) updateData(msg.data, true);
    } else if (msg.type === 'saved') {
      state.dirty = false;
      state.busy = false;
      api.postMessage({ type: 'dirty', dirty: false });
      updateFooter();
      showToast(label('savedToast', '已保存并写回 Keil 工程文件'));
      if (msg.data) {
        state.data = msg.data;
        state.compilers = msg.data.compilers || state.compilers;
        const includeField = msg.data.fields && msg.data.fields.find(function (f) { return f.id === 'cInclude'; });
        if (includeField) state.includePaths = String(includeField.value || '').split(';').filter(Boolean);
      }
    } else if (msg.type === 'includePathsPicked') {
      appendIncludePaths(msg.paths || [], !!msg.insert, msg.field);
    } else if (msg.type === 'includePathPicked') {
      appendIncludePaths([msg.path], !!msg.insert, msg.field);
    } else if (msg.type === 'folderPicked') {
      const p = String(msg.path || '');
      if (msg.kind === 'listing') {
        setValue('optListingPath', p);
        Array.prototype.forEach.call(app.querySelectorAll('.listing-path'), function (el) {
          const suffix = /\.i$/.test(el.textContent) ? '*.i' : (/\.txt$/.test(el.textContent) ? '*.txt' : (/\.map$/.test(el.textContent) ? (valueOf('outputName') || 'project') + '.map' : '*.lst'));
          el.textContent = '  ' + p + suffix;
        });
      } else {
        setValue('outputDirectory', p);
        Array.prototype.forEach.call(app.querySelectorAll('.output-path'), function (el) {
          if (el.textContent.indexOf('.lib') >= 0) el.textContent = p + (valueOf('outputName') || '') + '.lib';
          else el.textContent = p;
        });
      }
    } else if (msg.type === 'scatterPicked') {
      setValue('scatterFile', String(msg.path || ''));
      const current = app.querySelector('.scatter-select .ks-value');
      if (current) current.textContent = String(msg.path || '');
    } else if (msg.type === 'filePicked') {
      if (msg.kind === 'command') setValue('utilFlash3', String(msg.path || ''));
      else setValue('utilFlash2', String(msg.path || ''));
    } else if (msg.type === 'driverSaved') {
      if (msg.data) {
        state.data = msg.data;
        state.compilers = msg.data.compilers || state.compilers;
        syncDriverSetup(msg.data);
      }
      showToast(state.driverUnsupportedChanged
        ? label('driverPartial', '已保存 RAM/算法；Connect/Reset/擦除由 Keil 驱动注册表管理，未写回。')
        : label('savedToast', '已保存并写回 Keil 工程文件'));
      state.driverUnsupportedChanged = false;
    } else if (msg.type === 'error') {
      state.busy = false;
      updateFooter();
      showToast(msg.message || '操作失败', true);
    }
  });

  const includeField = fieldOf('cInclude');
  state.includePaths = includeField && includeField.value
    ? String(includeField.value).split(';').map(function (s) { return s.trim(); }).filter(Boolean)
    : [];
  syncDriverSetup(initial);
  render();
})();

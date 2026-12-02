'use strict';

(function () {
  const SVG = {
    chevron: '<svg class="ks-chev" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"><path d="M4 6l4 4 4-4"/></svg>',
    check: '<svg class="ks-check" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 8.4l3 3 6-6.4"/></svg>',
  };
  const openMenus = new Set();
  let nextId = 0;

  function h(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function closeMenu(item, focusTrigger) {
    if (!item || !item.open) return;
    item.open = false;
    item.root.classList.remove('open');
    item.trigger.setAttribute('aria-expanded', 'false');
    item.trigger.removeAttribute('aria-activedescendant');
    if (item.menu.parentNode) item.menu.parentNode.removeChild(item.menu);
    if (typeof item.onOutside === 'function') document.removeEventListener('mousedown', item.onOutside, true);
    if (typeof item.onScroll === 'function') document.removeEventListener('scroll', item.onScroll, true);
    openMenus.delete(item);
    if (focusTrigger) item.trigger.focus();
  }

  function closeAll(except, focusTrigger) {
    Array.from(openMenus).forEach((item) => {
      if (item !== except) closeMenu(item, focusTrigger);
    });
  }

  function create(container, opts) {
    const options = opts || {};
    let items = [];
    let value = options.value == null ? '' : String(options.value);
    let disabled = !!options.disabled;
    let activeIndex = -1;
    let typeBuffer = '';
    let typeTimer = 0;

    const root = h('div', 'ks-select' + (options.compact ? ' ks-compact' : ''));
    const trigger = h('button', 'ks-trigger');
    trigger.type = 'button';
    trigger.id = options.id || `ks-select-${++nextId}`;
    trigger.setAttribute('aria-haspopup', 'listbox');
    trigger.setAttribute('aria-expanded', 'false');
    if (options.ariaLabel) trigger.setAttribute('aria-label', options.ariaLabel);

    const lead = h('span', 'ks-lead');
    if (options.icon) lead.innerHTML = options.icon;
    const valueEl = h('span', 'ks-value');
    const badgeEl = h('span', 'ks-badge');
    const chev = document.createElement('span');
    chev.innerHTML = SVG.chevron;
    trigger.appendChild(lead);
    trigger.appendChild(valueEl);
    trigger.appendChild(badgeEl);
    trigger.appendChild(chev.firstChild);
    root.appendChild(trigger);

    const menu = h('div', 'ks-menu');
    menu.setAttribute('role', 'listbox');
    if (trigger.id) {
      menu.id = trigger.id + '-menu';
      trigger.setAttribute('aria-controls', menu.id);
    }

    function normalize(list) {
      return (list || []).map((item) => {
        if (typeof item === 'string') return { value: item, label: item };
        return {
          value: String(item.value == null ? '' : item.value),
          label: item.label == null ? String(item.value == null ? '' : item.value) : String(item.label),
          description: item.description || '',
          badge: item.badge || '',
          badgeKind: item.badgeKind || '',
          disabled: !!item.disabled,
        };
      });
    }

    function selectedItem() {
      return items.find((item) => item.value === value) || null;
    }

    function display() {
      const item = selectedItem();
      valueEl.textContent = item ? item.label : (value === '' ? '—' : value);
      trigger.title = item ? item.label + (item.description ? ' · ' + item.description : '') : value;
      badgeEl.textContent = item && item.badge ? item.badge : (options.badge || '');
      badgeEl.className = 'ks-badge' + (item && item.badgeKind ? ' ' + item.badgeKind : '') + (badgeEl.textContent ? '' : ' ks-empty');
      lead.style.display = options.icon ? '' : 'none';
      if (disabled) trigger.setAttribute('disabled', '');
      else trigger.removeAttribute('disabled');
    }

    function renderMenu() {
      menu.textContent = '';
      if (!items.length) {
        menu.appendChild(h('div', 'ks-empty-option', options.emptyText || '没有可选项'));
      }
      items.forEach((item, index) => {
        const option = h('button', 'ks-option' + (item.value === value ? ' selected' : '') + (item.disabled ? ' disabled' : ''));
        option.type = 'button';
        option.setAttribute('role', 'option');
        option.setAttribute('aria-selected', item.value === value ? 'true' : 'false');
        option.id = (trigger.id || 'ks') + '-opt-' + index;
        option.dataset.index = String(index);
        if (item.disabled) option.disabled = true;
        const check = document.createElement('span');
        check.innerHTML = SVG.check;
        option.appendChild(check.firstChild);
        const main = h('span', 'ks-opt-main');
        main.appendChild(h('b', null, item.label));
        if (item.description) main.appendChild(h('span', null, item.description));
        option.appendChild(main);
        if (item.badge) {
          const badge = h('span', 'ks-badge' + (item.badgeKind ? ' ' + item.badgeKind : ''), item.badge);
          option.appendChild(badge);
        }
        option.addEventListener('mousemove', () => setActive(index, false));
        option.addEventListener('click', (event) => {
          event.stopPropagation();
          choose(index);
        });
        menu.appendChild(option);
      });
    }

    function setActive(index, scroll) {
      if (index < 0 || index >= items.length) return;
      activeIndex = index;
      const nodes = menu.querySelectorAll('.ks-option');
      nodes.forEach((node, i) => node.classList.toggle('active', i === index));
      const node = nodes[index];
      if (node) {
        trigger.setAttribute('aria-activedescendant', node.id);
        if (scroll) {
          const top = node.offsetTop;
          const bottom = top + node.offsetHeight;
          if (top < menu.scrollTop) menu.scrollTop = top;
          else if (bottom > menu.scrollTop + menu.clientHeight) menu.scrollTop = bottom - menu.clientHeight;
        }
      }
    }

    function positionMenu() {
      if (!item.open) return;
      const rect = trigger.getBoundingClientRect();
      const width = Math.max(160, Math.min(rect.width, window.innerWidth - 12));
      menu.style.width = width + 'px';
      menu.style.left = Math.max(6, Math.min(rect.left, window.innerWidth - width - 6)) + 'px';
      const spaceBelow = window.innerHeight - rect.bottom - 8;
      const spaceAbove = rect.top - 8;
      const maxHeight = Math.max(120, Math.min(280, Math.max(spaceBelow, spaceAbove)));
      menu.style.maxHeight = maxHeight + 'px';
      const menuHeight = Math.min(menu.scrollHeight || 0, maxHeight);
      if (spaceBelow < menuHeight && spaceAbove > spaceBelow) {
        menu.style.top = Math.max(6, rect.top - menuHeight - 6) + 'px';
      } else {
        menu.style.top = Math.max(6, rect.bottom + 6) + 'px';
      }
    }

    function choose(index) {
      const chosen = items[index];
      if (!chosen || chosen.disabled) return;
      const changed = value !== chosen.value;
      value = chosen.value;
      display();
      closeMenu(item, true);
      if (changed && typeof options.onChange === 'function') options.onChange(value, chosen);
    }

    function openMenu() {
      if (disabled || !items.length) return;
      closeAll(item, false);
      renderMenu();
      document.body.appendChild(menu);
      menu.classList.add('open');
      item.open = true;
      root.classList.add('open');
      trigger.setAttribute('aria-expanded', 'true');
      openMenus.add(item);
      activeIndex = Math.max(0, items.findIndex((it) => it.value === value));
      setActive(activeIndex, true);
      positionMenu();
      item.onOutside = onOutside;
      item.onScroll = onScroll;
      setTimeout(() => {
        if (item.open) {
          document.addEventListener('mousedown', onOutside, true);
          document.addEventListener('scroll', onScroll, true);
        }
      }, 0);
    }

    function onOutside(event) {
      if (!item.open) return;
      if (root.contains(event.target) || menu.contains(event.target)) return;
      closeMenu(item, false);
    }

    function onScroll(event) {
      if (!item.open) return;
      if (menu.contains(event.target)) return;
      closeMenu(item, false);
    }

    function closeFromGlobal() {
      if (item.open) closeMenu(item, false);
    }

    function onKeyDown(event) {
      const key = event.key;
      if (!item.open) {
        if (key === 'Enter' || key === ' ' || key === 'ArrowDown' || key === 'ArrowUp' || (key === 'ArrowDown' && event.altKey)) {
          if (key === 'ArrowDown' || key === 'ArrowUp') event.preventDefault();
          if (key === 'Enter' || key === ' ') event.preventDefault();
          openMenu();
          return;
        }
        if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
          typeBuffer += key.toLowerCase();
          clearTimeout(typeTimer);
          typeTimer = setTimeout(() => { typeBuffer = ''; }, 700);
          const found = items.findIndex((it) => it.label.toLowerCase().startsWith(typeBuffer));
          if (found >= 0) {
            value = items[found].value;
            display();
            if (typeof options.onChange === 'function') options.onChange(value, items[found]);
          }
        }
        return;
      }
      if (key === 'Escape') {
        event.preventDefault();
        closeMenu(item, true);
        return;
      }
      if (key === 'Tab') {
        closeMenu(item, false);
        return;
      }
      if (key === 'ArrowDown' || key === 'ArrowUp') {
        event.preventDefault();
        let next = activeIndex + (key === 'ArrowDown' ? 1 : -1);
        while (next >= 0 && next < items.length && items[next].disabled) next += key === 'ArrowDown' ? 1 : -1;
        if (next >= 0 && next < items.length) setActive(next, true);
        return;
      }
      if (key === 'PageDown' || key === 'PageUp') {
        event.preventDefault();
        const next = Math.max(0, Math.min(items.length - 1, activeIndex + (key === 'PageDown' ? 10 : -10)));
        setActive(next, true);
        return;
      }
      if (key === 'Home' || key === 'End') {
        event.preventDefault();
        setActive(key === 'Home' ? 0 : items.length - 1, true);
        return;
      }
      if (key === 'Enter' || key === ' ') {
        event.preventDefault();
        choose(activeIndex);
        return;
      }
      if (key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
        typeBuffer += key.toLowerCase();
        clearTimeout(typeTimer);
        typeTimer = setTimeout(() => { typeBuffer = ''; }, 700);
        const found = items.findIndex((it) => it.label.toLowerCase().startsWith(typeBuffer));
        if (found >= 0) setActive(found, true);
      }
    }

    const item = {
      root,
      trigger,
      menu,
      open: false,
      close() { closeMenu(item, false); },
    };

    const control = {
      type: 'select',
      id: trigger.id,
      get value() { return value; },
      set value(next) {
        value = next == null ? '' : String(next);
        display();
      },
      get disabled() { return disabled; },
      set disabled(next) { disabled = !!next; display(); },
      focus() { trigger.focus(); },
      addEventListener() {},
    };

    function setItems(list) {
      items = normalize(list);
      if (!items.some((it) => it.value === value) && value !== '') {
        items.push({ value, label: value, description: '', badge: '', badgeKind: '', disabled: false });
      }
      renderMenu();
      display();
    }

    trigger.addEventListener('click', (event) => {
      event.stopPropagation();
      if (item.open) closeMenu(item, true);
      else openMenu();
    });
    trigger.addEventListener('keydown', onKeyDown);
    window.addEventListener('resize', () => { if (item.open) positionMenu(); });
    window.addEventListener('blur', () => { if (item.open) closeMenu(item, false); });
    document.addEventListener('click', (event) => {
      if (item.open && !root.contains(event.target) && !menu.contains(event.target)) closeMenu(item, false);
    });
    document.addEventListener('keydown', (event) => {
      if (event.key === 'Escape' && item.open) closeMenu(item, true);
    });

    setItems(options.options || []);
    value = options.value == null ? '' : String(options.value);
    display();
    container.appendChild(root);
    return { root, control, setItems, setValue(next) { control.value = next; }, close() { closeMenu(item, false); } };
  }

  window.KeilSelect = { create };
})();

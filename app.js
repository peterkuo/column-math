'use strict';

// Release stage label rendered alongside RELEASE from version.js.
const RELEASE_STAGE = 'Beta';
const STORAGE_KEY = 'column-math:v1';
const Engine = window.ColumnMathEngine;

// Global error escape hatch so unexpected runtime errors never leave a dead blank screen.
(() => {
  const showErr = () => {
    const banner = document.getElementById('errorBanner');
    if (banner) banner.hidden = false;
  };
  window.addEventListener('error', showErr);
  window.addEventListener('unhandledrejection', showErr);
})();

// --- Safe persistence (wrapped for archive key isolation) ---
function loadStore() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return parsed;
  } catch {
    return {};
  }
}

function saveStore(data) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...data, schemaVersion: 1 }));
  } catch {
    // Ignore storage quota or private-mode failures.
  }
}

// --- Lightweight tactile WebAudio (zero silent keep-alive; suspends when hidden) ---
const AudioFX = (() => {
  let ctx = null;
  let idleTimer = null;

  function ensure() {
    if (!state.sound) return null;
    try {
      if (!ctx) {
        const Ctor = window.AudioContext || window.webkitAudioContext;
        if (!Ctor) return null;
        ctx = new Ctor();
      }
      if (ctx.state === 'suspended') ctx.resume().catch(() => {});
      clearTimeout(idleTimer);
      idleTimer = setTimeout(() => {
        if (ctx && ctx.state === 'running') ctx.suspend().catch(() => {});
      }, 4000);
      return ctx;
    } catch {
      return null;
    }
  }

  function tick() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(340, now + 0.04);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(now);
    osc.stop(now + 0.05);
  }

  function scratch() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    const len = Math.floor(ac.sampleRate * 0.045);
    const buffer = ac.createBuffer(1, len, ac.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) {
      data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    }
    const noiseNode = ac.createBufferSource();
    noiseNode.buffer = buffer;
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1750;
    filter.Q.value = 1.6;
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.11, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.045);
    noiseNode.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    noiseNode.start(now);
  }

  function chime() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    [523.25, 659.25, 783.99].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.001, now + i * 0.07);
      gain.gain.linearRampToValueAtTime(0.08, now + i * 0.07 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.34);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.36);
    });
  }

  function softNo() {
    const ac = ensure();
    if (!ac) return;
    const now = ac.currentTime;
    [220, 185].forEach((freq, i) => {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.08);
      gain.gain.setValueAtTime(0.07, now + i * 0.08);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.08 + 0.1);
      osc.connect(gain);
      gain.connect(ac.destination);
      osc.start(now + i * 0.08);
      osc.stop(now + i * 0.08 + 0.11);
    });
  }

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden' && ctx && ctx.state === 'running') {
      ctx.suspend().catch(() => {});
    }
  });
  window.addEventListener('beforeunload', () => {
    clearTimeout(idleTimer);
    if (ctx) {
      ctx.close().catch(() => {});
      ctx = null;
    }
  });

  return { tick, scratch, chime, softNo };
})();

// --- Application state ---
const persisted = loadStore();
const state = {
  langPref: typeof persisted.langPref === 'string' && Object.hasOwn(messages, persisted.langPref) ? persisted.langPref : '',
  sound: persisted.sound !== false,
  showColors: persisted.showColors !== false,
  showLabels: persisted.showLabels !== false,
  autoMove: persisted.autoMove !== false,
  op: 'sub',
  a: 1000,
  b: 237,
  solution: null,
  showBlocks: false,
  blocksInv: { thousands: 0, hundreds: 0, tens: 0, ones: 0 },
  blocksInv2: { thousands: 0, hundreds: 0, tens: 0, ones: 0 },
  // Per-problem transient work
  subScratch: {},     // col -> index in getSubScratchCycle
  carries: {},        // key (e.g. 'add:c' or 'mul:layer:c') -> value (0..9)
  entries: {},        // cellKey -> single digit string
  marks: {},          // cellKey -> 'correct' | 'wrong'
  activeCellKey: '',
  activeMulLayer: 0,
  activeDivStep: 0,
  activeLamp: 'q',    // 'q' | 'm' | 's' | 'c' | 'b'
  hintTargetKey: '',
  statusKey: 'promptSub',
  statusVars: {},
  statusTone: '',     // '' | 'ok' | 'warn'
  undoStack: [],
  cellOrder: [],
  revealed: false
};

// Expose progress guard for site.js manual update reload safety.
function hasUnsavedProgress() {
  return Object.keys(state.entries).length > 0 ||
    Object.keys(state.subScratch).length > 0 ||
    Object.keys(state.carries).length > 0;
}

function persistPrefs() {
  saveStore({
    langPref: state.langPref,
    sound: state.sound,
    showColors: state.showColors,
    showLabels: state.showLabels,
    autoMove: state.autoMove,
    lastOp: state.op
  });
}

// --- Language resolution (strict languages.md precedence) ---
function currentLang() {
  const urlLang = matchLanguage(new URLSearchParams(location.search).get('lang'));
  if (urlLang) return urlLang;
  if (state.langPref && Object.hasOwn(messages, state.langPref)) return state.langPref;
  return detectLanguage(navigator.languages, navigator.language);
}

function t(key, vars) {
  const lang = document.documentElement.lang || 'en';
  const dict = messages[lang] || messages.en;
  let str = dict[key] ?? messages.en[key] ?? key;
  if (vars) {
    for (const [k, v] of Object.entries(vars)) {
      str = str.replaceAll('{' + k + '}', String(v));
    }
  }
  return str;
}

function placeLabel(placeFromRight) {
  const map = [
    'placeOnes',
    'placeTens',
    'placeHundreds',
    'placeThousands',
    'placeTenThousands',
    'placeHundredThousands',
    'placeMillions'
  ];
  return t(map[Math.min(placeFromRight, map.length - 1)]);
}

function renderBoldText(el, raw) {
  el.textContent = '';
  const parts = String(raw).split(/(\*\*[^*]+\*\*)/g);
  for (const part of parts) {
    if (part.startsWith('**') && part.endsWith('**')) {
      const strong = document.createElement('strong');
      strong.textContent = part.slice(2, -2);
      el.append(strong);
    } else if (part) {
      el.append(document.createTextNode(part));
    }
  }
}

let toastTimer = null;
function showToast(msg) {
  const toast = document.getElementById('toast');
  if (!toast) return;
  toast.textContent = msg;
  toast.hidden = false;
  try {
    if (typeof toast.showPopover === 'function' && !toast.matches(':popover-open')) {
      toast.showPopover();
    }
  } catch {
    // Fallback to fixed positioning when popover API is unavailable.
  }
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    try {
      if (typeof toast.hidePopover === 'function' && toast.matches(':popover-open')) {
        toast.hidePopover();
      }
    } catch {}
    toast.hidden = true;
  }, 2100);
}

function applyLanguage(lang) {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ar' ? 'rtl' : 'ltr';
  const title = t('appTitle');
  document.title = title;
  const appTitleEl = document.getElementById('appTitle');
  if (appTitleEl) appTitleEl.textContent = title;

  const versionEl = document.getElementById('version');
  if (versionEl) {
    versionEl.textContent = (typeof RELEASE === 'string' ? RELEASE : 'v001') +
      (RELEASE_STAGE ? ' · ' + RELEASE_STAGE : '') + ' by TaiOne';
  }

  for (const el of document.querySelectorAll('[data-text]')) {
    const key = el.dataset.text;
    if (key === 'browserUpdates' && typeof installedMode === 'boolean' && installedMode) {
      el.textContent = t('updates');
    } else if (el.dataset.text) {
      el.textContent = t(key);
    }
  }

  const otherApps = document.getElementById('otherApps');
  if (otherApps) otherApps.setAttribute('aria-label', t('otherAppsAria'));
  const helpBtn = document.getElementById('help');
  if (helpBtn) helpBtn.setAttribute('aria-label', t('help'));
  const closeBtn = document.getElementById('close');
  if (closeBtn) closeBtn.setAttribute('aria-label', t('close'));
  const customClose = document.getElementById('customClose');
  if (customClose) customClose.setAttribute('aria-label', t('close'));
  const langSelect = document.getElementById('language');
  if (langSelect) {
    langSelect.setAttribute('aria-label', t('language'));
    const autoOpt = langSelect.querySelector('option[value=""]');
    if (autoOpt) autoOpt.textContent = t('auto');
  }

  renderBoldText(document.getElementById('guideBorrow'), t('guideBorrow'));
  renderBoldText(document.getElementById('guideMul'), t('guideMul'));
  renderBoldText(document.getElementById('guideDiv'), t('guideDiv'));
  renderBoldText(document.getElementById('guideShare'), t('guideShare'));

  renderAll();
}

function initLanguageSelect() {
  const select = document.getElementById('language');
  select.textContent = '';
  const auto = document.createElement('option');
  auto.value = '';
  auto.textContent = t('auto');
  select.append(auto);
  for (const [code, dict] of Object.entries(messages)) {
    const opt = document.createElement('option');
    opt.value = code;
    opt.textContent = dict.name;
    select.append(opt);
  }
  const urlLang = matchLanguage(new URLSearchParams(location.search).get('lang'));
  select.value = urlLang ? urlLang : state.langPref;
  select.addEventListener('change', () => {
    state.langPref = select.value;
    persistPrefs();
    const url = new URL(location.href);
    if (url.searchParams.has('lang')) {
      url.searchParams.delete('lang');
      history.replaceState(history.state, '', url.href);
    }
    applyLanguage(currentLang());
  });
}

// --- Problem loading & URL Hash sync ---
function pushUndoSnapshot() {
  state.undoStack.push({
    op: state.op,
    a: state.a,
    b: state.b,
    subScratch: { ...state.subScratch },
    carries: { ...state.carries },
    entries: { ...state.entries },
    activeCellKey: state.activeCellKey,
    activeDivStep: state.activeDivStep,
    activeMulLayer: state.activeMulLayer
  });
  if (state.undoStack.length > 40) state.undoStack.shift();
}

function resetBlocksInventory() {
  state.blocksInv = Engine.splitBase10(state.a);
  state.blocksInv2 = Engine.splitBase10(state.b);
}

function loadProblem(op, a, b, options = {}) {
  const check = Engine.validateProblem(op, a, b);
  const prob = check.ok ? check : Engine.DEFAULT_PROBLEMS.sub;
  const shouldKeepUndo = Boolean(options.preserveUndo && state.solution && hasUnsavedProgress() && !state.revealed && !allCellsFilledCorrect());
  if (shouldKeepUndo) {
    pushUndoSnapshot();
  }
  state.op = prob.op;
  state.a = prob.a;
  state.b = prob.b;
  state.solution = Engine.solve(prob);
  state.subScratch = {};
  state.carries = {};
  state.entries = {};
  state.marks = {};
  if (!shouldKeepUndo) {
    state.undoStack = [];
  }
  state.hintTargetKey = '';
  state.revealed = false;
  state.activeMulLayer = 0;
  state.activeDivStep = 0;
  state.activeLamp = 'q';
  state.statusTone = '';
  state.statusVars = {};
  state.statusKey =
    prob.op === 'sub' ? 'promptSub' :
    prob.op === 'add' ? 'promptAdd' :
    prob.op === 'mul' ? 'promptMul' : 'promptDiv';

  if (typeof options.blocks === 'boolean') {
    state.showBlocks = options.blocks;
  }
  resetBlocksInventory();
  buildCellOrder();
  state.activeCellKey = state.cellOrder[0] || '';

  if (options.updateHash !== false && location.protocol !== 'file:') {
    const hash = Engine.formatHashProblem(prob, state.showBlocks);
    if (hash && location.hash !== hash) {
      history.replaceState(history.state, '', location.pathname + location.search + hash);
    }
  }
  renderAll();
  if (shouldKeepUndo) {
    showToast(t('statusSwitchedUndo'));
  }
}

function buildCellOrder() {
  const sol = state.solution;
  const order = [];
  if (sol.op === 'add' || sol.op === 'sub') {
    for (let c = sol.cols - 1; c >= 0; c--) {
      order.push('ans:' + c);
    }
  } else if (sol.op === 'mul') {
    for (const layer of sol.layers) {
      for (let c = layer.endCol; c >= 0; c--) {
        if (layer.digits[c] !== null) {
          order.push('mul:' + layer.index + ':' + c);
        }
      }
    }
    if (sol.hasMultipleLayers) {
      for (let c = sol.cols - 1; c >= 0; c--) {
        order.push('sum:' + c);
      }
    }
  } else if (sol.op === 'div') {
    for (const step of sol.steps) {
      if (step.kind === 'q') order.push('div:q:' + step.col);
      else if (step.kind === 'm') order.push('div:m:' + step.cycle + ':' + step.col);
      else if (step.kind === 's') order.push('div:s:' + step.cycle + ':' + step.col);
      else if (step.kind === 'b') order.push('div:b:' + step.cycle + ':' + step.col);
    }
  }
  state.cellOrder = order;
}

function expectedDigitMap() {
  const sol = state.solution;
  const map = {};
  if (sol.op === 'add' || sol.op === 'sub') {
    for (let c = 0; c < sol.cols; c++) {
      if (sol.resultDigits[c] !== null) map['ans:' + c] = String(sol.resultDigits[c]);
    }
  } else if (sol.op === 'mul') {
    for (const layer of sol.layers) {
      for (let c = 0; c < sol.cols; c++) {
        if (layer.digits[c] !== null) map['mul:' + layer.index + ':' + c] = String(layer.digits[c]);
      }
    }
    if (sol.hasMultipleLayers) {
      for (let c = 0; c < sol.cols; c++) {
        if (sol.resultDigits[c] !== null) map['sum:' + c] = String(sol.resultDigits[c]);
      }
    }
  } else if (sol.op === 'div') {
    for (const step of sol.steps) {
      if (step.kind === 'q') map['div:q:' + step.col] = String(step.digit);
      else if (step.kind === 'm') map['div:m:' + step.cycle + ':' + step.col] = String(step.digit);
      else if (step.kind === 's') map['div:s:' + step.cycle + ':' + step.col] = String(step.digit);
      else if (step.kind === 'b') map['div:b:' + step.cycle + ':' + step.col] = String(step.digit);
    }
  }
  return map;
}

function divStepIndexForCell(cellKey) {
  if (state.op !== 'div' || !state.solution) return -1;
  const steps = state.solution.steps;
  for (let i = 0; i < steps.length; i++) {
    const s = steps[i];
    const key = s.kind === 'q' ? 'div:q:' + s.col : 'div:' + s.kind + ':' + s.cycle + ':' + s.col;
    if (key === cellKey) return i;
  }
  return -1;
}

function syncDivLampForCell(cellKey) {
  if (state.op !== 'div') return;
  if (cellKey.startsWith('div:q:')) state.activeLamp = 'q';
  else if (cellKey.startsWith('div:m:')) state.activeLamp = 'm';
  else if (cellKey.startsWith('div:s:')) state.activeLamp = 's';
  else if (cellKey.startsWith('div:b:')) state.activeLamp = 'b';
  const stepIdx = divStepIndexForCell(cellKey);
  if (stepIdx >= 0) state.activeDivStep = stepIdx;
}

// --- Rendering ---
function makeEl(tag, className, text) {
  const el = document.createElement(tag);
  if (className) el.className = className;
  if (text !== undefined && text !== null) el.textContent = String(text);
  return el;
}

function pvClass(placeFromRight) {
  return 'pv-' + Math.min(placeFromRight, 6);
}

function renderHeaderAndTabs() {
  for (const btn of document.querySelectorAll('.op-tab')) {
    const selected = btn.dataset.op === state.op;
    btn.setAttribute('aria-selected', String(selected));
  }

  const blocksBtn = document.getElementById('blocksToggle');
  blocksBtn.setAttribute('aria-pressed', String(state.showBlocks));
  document.getElementById('blocksPanel').hidden = !state.showBlocks;

  document.getElementById('undoBtn').disabled = state.undoStack.length === 0;

  const wrap = document.getElementById('boardWrap');
  wrap.classList.toggle('no-colors', !state.showColors);
  wrap.classList.toggle('no-labels', !state.showLabels);

  const statusBar = document.getElementById('statusBar');
  statusBar.textContent = t(state.statusKey, state.statusVars);
  statusBar.className = 'status-bar' + (state.statusTone ? ' is-' + state.statusTone : '');
}

function renderDivLamps() {
  const wrap = document.getElementById('divLamps');
  if (state.op !== 'div') {
    wrap.hidden = true;
    wrap.textContent = '';
    return;
  }
  wrap.hidden = false;
  wrap.textContent = '';
  const items = [
    { key: 'q', label: 'stepQ' },
    { key: 'm', label: 'stepM' },
    { key: 's', label: 'stepS' },
    { key: 'c', label: 'stepC' },
    { key: 'b', label: 'stepB' }
  ];
  const order = ['q', 'm', 's', 'c', 'b'];
  const activeIdx = order.indexOf(state.activeLamp);
  for (const [idx, item] of items.entries()) {
    const pill = makeEl('div', 'lamp');
    if (idx === activeIdx) pill.classList.add('is-active');
    else if (idx < activeIdx) pill.classList.add('is-done');
    pill.append(makeEl('span', 'lamp-dot'));
    pill.append(makeEl('span', '', t(item.label)));
    wrap.append(pill);
  }
}

function makeAnsButton(cellKey, placeFromRight, extraClass) {
  const btn = makeEl('button', 'ans-cell ' + pvClass(placeFromRight) + (extraClass ? ' ' + extraClass : ''));
  btn.type = 'button';
  btn.dataset.cell = cellKey;
  btn.textContent = state.entries[cellKey] ?? '';
  btn.setAttribute('aria-label', placeLabel(placeFromRight) + ' ' + (state.entries[cellKey] ?? ''));
  if (state.activeCellKey === cellKey) btn.classList.add('is-active');
  if (state.marks[cellKey] === 'correct') btn.classList.add('is-correct');
  if (state.marks[cellKey] === 'wrong') btn.classList.add('is-wrong');
  if (state.hintTargetKey === cellKey) btn.classList.add('is-hint-target');
  btn.addEventListener('click', () => {
    state.activeCellKey = cellKey;
    state.hintTargetKey = '';
    if (cellKey.startsWith('mul:')) {
      state.activeMulLayer = Number(cellKey.split(':')[1]);
    }
    syncDivLampForCell(cellKey);
    AudioFX.tick();
    renderAll();
  });
  return btn;
}

function appendPlaceHeader(board, cols, leadingCount, trailingCount = 0) {
  for (let i = 0; i < leadingCount; i++) {
    const empty = makeEl('div', 'pv-head');
    empty.style.visibility = 'hidden';
    empty.textContent = ' ';
    board.append(empty);
  }
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const head = makeEl('div', 'pv-head ' + pvClass(place), placeLabel(place));
    board.append(head);
  }
  for (let i = 0; i < trailingCount; i++) {
    const empty = makeEl('div', 'pv-head');
    empty.style.visibility = 'hidden';
    empty.textContent = ' ';
    board.append(empty);
  }
}

function renderAddBoard(board, sol) {
  const cols = sol.cols;
  board.style.gridTemplateColumns = `auto repeat(${cols}, var(--cell-size))`;
  appendPlaceHeader(board, cols, 1);

  // Carry scratch row
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const key = 'add:' + c;
    const btn = makeEl('button', 'scratch-btn ' + pvClass(place));
    btn.type = 'button';
    const val = state.carries[key] || 0;
    btn.textContent = val ? String(val) : '';
    btn.setAttribute('aria-label', t('carryLabel') + ' ' + placeLabel(place));
    if (val) btn.classList.add('is-active-carry');
    if (state.hintTargetKey === key) btn.classList.add('is-hint-target');
    btn.addEventListener('click', () => {
      pushUndoSnapshot();
      state.carries[key] = val ? 0 : 1;
      state.hintTargetKey = '';
      AudioFX.scratch();
      renderAll();
    });
    board.append(btn);
  }

  // Row A
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.aDigits[c];
    board.append(makeEl('div', d === null ? 'col-cell is-empty' : 'col-cell ' + pvClass(place), d === null ? '' : d));
  }

  // Row B
  board.append(makeEl('div', 'col-cell is-op', '+'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.bDigits[c];
    board.append(makeEl('div', d === null ? 'col-cell is-empty' : 'col-cell ' + pvClass(place), d === null ? '' : d));
  }

  // Horizontal rule
  board.append(makeEl('div', 'workbook-rule'));

  // Answer row
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    board.append(makeAnsButton('ans:' + c, place));
  }
}

function renderSubBoard(board, sol) {
  const cols = sol.cols;
  board.style.gridTemplateColumns = `auto repeat(${cols}, var(--cell-size))`;
  appendPlaceHeader(board, cols, 1);

  // Borrow annotation row
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.aDigits[c];
    const btn = makeEl('button', 'scratch-btn ' + pvClass(place));
    btn.type = 'button';
    if (d === null) {
      btn.style.visibility = 'hidden';
      btn.disabled = true;
    } else {
      const cycle = Engine.getSubScratchCycle(d, c, cols, sol.leftmostNonZero);
      const idx = (state.subScratch[c] || 0) % cycle.length;
      const mark = cycle[idx];
      btn.setAttribute('aria-label', t('borrowLabel') + ' ' + placeLabel(place));
      if (mark.mode !== 'plain') {
        btn.classList.add('is-active-carry');
        if (mark.prev !== null) {
          btn.append(makeEl('span', 'scratch-prev', mark.prev));
        }
        btn.append(makeEl('span', 'scratch-curr', mark.value));
      }
      if (state.hintTargetKey === 'sub:' + c) btn.classList.add('is-hint-target');
      btn.addEventListener('click', () => {
        pushUndoSnapshot();
        state.subScratch[c] = (idx + 1) % cycle.length;
        state.hintTargetKey = '';
        AudioFX.scratch();
        renderAll();
      });
    }
    board.append(btn);
  }

  // Minuend row (tap digit directly to slash & borrow!)
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.aDigits[c];
    const btn = makeEl('button', 'minuend-btn ' + pvClass(place));
    btn.type = 'button';
    if (d === null) {
      btn.classList.add('is-blank');
      btn.disabled = true;
      btn.textContent = '';
    } else {
      const cycle = Engine.getSubScratchCycle(d, c, cols, sol.leftmostNonZero);
      const idx = (state.subScratch[c] || 0) % cycle.length;
      btn.textContent = String(d);
      btn.setAttribute('aria-label', placeLabel(place) + ' ' + d + ' ' + t('borrowLabel'));
      if (idx > 0) btn.classList.add('is-slashed');
      if (state.hintTargetKey === 'sub:' + c) btn.classList.add('is-hint-target');
      btn.addEventListener('click', () => {
        pushUndoSnapshot();
        state.subScratch[c] = (idx + 1) % cycle.length;
        state.hintTargetKey = '';
        AudioFX.scratch();
        renderAll();
      });
    }
    board.append(btn);
  }

  // Subtrahend row
  board.append(makeEl('div', 'col-cell is-op', '−'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.bDigits[c];
    board.append(makeEl('div', d === null ? 'col-cell is-empty' : 'col-cell ' + pvClass(place), d === null ? '' : d));
  }

  // Rule
  board.append(makeEl('div', 'workbook-rule'));

  // Answer row
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    board.append(makeAnsButton('ans:' + c, place));
  }
}

function renderMulBoard(board, sol) {
  const cols = sol.cols;
  board.style.gridTemplateColumns = `auto repeat(${cols}, var(--cell-size))`;
  appendPlaceHeader(board, cols, 1);

  // Carry scratch row for active partial product layer
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const key = 'mulc:' + state.activeMulLayer + ':' + c;
    const val = state.carries[key] || 0;
    const btn = makeEl('button', 'scratch-btn ' + pvClass(place));
    btn.type = 'button';
    btn.textContent = val ? String(val) : '';
    btn.setAttribute('aria-label', t('carryLabel') + ' ' + placeLabel(place));
    if (val) btn.classList.add('is-active-carry');
    btn.addEventListener('click', () => {
      pushUndoSnapshot();
      state.carries[key] = (val + 1) % 9;
      AudioFX.scratch();
      renderAll();
    });
    board.append(btn);
  }

  // Multiplicand A
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.aDigits[c];
    board.append(makeEl('div', d === null ? 'col-cell is-empty' : 'col-cell ' + pvClass(place), d === null ? '' : d));
  }

  // Multiplier B
  board.append(makeEl('div', 'col-cell is-op', '×'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const d = sol.bDigits[c];
    const cell = makeEl('div', d === null ? 'col-cell is-empty' : 'col-cell ' + pvClass(place), d === null ? '' : d);
    const layer = sol.layers.find(l => l.factorCol === c);
    if (layer && layer.index === state.activeMulLayer) {
      cell.classList.add('is-highlighted-row');
    }
    board.append(cell);
  }

  board.append(makeEl('div', 'workbook-rule'));

  // Staggered partial product layers (each color-tagged to its multiplier digit!)
  for (const layer of sol.layers) {
    const tag = makeEl('div', 'col-cell is-row-tag ' + pvClass(layer.shift), '×' + layer.placeValue);
    tag.style.color = 'var(--pc)';
    board.append(tag);
    for (let c = 0; c < cols; c++) {
      const place = cols - 1 - c;
      if (c > layer.endCol) {
        const ghost = makeEl('div', 'ans-cell is-shift-zero', '0');
        ghost.title = t('shiftZeroTitle');
        board.append(ghost);
      } else if (layer.digits[c] !== null) {
        board.append(makeAnsButton('mul:' + layer.index + ':' + c, place, layer.index === state.activeMulLayer ? 'is-highlighted-row' : ''));
      } else {
        board.append(makeEl('div', 'col-cell is-empty'));
      }
    }
  }

  // Final sum row if multi-digit multiplier
  if (sol.hasMultipleLayers) {
    board.append(makeEl('div', 'workbook-rule is-soft'));
    board.append(makeEl('div', 'col-cell is-op', '+'));
    for (let c = 0; c < cols; c++) {
      const place = cols - 1 - c;
      board.append(makeAnsButton('sum:' + c, place));
    }
  }
}

function renderDivBoard(board, sol) {
  const cols = sol.cols;
  board.style.gridTemplateColumns = `auto repeat(${cols}, var(--cell-size))`;

  // Place headers over dividend columns
  appendPlaceHeader(board, cols, 1);

  // Quotient row
  board.append(makeEl('div', 'col-cell is-op'));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    if (sol.qDigits[c] !== null) {
      board.append(makeAnsButton('div:q:' + c, place));
    } else {
      board.append(makeEl('div', 'col-cell is-empty'));
    }
  }

  // Divisor + bracket + dividend row
  board.append(makeEl('div', 'div-divisor', sol.divisor));
  for (let c = 0; c < cols; c++) {
    const place = cols - 1 - c;
    const cell = makeEl('div', 'col-cell div-dividend-top ' + pvClass(place), sol.dDigits[c]);
    if (c === 0) cell.classList.add('div-dividend-first');
    board.append(cell);
  }

  // Sequential cycle rows: Product -> Rule -> Diff (+ brought-down digit & dashed arrow!)
  for (const cy of sol.cycles) {
    // Product row with minus sign
    board.append(makeEl('div', 'div-minus-cell', '−'));
    for (let c = 0; c < cols; c++) {
      const place = cols - 1 - c;
      if (cy.productDigits[c] !== null && c >= cy.productStartCol && c <= cy.endCol) {
        board.append(makeAnsButton('div:m:' + cy.index + ':' + c, place));
      } else {
        board.append(makeEl('div', 'col-cell is-empty'));
      }
    }

    // Partial horizontal subtraction rule covering active columns
    board.append(makeEl('div', 'div-bring-cell'));
    const spanStart = Math.min(cy.productStartCol, cy.diffStartCol);
    const spanEnd = cy.bringDown ? cy.bringDown.col : cy.endCol;
    for (let c = 0; c < cols; c++) {
      const bar = makeEl('div', '');
      if (c >= spanStart && c <= spanEnd) {
        bar.className = 'div-rule-cell' + (c > spanStart ? ' is-cont' : '');
      }
      if (cy.bringDown && c === cy.bringDown.col) {
        bar.classList.add('is-drop');
        bar.textContent = '↓';
      }
      board.append(bar);
    }

    // Difference row (+ bring down digit on the right!)
    board.append(makeEl('div', 'col-cell is-op'));
    for (let c = 0; c < cols; c++) {
      const place = cols - 1 - c;
      if (c >= cy.diffStartCol && c <= cy.endCol) {
        board.append(makeAnsButton('div:s:' + cy.index + ':' + c, place));
      } else if (cy.bringDown && c === cy.bringDown.col) {
        board.append(makeAnsButton('div:b:' + cy.index + ':' + c, place));
      } else {
        board.append(makeEl('div', 'col-cell is-empty'));
      }
    }
  }

  // Final remainder line if remainder > 0 or revealed
  if (sol.remainder > 0 || state.revealed) {
    const remRow = makeEl('div', 'div-rem-badge');
    remRow.style.gridColumn = '1 / -1';
    remRow.style.justifyContent = 'flex-end';
    remRow.textContent = t('remainderLabel') + ' = ' + (state.revealed || allCellsFilledCorrect() ? sol.remainder : '?');
    board.append(remRow);
  }
}

function allCellsFilledCorrect() {
  return Engine.evaluateEntries(expectedDigitMap(), state.entries).allCorrect;
}

function renderBoard() {
  const board = document.getElementById('board');
  board.textContent = '';
  const sol = state.solution;
  if (sol.op === 'add') renderAddBoard(board, sol);
  else if (sol.op === 'sub') renderSubBoard(board, sol);
  else if (sol.op === 'mul') renderMulBoard(board, sol);
  else renderDivBoard(board, sol);
}

// --- Base-10 Blocks Visual Helper ---
function appendBlocksOf(container, count, cls, maxShow, takenCount = 0) {
  const shown = Math.min(count, maxShow);
  const visibleTaken = Math.min(shown, takenCount);
  for (let i = 0; i < shown; i++) {
    const item = makeEl('span', cls);
    if (i >= shown - visibleTaken) item.classList.add('b-taken');
    container.append(item);
  }
  if (count > maxShow) {
    container.append(makeEl('small', '', '+' + (count - maxShow)));
  }
}

function renderBlocksPanel() {
  if (!state.showBlocks) return;
  const actions = document.getElementById('blocksActions');
  const note = document.getElementById('blocksNote');
  const canvas = document.getElementById('blocksCanvas');
  actions.textContent = '';
  canvas.textContent = '';

  const maxLimit = 9999;
  if (state.a > maxLimit || (state.op === 'add' && state.b > maxLimit)) {
    note.textContent = t('blocksTooLarge');
    return;
  }

  if (state.op === 'sub') {
    note.textContent = t('blocksSubNote');
    const bSplit = Engine.splitBase10(state.b);

    const mkBtn = (labelKey, enabled, onClick) => {
      const btn = makeEl('button', 'mini-btn', t(labelKey));
      btn.type = 'button';
      btn.disabled = !enabled;
      btn.addEventListener('click', () => {
        AudioFX.scratch();
        onClick();
        renderBlocksPanel();
      });
      return btn;
    };

    actions.append(
      mkBtn('blocksBreakTh', state.blocksInv.thousands > 0, () => {
        state.blocksInv.thousands--;
        state.blocksInv.hundreds += 10;
      }),
      mkBtn('blocksBreakH', state.blocksInv.hundreds > 0, () => {
        state.blocksInv.hundreds--;
        state.blocksInv.tens += 10;
      }),
      mkBtn('blocksBreakT', state.blocksInv.tens > 0, () => {
        state.blocksInv.tens--;
        state.blocksInv.ones += 10;
      }),
      mkBtn('blocksReset', true, () => resetBlocksInventory())
    );

    const groups = makeEl('div', 'block-groups');
    const defs = [
      { key: 'thousands', pv: 3, label: placeLabel(3), cls: 'b-cube', take: bSplit.thousands, max: 9 },
      { key: 'hundreds', pv: 2, label: placeLabel(2), cls: 'b-flat', take: bSplit.hundreds, max: 20 },
      { key: 'tens', pv: 1, label: placeLabel(1), cls: 'b-rod', take: bSplit.tens, max: 24 },
      { key: 'ones', pv: 0, label: placeLabel(0), cls: 'b-unit', take: bSplit.ones, max: 30 }
    ];
    for (const d of defs) {
      const col = makeEl('div', 'block-col ' + pvClass(d.pv));
      const head = makeEl('div', 'block-col-head');
      head.append(makeEl('span', '', d.label + ' (' + state.blocksInv[d.key] + ')'));
      if (d.take > 0) head.append(makeEl('span', '', '−' + d.take));
      const items = makeEl('div', 'block-items');
      const count = state.blocksInv[d.key];
      const takenHere = Math.min(count, d.take);
      appendBlocksOf(items, count, d.cls, d.max, takenHere);
      col.append(head, items);
      groups.append(col);
    }
    canvas.append(groups);
  } else if (state.op === 'add') {
    note.textContent = t('blocksAddNote');
    const canMerge = state.blocksInv.ones >= 10 || state.blocksInv.tens >= 10 || state.blocksInv.hundreds >= 10;
    const sum = {
      thousands: state.blocksInv.thousands + state.blocksInv2.thousands,
      hundreds: state.blocksInv.hundreds + state.blocksInv2.hundreds,
      tens: state.blocksInv.tens + state.blocksInv2.tens,
      ones: state.blocksInv.ones + state.blocksInv2.ones
    };
    const anyCarry = sum.ones >= 10 || sum.tens >= 10 || sum.hundreds >= 10;

    const mergeBtn = makeEl('button', 'mini-btn', t('blocksMerge'));
    mergeBtn.type = 'button';
    mergeBtn.disabled = !(canMerge || anyCarry);
    mergeBtn.addEventListener('click', () => {
      AudioFX.chime();
      const total = {
        thousands: state.blocksInv.thousands + state.blocksInv2.thousands,
        hundreds: state.blocksInv.hundreds + state.blocksInv2.hundreds,
        tens: state.blocksInv.tens + state.blocksInv2.tens,
        ones: state.blocksInv.ones + state.blocksInv2.ones
      };
      if (total.ones >= 10) { total.tens += Math.floor(total.ones / 10); total.ones %= 10; }
      if (total.tens >= 10) { total.hundreds += Math.floor(total.tens / 10); total.tens %= 10; }
      if (total.hundreds >= 10) { total.thousands += Math.floor(total.hundreds / 10); total.hundreds %= 10; }
      state.blocksInv = total;
      state.blocksInv2 = { thousands: 0, hundreds: 0, tens: 0, ones: 0 };
      renderBlocksPanel();
    });
    const resetBtn = makeEl('button', 'mini-btn', t('blocksReset'));
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => { resetBlocksInventory(); renderBlocksPanel(); });
    actions.append(mergeBtn, resetBtn);

    const groups = makeEl('div', 'block-groups');
    const defs = [
      { key: 'thousands', pv: 3, label: placeLabel(3), cls: 'b-cube', max: 12 },
      { key: 'hundreds', pv: 2, label: placeLabel(2), cls: 'b-flat', max: 20 },
      { key: 'tens', pv: 1, label: placeLabel(1), cls: 'b-rod', max: 24 },
      { key: 'ones', pv: 0, label: placeLabel(0), cls: 'b-unit', max: 30 }
    ];
    for (const d of defs) {
      const col = makeEl('div', 'block-col ' + pvClass(d.pv));
      const head = makeEl('div', 'block-col-head');
      head.append(makeEl('span', '', d.label + ' (' + sum[d.key] + ')'));
      const items = makeEl('div', 'block-items');
      appendBlocksOf(items, sum[d.key], d.cls, d.max, 0);
      col.append(head, items);
      groups.append(col);
    }
    canvas.append(groups);
  } else if (state.op === 'mul') {
    note.textContent = t('blocksMulNote');
    const sol = state.solution;
    const solved = state.revealed || allCellsFilledCorrect();
    const area = makeEl('div', 'area-split');
    const maxVal = solved ? Math.max(1, sol.result) : Math.max(1, sol.b);
    for (const layer of sol.layers) {
      const row = makeEl('div', 'area-row ' + pvClass(layer.shift));
      const partialTotal = layer.value * Math.pow(10, layer.shift);
      const labelText = solved
        ? sol.a + ' × ' + layer.placeValue + ' = ' + partialTotal
        : sol.a + ' × ' + layer.placeValue + ' = ?';
      const label = makeEl('span', '', labelText);
      label.style.minWidth = '10rem';
      const bar = makeEl('span', 'area-bar');
      const ratio = solved ? (partialTotal / maxVal) : (layer.placeValue / maxVal);
      bar.style.width = Math.max(4, Math.round(ratio * 100)) + '%';
      row.append(label, bar);
      area.append(row);
    }
    canvas.append(area);
  } else {
    const sol = state.solution;
    const solved = state.revealed || allCellsFilledCorrect();
    note.textContent = solved
      ? t('blocksDivNote', { a: sol.dividend, b: sol.divisor, r: sol.remainder })
      : t('blocksDivNoteMasked', { a: sol.dividend, b: sol.divisor });
    const trays = makeEl('div', 'div-trays');
    const showGroups = Math.min(sol.divisor, 12);
    for (let i = 0; i < showGroups; i++) {
      trays.append(makeEl('div', 'div-tray', '#' + (i + 1) + ': ' + (solved ? sol.quotient : '?')));
    }
    if (sol.divisor > 12) {
      trays.append(makeEl('div', 'div-tray', solved
        ? '… × ' + sol.divisor + ' → ' + t('blocksEqualGroups', { q: sol.quotient, r: sol.remainder })
        : '… × ' + sol.divisor + ' → ?'));
    }
    if (solved && sol.remainder > 0) {
      const rem = makeEl('div', 'div-tray pv-0', t('remainderLabel') + ': ' + sol.remainder);
      rem.style.borderColor = 'var(--pv0-bd)';
      rem.style.background = 'var(--pv0-bg)';
      rem.style.color = 'var(--pv0)';
      trays.append(rem);
    }
    canvas.append(trays);
  }
}

function renderAll() {
  renderHeaderAndTabs();
  renderDivLamps();
  renderBoard();
  renderBlocksPanel();
}

// --- Input & core actions ---
function enterDigit(digit) {
  if (!state.activeCellKey) return;
  const enteredKey = state.activeCellKey;
  pushUndoSnapshot();
  state.entries[enteredKey] = String(digit);
  delete state.marks[enteredKey];
  state.hintTargetKey = '';
  state.revealed = false;
  AudioFX.tick();

  let litCompareLamp = false;
  if (state.op === 'div') {
    const curIdx = divStepIndexForCell(enteredKey);
    if (curIdx >= 0) {
      state.activeDivStep = curIdx;
      const nextStep = state.solution.steps[curIdx + 1];
      if (nextStep && nextStep.kind === 'c') {
        state.activeDivStep = curIdx + 1;
        litCompareLamp = true;
      }
    }
  }

  if (state.autoMove) {
    const atEnd = state.cellOrder.indexOf(enteredKey) === state.cellOrder.length - 1;
    moveCursor(1);
    if (litCompareLamp && atEnd) {
      state.activeLamp = 'c';
    }
  } else if (litCompareLamp) {
    state.activeLamp = 'c';
  }
  renderAll();
}

function eraseDigit() {
  if (!state.activeCellKey) return;
  if (state.entries[state.activeCellKey]) {
    pushUndoSnapshot();
    delete state.entries[state.activeCellKey];
    delete state.marks[state.activeCellKey];
    AudioFX.tick();
  } else {
    moveCursor(-1);
    if (state.entries[state.activeCellKey]) {
      pushUndoSnapshot();
      delete state.entries[state.activeCellKey];
      delete state.marks[state.activeCellKey];
    }
  }
  renderAll();
}

function moveCursor(delta) {
  const order = state.cellOrder;
  if (!order.length) return;
  const idx = order.indexOf(state.activeCellKey);
  const next = idx === -1 ? 0 : Math.max(0, Math.min(order.length - 1, idx + delta));
  state.activeCellKey = order[next];
  if (state.activeCellKey.startsWith('mul:')) {
    state.activeMulLayer = Number(state.activeCellKey.split(':')[1]);
  }
  syncDivLampForCell(state.activeCellKey);
}

function toggleScratchForActiveCell() {
  const sol = state.solution;
  if (!sol || !state.activeCellKey) return;
  const parts = state.activeCellKey.split(':');
  const col = Number(parts[parts.length - 1]);
  if (!Number.isInteger(col) || col < 0 || col >= sol.cols) return;

  if (sol.op === 'sub') {
    const d = sol.aDigits[col];
    if (d === null) return;
    const cycle = Engine.getSubScratchCycle(d, col, sol.cols, sol.leftmostNonZero);
    const idx = (state.subScratch[col] || 0) % cycle.length;
    pushUndoSnapshot();
    state.subScratch[col] = (idx + 1) % cycle.length;
    state.hintTargetKey = '';
    AudioFX.scratch();
    renderAll();
  } else if (sol.op === 'add') {
    const key = 'add:' + col;
    pushUndoSnapshot();
    state.carries[key] = state.carries[key] ? 0 : 1;
    state.hintTargetKey = '';
    AudioFX.scratch();
    renderAll();
  } else if (sol.op === 'mul') {
    const key = 'mulc:' + state.activeMulLayer + ':' + col;
    const val = state.carries[key] || 0;
    pushUndoSnapshot();
    state.carries[key] = (val + 1) % 9;
    state.hintTargetKey = '';
    AudioFX.scratch();
    renderAll();
  }
}

function hasMissingBorrowMarks(sol) {
  if (sol.op !== 'sub' || !sol.borrowActions.length) return false;
  for (const action of sol.borrowActions) {
    const cycle = Engine.getSubScratchCycle(sol.aDigits[action.col], action.col, sol.cols, sol.leftmostNonZero);
    const curIdx = (state.subScratch[action.col] || 0) % cycle.length;
    const curVal = curIdx === 0 ? sol.aDigits[action.col] : cycle[curIdx].value;
    if (curVal !== action.to) return true;
  }
  return false;
}

function hasMissingCarryMarks(sol) {
  if (sol.op !== 'add') return false;
  for (let c = 0; c < sol.cols; c++) {
    if (sol.carries[c] > 0 && !state.carries['add:' + c]) return true;
  }
  return false;
}

function checkAnswers() {
  const exp = expectedDigitMap();
  const res = Engine.evaluateEntries(exp, state.entries);
  state.marks = res.marks;
  if (res.allCorrect) {
    state.statusKey = 'statusCorrect';
    state.statusVars = {};
    state.statusTone = 'ok';
    AudioFX.chime();
  } else if (res.wrong > 0) {
    if (state.op === 'sub' && hasMissingBorrowMarks(state.solution)) {
      state.statusKey = 'statusCheckBorrow';
    } else if (state.op === 'add' && hasMissingCarryMarks(state.solution)) {
      state.statusKey = 'statusCheckCarry';
    } else {
      state.statusKey = 'statusCheckFix';
    }
    state.statusVars = {};
    state.statusTone = 'warn';
    AudioFX.softNo();
  } else {
    state.statusKey = 'statusIncomplete';
    state.statusVars = {};
    state.statusTone = 'warn';
    AudioFX.softNo();
  }
  renderAll();
}

function stepHint() {
  const sol = state.solution;
  state.statusTone = '';

  if (sol.op === 'sub') {
    // Guide borrowing chain first!
    for (const action of sol.borrowActions) {
      const cycle = Engine.getSubScratchCycle(sol.aDigits[action.col], action.col, sol.cols, sol.leftmostNonZero);
      const curIdx = (state.subScratch[action.col] || 0) % cycle.length;
      const curVal = curIdx === 0 ? sol.aDigits[action.col] : cycle[curIdx].value;
      if (curVal !== action.to) {
        state.hintTargetKey = 'sub:' + action.col;
        state.statusKey = 'hintBorrow';
        state.statusVars = {
          place: placeLabel(sol.cols - 1 - action.col),
          from: sol.aDigits[action.col],
          to: action.to
        };
        AudioFX.tick();
        renderAll();
        return;
      }
    }
  } else if (sol.op === 'add') {
    for (let c = sol.cols - 1; c >= 0; c--) {
      if (sol.carries[c] > 0 && !state.carries['add:' + c]) {
        state.hintTargetKey = 'add:' + c;
        state.statusKey = 'hintCarry';
        state.statusVars = { val: sol.carries[c], place: placeLabel(sol.cols - 1 - c) };
        AudioFX.tick();
        renderAll();
        return;
      }
    }
  } else if (sol.op === 'div') {
    const exp = expectedDigitMap();
    let furthestAnswered = -1;
    for (let i = 0; i < sol.steps.length; i++) {
      const s = sol.steps[i];
      if (s.kind === 'c') continue;
      const key = s.kind === 'q' ? 'div:q:' + s.col : 'div:' + s.kind + ':' + s.cycle + ':' + s.col;
      if (state.entries[key] !== undefined && state.entries[key] !== '') {
        furthestAnswered = i;
      }
    }
    for (let i = 0; i < sol.steps.length; i++) {
      const step = sol.steps[i];
      state.activeLamp = step.kind;
      const cy = sol.cycles[step.cycle];
      if (step.kind === 'c') {
        if (i > state.activeDivStep && i > furthestAnswered) {
          state.activeDivStep = i;
          state.statusKey = 'hintDivC';
          state.statusVars = { diff: step.diff, d: step.divisor };
          AudioFX.tick();
          renderAll();
          return;
        }
        continue;
      }
      const key = step.kind === 'q' ? 'div:q:' + step.col : 'div:' + step.kind + ':' + step.cycle + ':' + step.col;
      if (state.entries[key] !== exp[key]) {
        state.activeCellKey = key;
        state.hintTargetKey = key;
        state.activeDivStep = i;
        if (step.kind === 'q') {
          state.statusKey = 'hintDivQ';
          state.statusVars = { p: cy.partial, d: sol.divisor };
        } else if (step.kind === 'm') {
          state.statusKey = 'hintDivM';
          state.statusVars = { q: cy.qDigit, d: sol.divisor, prod: cy.product };
        } else if (step.kind === 's') {
          state.statusKey = 'hintDivS';
          state.statusVars = { p: cy.partial, prod: cy.product, diff: cy.diff };
        } else if (step.kind === 'b') {
          state.statusKey = 'hintDivB';
          state.statusVars = { digit: step.digit, diff: cy.diff };
        }
        AudioFX.tick();
        renderAll();
        return;
      }
    }
  } else if (sol.op === 'mul') {
    const exp = expectedDigitMap();
    for (const k of state.cellOrder) {
      if (state.entries[k] !== exp[k]) {
        state.activeCellKey = k;
        state.hintTargetKey = k;
        if (k.startsWith('mul:')) {
          const layerIdx = Number(k.split(':')[1]);
          const layer = sol.layers[layerIdx];
          state.activeMulLayer = layerIdx;
          state.statusKey = 'hintMulRow';
          state.statusVars = { factor: layer.placeValue, place: placeLabel(layer.shift) };
        } else {
          state.statusKey = 'hintMulSum';
          state.statusVars = {};
        }
        AudioFX.tick();
        renderAll();
        return;
      }
    }
  }

  state.hintTargetKey = '';
  state.statusKey = 'hintNoMore';
  state.statusVars = {};
  AudioFX.tick();
  renderAll();
}

function revealSolution() {
  pushUndoSnapshot();
  const sol = state.solution;
  const exp = expectedDigitMap();
  state.entries = { ...exp };
  state.marks = {};
  for (const k of Object.keys(exp)) state.marks[k] = 'correct';

  if (sol.op === 'sub') {
    state.subScratch = {};
    for (let c = 0; c < sol.cols; c++) {
      if (sol.lent[c] || sol.borrowed[c]) {
        const cycle = Engine.getSubScratchCycle(sol.aDigits[c], c, sol.cols, sol.leftmostNonZero);
        const target = sol.expectedTop[c];
        const matchIdx = cycle.findIndex(item => item.value === target);
        if (matchIdx > 0) state.subScratch[c] = matchIdx;
      }
    }
  } else if (sol.op === 'add') {
    state.carries = {};
    for (let c = 0; c < sol.cols; c++) {
      if (sol.carries[c] > 0) state.carries['add:' + c] = sol.carries[c];
    }
  }
  state.revealed = true;
  state.hintTargetKey = '';
  state.statusKey = 'statusRevealed';
  state.statusVars = {};
  state.statusTone = 'ok';
  AudioFX.chime();
  renderAll();
}

function undoLast() {
  const prev = state.undoStack.pop();
  if (!prev) return;
  if (prev.op && (prev.op !== state.op || prev.a !== state.a || prev.b !== state.b)) {
    state.op = prev.op;
    state.a = prev.a;
    state.b = prev.b;
    state.solution = Engine.solve({ op: state.op, a: state.a, b: state.b });
    resetBlocksInventory();
    buildCellOrder();
    if (location.protocol !== 'file:') {
      const hash = Engine.formatHashProblem({ op: state.op, a: state.a, b: state.b }, state.showBlocks);
      if (hash && location.hash !== hash) {
        history.replaceState(history.state, '', location.pathname + location.search + hash);
      }
    }
  }
  state.subScratch = prev.subScratch;
  state.carries = prev.carries;
  state.entries = prev.entries;
  state.activeCellKey = prev.activeCellKey;
  state.activeDivStep = prev.activeDivStep;
  if (typeof prev.activeMulLayer === 'number') state.activeMulLayer = prev.activeMulLayer;
  syncDivLampForCell(state.activeCellKey);
  state.marks = {};
  state.revealed = false;
  state.statusKey = 'statusUndone';
  state.statusVars = {};
  state.statusTone = '';
  AudioFX.tick();
  renderAll();
}

function resetMarks() {
  if (!hasUnsavedProgress()) return;
  pushUndoSnapshot();
  state.subScratch = {};
  state.carries = {};
  state.entries = {};
  state.marks = {};
  state.hintTargetKey = '';
  state.revealed = false;
  state.activeCellKey = state.cellOrder[0] || '';
  state.activeLamp = 'q';
  state.activeDivStep = 0;
  state.statusKey = 'statusReset';
  state.statusVars = {};
  state.statusTone = '';
  AudioFX.tick();
  renderAll();
}

async function shareCurrentProblem() {
  const hash = Engine.formatHashProblem({ op: state.op, a: state.a, b: state.b }, state.showBlocks);
  const url = location.protocol === 'file:'
    ? 'https://peterkuo.github.io/column-math/' + hash
    : location.origin + location.pathname + (state.langPref ? '?lang=' + encodeURIComponent(state.langPref) : '') + hash;

  try {
    if (navigator.share) {
      await navigator.share({ title: t('appTitle'), text: state.a + ' ' + Engine.getOperatorSymbol(state.op) + ' ' + state.b, url });
      showToast(t('statusCopied'));
      return;
    }
  } catch {
    // User cancelled or share unsupported — fall through to clipboard.
  }
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(url);
      showToast(t('statusCopied'));
      return;
    }
  } catch {
    // Clipboard blocked — fall through to status bar copyable text.
  }
  state.statusKey = 'statusCopyFallback';
  state.statusVars = {};
  state.statusTone = '';
  renderHeaderAndTabs();
  document.getElementById('statusBar').textContent = t('statusCopyFallback') + ' ' + url;
  showToast(t('statusCopyFallback'));
}

// --- Custom problem dialog ---
function openCustomDialog() {
  const dlg = document.getElementById('customDialog');
  document.getElementById('customOp').value = state.op;
  document.getElementById('customA').value = String(state.a);
  document.getElementById('customB').value = String(state.b);
  document.getElementById('customError').hidden = true;

  const list = document.getElementById('presetList');
  list.textContent = '';
  for (const p of Engine.PRESETS) {
    const chip = makeEl('button', 'preset-chip', p.a + ' ' + Engine.getOperatorSymbol(p.op) + ' ' + p.b);
    chip.type = 'button';
    chip.addEventListener('click', () => {
      document.getElementById('customOp').value = p.op;
      document.getElementById('customA').value = String(p.a);
      document.getElementById('customB').value = String(p.b);
      document.getElementById('customError').hidden = true;
    });
    list.append(chip);
  }
  dlg.showModal();
}

// --- Bind events ---
function bindEvents() {
  for (const btn of document.querySelectorAll('.op-tab')) {
    btn.addEventListener('click', () => {
      const op = btn.dataset.op;
      if (!Engine.OPS.includes(op)) return;
      const def = Engine.DEFAULT_PROBLEMS[op];
      AudioFX.tick();
      loadProblem(def.op, def.a, def.b, { preserveUndo: true });
    });
  }

  document.getElementById('newBtn').addEventListener('click', () => {
    const p = Engine.generateProblem(state.op);
    AudioFX.tick();
    loadProblem(p.op, p.a, p.b, { preserveUndo: true });
  });

  document.getElementById('customBtn').addEventListener('click', openCustomDialog);
  document.getElementById('customClose').addEventListener('click', () => document.getElementById('customDialog').close());
  document.getElementById('customCancel').addEventListener('click', () => document.getElementById('customDialog').close());
  document.getElementById('customForm').addEventListener('submit', e => {
    e.preventDefault();
    const op = document.getElementById('customOp').value;
    const aVal = document.getElementById('customA').value;
    const bVal = document.getElementById('customB').value;
    const res = Engine.validateProblem(op, aVal, bVal);
    const errEl = document.getElementById('customError');
    if (!res.ok) {
      errEl.textContent = t(res.errorCode);
      errEl.hidden = false;
      AudioFX.softNo();
      return;
    }
    errEl.hidden = true;
    document.getElementById('customDialog').close();
    AudioFX.tick();
    loadProblem(res.op, res.a, res.b);
  });

  document.getElementById('blocksToggle').addEventListener('click', () => {
    state.showBlocks = !state.showBlocks;
    AudioFX.tick();
    if (location.protocol !== 'file:') {
      const hash = Engine.formatHashProblem({ op: state.op, a: state.a, b: state.b }, state.showBlocks);
      if (hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
    }
    renderAll();
  });

  document.getElementById('shareBtn').addEventListener('click', shareCurrentProblem);
  document.getElementById('undoBtn').addEventListener('click', undoLast);
  document.getElementById('hintBtn').addEventListener('click', stepHint);
  document.getElementById('revealBtn').addEventListener('click', revealSolution);
  document.getElementById('resetBtn').addEventListener('click', resetMarks);
  document.getElementById('checkBtn').addEventListener('click', checkAnswers);
  document.getElementById('backBtn').addEventListener('click', eraseDigit);
  document.getElementById('prevCellBtn').addEventListener('click', () => { moveCursor(state.op === 'div' ? -1 : 1); AudioFX.tick(); renderAll(); });
  document.getElementById('nextCellBtn').addEventListener('click', () => { moveCursor(state.op === 'div' ? 1 : -1); AudioFX.tick(); renderAll(); });

  for (const btn of document.querySelectorAll('.key-btn[data-key]')) {
    btn.addEventListener('click', () => enterDigit(btn.dataset.key));
  }

  document.getElementById('help').addEventListener('click', () => {
    document.getElementById('helpDialog').showModal();
  });

  const prefBind = (id, key) => {
    const el = document.getElementById(id);
    el.checked = Boolean(state[key]);
    el.addEventListener('change', () => {
      state[key] = el.checked;
      persistPrefs();
      renderAll();
    });
  };
  prefBind('prefSound', 'sound');
  prefBind('prefColors', 'showColors');
  prefBind('prefLabels', 'showLabels');
  prefBind('prefAutoMove', 'autoMove');

  document.getElementById('errorReloadBtn').addEventListener('click', () => {
    try { localStorage.removeItem(STORAGE_KEY); } catch {}
    document.getElementById('errorBanner').hidden = true;
    const def = Engine.DEFAULT_PROBLEMS.sub;
    loadProblem(def.op, def.a, def.b, { blocks: false, updateHash: false });
  });

  document.addEventListener('keydown', e => {
    if (document.getElementById('customDialog').open || document.getElementById('helpDialog').open) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.target && ['INPUT', 'SELECT', 'TEXTAREA'].includes(e.target.tagName)) return;
    if (/^[0-9]$/.test(e.key)) {
      e.preventDefault();
      enterDigit(e.key);
    } else if (e.key === 'Backspace' || e.key === 'Delete') {
      e.preventDefault();
      eraseDigit();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      moveCursor(state.op === 'div' ? -1 : 1);
      renderAll();
    } else if (e.key === 'ArrowRight') {
      e.preventDefault();
      moveCursor(state.op === 'div' ? 1 : -1);
      renderAll();
    } else if (e.key === ' ' || e.key === 'ArrowUp') {
      e.preventDefault();
      toggleScratchForActiveCell();
    } else if (e.key === 'Enter') {
      e.preventDefault();
      checkAnswers();
    } else if (e.key === '?') {
      e.preventDefault();
      document.getElementById('helpDialog').showModal();
    }
  });

  window.addEventListener('hashchange', () => {
    const parsed = Engine.parseHashProblem(location.hash);
    if (parsed && parsed.op) {
      loadProblem(parsed.op, parsed.a, parsed.b, { blocks: parsed.blocks, updateHash: false });
    }
  });
}

// --- Boot ---
function init() {
  initLanguageSelect();
  bindEvents();
  const parsed = Engine.parseHashProblem(location.hash);
  if (parsed && parsed.op) {
    loadProblem(parsed.op, parsed.a, parsed.b, { blocks: parsed.blocks, updateHash: false });
  } else {
    const def = Engine.DEFAULT_PROBLEMS.sub;
    loadProblem(def.op, def.a, def.b, { blocks: Boolean(parsed?.onlyBlocks), updateHash: false });
  }
  applyLanguage(currentLang());
}

init();

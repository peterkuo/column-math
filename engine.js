'use strict';

// Pure arithmetic column-math engine for addition, subtraction, multiplication and long division.
// Works identically in browsers (loaded before app.js) and in Node.js tests.
(function (root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.ColumnMathEngine = api;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const OPS = ['add', 'sub', 'mul', 'div'];
  const PLACE_KEYS = ['ones', 'tens', 'hundreds', 'thousands', 'tenThousands', 'hundredThousands', 'millions'];

  const LIMITS = Object.freeze({
    add: { aMin: 0, aMax: 99999, bMin: 0, bMax: 99999 },
    sub: { aMin: 0, aMax: 99999, bMin: 0, bMax: 99999 },
    mul: { aMin: 0, aMax: 9999, bMin: 0, bMax: 999 },
    div: { aMin: 0, aMax: 9999, bMin: 1, bMax: 99 }
  });

  const DEFAULT_PROBLEMS = Object.freeze({
    sub: Object.freeze({ op: 'sub', a: 1000, b: 237 }),
    add: Object.freeze({ op: 'add', a: 468, b: 759 }),
    mul: Object.freeze({ op: 'mul', a: 234, b: 56 }),
    div: Object.freeze({ op: 'div', a: 745, b: 3 })
  });

  const PRESETS = Object.freeze([
    Object.freeze({ op: 'sub', a: 1000, b: 237 }),
    Object.freeze({ op: 'sub', a: 502, b: 168 }),
    Object.freeze({ op: 'add', a: 468, b: 759 }),
    Object.freeze({ op: 'mul', a: 234, b: 56 }),
    Object.freeze({ op: 'div', a: 745, b: 3 }),
    Object.freeze({ op: 'div', a: 612, b: 3 })
  ]);

  function toDigits(n) {
    return String(Math.abs(Math.trunc(n))).split('').map(Number);
  }

  function padLeftDigits(digits, width) {
    const out = new Array(width).fill(null);
    const start = width - digits.length;
    for (let i = 0; i < digits.length; i++) {
      if (start + i >= 0) out[start + i] = digits[i];
    }
    return out;
  }

  function validateProblem(op, rawA, rawB) {
    if (!OPS.includes(op)) return { ok: false, errorCode: 'errInvalidOp' };
    const aNum = Number(String(rawA).trim());
    const bNum = Number(String(rawB).trim());
    if (!Number.isFinite(aNum) || !Number.isFinite(bNum) || !Number.isInteger(aNum) || !Number.isInteger(bNum)) {
      return { ok: false, errorCode: 'errInvalidNumber' };
    }
    const lim = LIMITS[op];
    if (op === 'div' && bNum === 0) return { ok: false, errorCode: 'errDivZero' };
    if (aNum < lim.aMin || aNum > lim.aMax || bNum < lim.bMin || bNum > lim.bMax) {
      return { ok: false, errorCode: 'errOutOfRange' };
    }
    if (op === 'sub' && aNum < bNum) return { ok: false, errorCode: 'errSubNegative' };
    return { ok: true, op, a: aNum, b: bNum };
  }

  function parseHashProblem(hashStr) {
    if (!hashStr || typeof hashStr !== 'string') return null;
    const raw = hashStr.startsWith('#') ? hashStr.slice(1) : hashStr;
    if (!raw || raw.length > 200) return null;
    const params = new URLSearchParams(raw);
    const opRaw = (params.get('op') || '').toLowerCase();
    const opMap = { add: 'add', '+': 'add', sub: 'sub', '-': 'sub', mul: 'mul', '*': 'mul', x: 'mul', div: 'div', '/': 'div' };
    const op = opMap[opRaw];
    const blocks = params.get('blocks') === '1';
    if (!op) return blocks ? { onlyBlocks: true } : null;
    const aStr = params.get('a');
    const bStr = params.get('b');
    if (aStr === null || bStr === null) return null;
    if (!/^\d{1,5}$/.test(aStr.trim()) || !/^\d{1,5}$/.test(bStr.trim())) return null;
    const checked = validateProblem(op, aStr, bStr);
    if (!checked.ok) return null;
    return { op: checked.op, a: checked.a, b: checked.b, blocks };
  }

  function formatHashProblem(problem, showBlocks) {
    const p = validateProblem(problem.op, problem.a, problem.b);
    if (!p.ok) return '';
    return '#op=' + p.op + '&a=' + p.a + '&b=' + p.b + (showBlocks ? '&blocks=1' : '');
  }

  function randInt(rng, min, max) {
    return min + Math.floor(rng() * (max - min + 1));
  }

  function generateProblem(op, rng = Math.random) {
    if (op === 'sub') {
      const style = rng();
      if (style < 0.42) {
        // Classic across-zeros borrowing like 1000 - 237 or 3004 - 1678
        const base = rng() < 0.55 ? 1000 : randInt(rng, 2, 5) * 1000;
        const b = randInt(rng, Math.floor(base * 0.12), base - 109);
        if (b % 10 === 0) return { op, a: base, b: b + randInt(rng, 1, 9) };
        return { op, a: base, b };
      }
      if (style < 0.72) {
        // Middle zero like 502 - 168
        const a = randInt(rng, 2, 9) * 100 + randInt(rng, 0, 5);
        const b = randInt(rng, 108, a - 25);
        return { op, a, b };
      }
      const a = randInt(rng, 320, 999);
      const b = randInt(rng, 128, a - 31);
      return { op, a, b };
    }
    if (op === 'add') {
      // Favor carrying across at least two columns
      const mode = rng();
      if (mode < 0.65) {
        const a = randInt(rng, 248, 989);
        const b = randInt(rng, 156, 987);
        return { op, a, b };
      }
      const a = randInt(rng, 1345, 4988);
      const b = randInt(rng, 687, 3899);
      return { op, a, b };
    }
    if (op === 'mul') {
      const twoDigit = rng() < 0.72;
      if (twoDigit) {
        const a = randInt(rng, 123, 498);
        const b = randInt(rng, 14, 79);
        return { op, a, b };
      }
      const a = randInt(rng, 132, 876);
      const b = randInt(rng, 3, 9);
      return { op, a, b };
    }
    // div
    const twoDigitDiv = rng() < 0.25;
    if (twoDigitDiv) {
      const b = randInt(rng, 11, 24);
      const q = randInt(rng, 12, 42);
      const r = rng() < 0.5 ? 0 : randInt(rng, 1, b - 1);
      return { op, a: b * q + r, b };
    }
    const b = randInt(rng, 3, 9);
    const a = randInt(rng, 142, 985);
    return { op, a, b };
  }

  function solveAddition(a, b) {
    const result = a + b;
    const rawA = toDigits(a);
    const rawB = toDigits(b);
    const rawR = toDigits(result);
    const cols = Math.max(rawA.length, rawB.length, rawR.length);
    const aDigits = padLeftDigits(rawA, cols);
    const bDigits = padLeftDigits(rawB, cols);
    const resultDigits = padLeftDigits(rawR, cols);
    const carries = new Array(cols).fill(0); // carry displayed ABOVE column c
    let carry = 0;
    for (let c = cols - 1; c >= 0; c--) {
      const sum = (aDigits[c] || 0) + (bDigits[c] || 0) + carry;
      carry = Math.floor(sum / 10);
      if (carry > 0 && c > 0) carries[c - 1] = carry;
    }
    return { op: 'add', a, b, result, cols, aDigits, bDigits, carries, resultDigits };
  }

  function solveSubtraction(a, b) {
    const result = a - b;
    const rawA = toDigits(a);
    const rawB = toDigits(b);
    const rawR = toDigits(result);
    const cols = Math.max(rawA.length, rawB.length, rawR.length);
    const aDigits = padLeftDigits(rawA, cols);
    const bDigits = padLeftDigits(rawB, cols);
    const resultDigits = padLeftDigits(rawR, cols);

    // Compute canonical borrowing states right-to-left (mirrors pencil work in workbook)
    const work = aDigits.map(d => (d === null ? 0 : d));
    const lent = new Array(cols).fill(false);
    const borrowed = new Array(cols).fill(false);
    const expectedTop = aDigits.slice();
    const borrowActions = []; // ordered steps from right-to-left

    for (let c = cols - 1; c >= 0; c--) {
      const top = work[c];
      const bot = bDigits[c] || 0;
      if (top < bot) {
        let donor = c - 1;
        while (donor >= 0 && work[donor] === 0) donor--;
        if (donor >= 0) {
          work[donor] -= 1;
          lent[donor] = true;
          borrowActions.push({ kind: 'lend', col: donor, from: aDigits[donor], to: work[donor] });
          for (let mid = donor + 1; mid < c; mid++) {
            work[mid] = 9;
            borrowed[mid] = true;
            lent[mid] = true;
            borrowActions.push({ kind: 'pass', col: mid, from: aDigits[mid], to: 9 });
          }
          work[c] += 10;
          borrowed[c] = true;
          borrowActions.push({ kind: 'receive', col: c, from: aDigits[c], to: work[c] });
        }
      }
      expectedTop[c] = work[c];
    }

    const leftmostNonZero = aDigits.findIndex(d => d !== null && d > 0);
    return {
      op: 'sub',
      a,
      b,
      result,
      cols,
      aDigits,
      bDigits,
      resultDigits,
      expectedTop,
      lent,
      borrowed,
      leftmostNonZero: leftmostNonZero === -1 ? cols - 1 : leftmostNonZero,
      borrowActions
    };
  }

  // Returns the ordered workbook scratch states for a minuend digit when tapped.
  // Each state is { mode: 'plain'|'lent'|'pass'|'borrow', value: number|null, prev: number|null }
  function getSubScratchCycle(digit, col, cols, leftmostNonZero) {
    const isRightmost = col === cols - 1;
    const isLeftmost = col <= leftmostNonZero;
    if (isRightmost) {
      // Ones place can only borrow (+10), never lend to the right.
      return [
        { mode: 'plain', value: null, prev: null },
        { mode: 'borrow', value: digit + 10, prev: null }
      ];
    }
    if (isLeftmost) {
      // Leading non-zero column can only lend (-1) in non-negative subtraction.
      return [
        { mode: 'plain', value: null, prev: null },
        { mode: 'lent', value: Math.max(0, digit - 1), prev: null }
      ];
    }
    if (digit === 0) {
      // Classic 1000 - 237 chain: 0 -> 10 (borrowed) -> 10 slashed to 9 (passed right) -> plain.
      return [
        { mode: 'plain', value: null, prev: null },
        { mode: 'borrow', value: 10, prev: null },
        { mode: 'pass', value: 9, prev: 10 }
      ];
    }
    // Middle non-zero column: e.g. 3 in 532-178 -> 2 (lent) -> 2 slashed to 12 (also borrowed) -> 13 (borrowed only) -> plain.
    return [
      { mode: 'plain', value: null, prev: null },
      { mode: 'lent', value: digit - 1, prev: null },
      { mode: 'pass', value: digit + 9, prev: digit - 1 },
      { mode: 'borrow', value: digit + 10, prev: null }
    ];
  }

  function solveMultiplication(a, b) {
    const result = a * b;
    const rawA = toDigits(a);
    const rawB = toDigits(b);
    const rawR = toDigits(result);
    const bRev = rawB.slice().reverse();

    const rawLayers = bRev.map((factorDigit, shift) => {
      const value = a * factorDigit;
      const carries = {};
      let carry = 0;
      const aRev = rawA.slice().reverse();
      for (let i = 0; i < aRev.length; i++) {
        const prod = aRev[i] * factorDigit + carry;
        carry = Math.floor(prod / 10);
        if (carry > 0) carries[i + 1] = carry;
      }
      return {
        shift,
        factorDigit,
        placeValue: factorDigit * Math.pow(10, shift),
        value,
        rawDigits: toDigits(value),
        carriesByPlace: carries // keyed by place (1 = tens, 2 = hundreds...)
      };
    });

    const maxLayerSpan = Math.max(
      ...rawLayers.map(l => l.rawDigits.length + l.shift),
      rawA.length,
      rawB.length,
      rawR.length
    );
    const cols = maxLayerSpan;
    const aDigits = padLeftDigits(rawA, cols);
    const bDigits = padLeftDigits(rawB, cols);
    const resultDigits = padLeftDigits(rawR, cols);

    const layers = rawLayers.map((l, idx) => {
      const digits = new Array(cols).fill(null);
      const endCol = cols - 1 - l.shift;
      for (let i = 0; i < l.rawDigits.length; i++) {
        const c = endCol - (l.rawDigits.length - 1 - i);
        if (c >= 0) digits[c] = l.rawDigits[i];
      }
      // carries mapped to column indices on the shared grid
      const carries = new Array(cols).fill(0);
      for (const [placeStr, val] of Object.entries(l.carriesByPlace)) {
        const col = cols - 1 - Number(placeStr);
        if (col >= 0 && col < cols) carries[col] = val;
      }
      return {
        index: idx,
        shift: l.shift,
        factorDigit: l.factorDigit,
        factorCol: cols - 1 - l.shift,
        placeValue: l.placeValue,
        value: l.value,
        digits,
        carries,
        endCol
      };
    });

    const sumCarries = new Array(cols).fill(0);
    if (layers.length > 1) {
      let cAcc = 0;
      for (let c = cols - 1; c >= 0; c--) {
        let s = cAcc;
        for (const l of layers) {
          if (l.digits[c] !== null) s += l.digits[c];
        }
        cAcc = Math.floor(s / 10);
        if (cAcc > 0 && c > 0) sumCarries[c - 1] = cAcc;
      }
    }

    return {
      op: 'mul',
      a,
      b,
      result,
      cols,
      aDigits,
      bDigits,
      layers,
      hasMultipleLayers: layers.length > 1,
      sumCarries,
      resultDigits
    };
  }

  function solveLongDivision(dividend, divisor) {
    const dDigits = toDigits(dividend);
    const cols = dDigits.length;
    const quotient = Math.floor(dividend / divisor);
    const remainder = dividend % divisor;
    const qDigits = new Array(cols).fill(null);

    const cycles = [];
    let partial = 0;
    let started = false;

    for (let i = 0; i < cols; i++) {
      partial = partial * 10 + dDigits[i];
      if (!started && partial < divisor && i < cols - 1) {
        continue;
      }
      started = true;
      const qDigit = Math.floor(partial / divisor);
      const product = qDigit * divisor;
      const diff = partial - product;
      qDigits[i] = qDigit;

      const partialDigits = padLeftDigits(toDigits(partial), i + 1);
      const productDigits = padLeftDigits(toDigits(product), i + 1);
      const diffDigits = padLeftDigits(toDigits(diff), i + 1);
      const bringDown = i < cols - 1 ? { col: i + 1, digit: dDigits[i + 1] } : null;

      cycles.push({
        index: cycles.length,
        endCol: i,
        partial,
        qDigit,
        product,
        diff,
        compareOk: diff < divisor,
        partialDigits: [...partialDigits, ...new Array(cols - i - 1).fill(null)],
        productDigits: [...productDigits, ...new Array(cols - i - 1).fill(null)],
        diffDigits: [...diffDigits, ...new Array(cols - i - 1).fill(null)],
        productStartCol: i - toDigits(product).length + 1,
        diffStartCol: i - toDigits(diff).length + 1,
        bringDown
      });
      partial = diff;
    }

    // Build sequential cell targets for the 5-step lamp: Q -> M -> S -> C -> B
    const steps = [];
    for (const cy of cycles) {
      steps.push({ kind: 'q', cycle: cy.index, col: cy.endCol, digit: cy.qDigit });
      const prodStr = toDigits(cy.product);
      for (let k = prodStr.length - 1; k >= 0; k--) {
        const col = cy.endCol - (prodStr.length - 1 - k);
        steps.push({ kind: 'm', cycle: cy.index, col, digit: prodStr[k] });
      }
      const diffStr = toDigits(cy.diff);
      for (let k = diffStr.length - 1; k >= 0; k--) {
        const col = cy.endCol - (diffStr.length - 1 - k);
        steps.push({ kind: 's', cycle: cy.index, col, digit: diffStr[k] });
      }
      steps.push({ kind: 'c', cycle: cy.index, col: cy.endCol, diff: cy.diff, divisor });
      if (cy.bringDown) {
        steps.push({ kind: 'b', cycle: cy.index, col: cy.bringDown.col, digit: cy.bringDown.digit });
      }
    }

    return {
      op: 'div',
      a: dividend,
      b: divisor,
      dividend,
      divisor,
      quotient,
      remainder,
      cols,
      dDigits,
      qDigits,
      cycles,
      steps
    };
  }

  function solve(problem) {
    const { op, a, b } = problem;
    if (op === 'add') return solveAddition(a, b);
    if (op === 'sub') return solveSubtraction(a, b);
    if (op === 'mul') return solveMultiplication(a, b);
    return solveLongDivision(a, b);
  }

  function splitBase10(n) {
    const val = Math.max(0, Math.trunc(n));
    return {
      total: val,
      thousands: Math.floor(val / 1000),
      hundreds: Math.floor((val % 1000) / 100),
      tens: Math.floor((val % 100) / 10),
      ones: val % 10
    };
  }

  function evaluateEntries(expectedMap, entries) {
    const exp = expectedMap || {};
    const ent = entries || {};
    const marks = {};
    let missing = 0;
    let wrong = 0;
    const expKeys = Object.keys(exp);
    for (const k of expKeys) {
      const val = ent[k];
      if (val === undefined || val === '') {
        missing++;
      } else if (val === exp[k]) {
        marks[k] = 'correct';
      } else {
        marks[k] = 'wrong';
        wrong++;
      }
    }
    for (const [k, val] of Object.entries(ent)) {
      if (val !== undefined && val !== '' && !Object.hasOwn(exp, k)) {
        marks[k] = 'wrong';
        wrong++;
      }
    }
    return {
      marks,
      missing,
      wrong,
      allCorrect: expKeys.length > 0 && missing === 0 && wrong === 0
    };
  }

  function getOperatorSymbol(op) {
    if (op === 'add') return '+';
    if (op === 'sub') return '−';
    if (op === 'mul') return '×';
    return '÷';
  }

  return {
    OPS,
    PLACE_KEYS,
    LIMITS,
    DEFAULT_PROBLEMS,
    PRESETS,
    toDigits,
    padLeftDigits,
    validateProblem,
    parseHashProblem,
    formatHashProblem,
    generateProblem,
    solveAddition,
    solveSubtraction,
    getSubScratchCycle,
    solveMultiplication,
    solveLongDivision,
    solve,
    splitBase10,
    evaluateEntries,
    getOperatorSymbol
  };
});

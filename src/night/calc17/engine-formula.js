import { decimal } from './engine-numbers.js';

// One bounded grammar and the same operator tree for the app and spreadsheet.
// No JavaScript, cell addresses, property lookups or functions in user input.
const token = /\s*(\d+(?:[.,]\d+)?|[.,]\d+|[A-Za-z][A-Za-z0-9]*|[()+*/^−-])/y;
const variable = /^(?:[ABPSKXY]|f(?:0[1-9]|[1-5]\d|6[0-3]))$/;
const binding = { '+': 10, '-': 10, '*': 20, '/': 20, '^': 40 };

function parse(input) {
  if (typeof input !== 'string' || !input.trim()) throw new Error('Укажите выражение формулы.');
  if (input.length > 1024) throw new Error('Слишком длинная формула.');
  const tokens = [];
  const source = input.trim();
  token.lastIndex = 0;
  while (token.lastIndex < source.length) {
    const part = token.exec(source);
    if (!part || tokens.length >= 256) throw new Error('Недопустимый символ или слишком сложная формула.');
    tokens.push(part[1].replace(',', '.').replace('−', '-'));
  }
  let i = 0;
  function expression(min, depth) {
    if (depth > 32) throw new Error('Слишком глубокая вложенность формулы.');
    const t = tokens[i++];
    let node;
    if (t === '(') {
      node = expression(0, depth + 1);
      if (tokens[i++] !== ')') throw new Error('Проверьте скобки формулы.');
    } else if (t === '-' || t === '+') {
      node = { op: t, right: expression(30, depth + 1) };
    } else if (variable.test(t)) node = { key: t };
    else if (/^[.\d]/.test(t)) node = { literal: t };
    else throw new Error('Неизвестный параметр или неполная формула: ' + (t ?? 'нет значения') + '.');
    while (Object.hasOwn(binding, tokens[i]) && binding[tokens[i]] >= min) {
      const op = tokens[i++];
      node = { op, left: node, right: expression(binding[op] + (op === '^' ? 0 : 1), depth + 1) };
    }
    return node;
  }
  const result = expression(0, 0);
  if (i !== tokens.length) throw new Error('Лишнее значение или неверный оператор в формуле.');
  return result;
}

function visit(node, lookup, excel) {
  if (node.literal !== undefined) {
    const n = decimal(node.literal);
    return excel ? node.literal : n;
  }
  if (node.key) return lookup(node.key);
  const a = node.left ? visit(node.left, lookup, excel) : null;
  const b = visit(node.right, lookup, excel);
  if (excel) return '(' + (a ?? '') + node.op + b + ')';
  switch (node.op) {
    case '+': return a ? a.add(b) : b;
    case '-': return a ? a.sub(b) : b.neg();
    case '*': return a.mul(b);
    case '/': return a.div(b);
    case '^': return a.pow(b);
    default: throw new Error('Неизвестное действие.');
  }
}

export function evaluateFormula(expression, values) {
  return visit(parse(expression), key => {
    const value = Object.hasOwn(values, key) ? values[key] : null;
    if (value == null && key.startsWith('f')) {
      throw new Error('Цикл или ссылка на отсутствующий/последующий фактор ' + key + '.');
    }
    return decimal(value, key);
  }, false);
}

export function formulaToExcel(expression, refs = {}) {
  return visit(parse(expression), key => {
    const ref = Object.hasOwn(refs, key) ? refs[key] : null;
    if (Number.isFinite(ref)) return '(' + String(ref) + ')';
    if (typeof ref !== 'string' ||
        !/^(?:(?:'(?:[^'\[\]\r\n]|'')+'|[\p{L}_][\p{L}\d_]*)!)?\$?[A-Z]{1,3}\$?[1-9]\d{0,6}$/u.test(ref)) {
      throw new Error('Нет допустимой ссылки Excel для ' + key + '.');
    }
    return ref;
  }, true);
}

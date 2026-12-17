// Decimals, common price bases, manual weights and ownership fractions must all
// round the same way at half a rouble. No epsilon and no inter-step rounding.
// Fractions are deliberately internal: callers receive serialisable numbers.
const abs = n => n < 0n ? -n : n;
const limit = 1n << 16384n;

function gcd(a, b) {
  while (b) [a, b] = [b, a % b];
  return a || 1n;
}

export function decimal(value, name = 'значение') {
  if (value instanceof Fraction) return value;
  let digits = value;
  if (typeof value === 'string') {
    digits = value.trim().replace(/^−/, '-');
    if (!digits || digits.length > 64 ||
        !/^[+-]?(?:(?:\d+|\d{1,3}(?:[ \u00a0\u202f]\d{3})+)(?:[.,]\d+)?|[.,]\d+)$/.test(digits)) {
      throw new Error('Укажите число: ' + name + '.');
    }
    digits = digits.replace(/\s/g, '').replace(',', '.');
  } else if (!Number.isFinite(value)) throw new Error('Укажите число: ' + name + '.');
  const [mantissa, exponent = '0'] = String(digits).split('e');
  const power = Number(exponent) - (mantissa.split('.')[1]?.length || 0);
  const n = BigInt(mantissa.replace('.', ''));
  return power >= 0 ? new Fraction(n * 10n ** BigInt(power)) : new Fraction(n, 10n ** BigInt(-power));
}

export function positive(value, name) {
  const x = decimal(value, name);
  if (x.n <= 0n) throw new Error(name + ': требуется положительное число.');
  return x;
}

class Fraction {
  constructor(n, d = 1n) {
    if (d === 0n) throw new Error('Деление на ноль недопустимо.');
    if (d < 0n) { n = -n; d = -d; }
    // Keep adversarial exponents/nested formulae from exhausting the UI.
    if (abs(n) > limit || d > limit) throw new Error('Слишком сложное число. Проверьте формулу.');
    const g = gcd(abs(n), d);
    this.n = n / g;
    this.d = d / g;
  }
  add(other) { return new Fraction(this.n * other.d + other.n * this.d, this.d * other.d); }
  sub(other) { return new Fraction(this.n * other.d - other.n * this.d, this.d * other.d); }
  mul(other) { return new Fraction(this.n * other.n, this.d * other.d); }
  div(other) { return new Fraction(this.n * other.d, this.d * other.n); }
  neg() { return new Fraction(-this.n, this.d); }
  pow(other) {
    if (!this.n && other.n <= 0n) throw new Error('Ноль в неположительной степени недопустим.');
    if (abs(other.n) > 1024n * other.d) throw new Error('Показатель степени вне допустимого диапазона.');
    if (other.d === 1n) {
      const exp = abs(other.n);
      if (exp * BigInt(Math.max(abs(this.n).toString(2).length, this.d.toString(2).length)) > 16384n) {
        throw new Error('Слишком сложная степень. Проверьте формулу.');
      }
      const n = this.n ** exp, d = this.d ** exp;
      return other.n < 0n ? new Fraction(d, n) : new Fraction(n, d);
    }
    const result = Math.pow(this.number(), other.number());
    if (!Number.isFinite(result) || (!result && this.n)) throw new Error('Недопустимая степень.');
    // Fractional exponents are the sole non-rational operation; retain every
    // significant digit returned by Math.pow rather than rounding percentages.
    return decimal(result);
  }
  number() {
    let value = Number(this.n) / Number(this.d);
    if (abs(this.n) > 9007199254740991n || this.d > 9007199254740991n) {
      const a = abs(this.n).toString(), b = this.d.toString();
      const p = a.length - b.length;
      const significant = abs(this.n) * 10n ** BigInt(Math.max(0, 20 - p)) /
        (this.d * 10n ** BigInt(Math.max(0, p - 20)));
      value = Number(String(significant) + 'e' + (p - 20)) * (this.n < 0n ? -1 : 1);
    }
    if (!Number.isFinite(value) || (!value && this.n)) throw new Error('Число за пределами точности.');
    return value;
  }
  round(unit = 1) {
    const d = this.d * BigInt(unit);
    const twice = 2n * (this.n % d);
    const value = Number(this.n / d + (twice >= d ? 1n : twice < -d ? -1n : 0n)) * unit;
    if (!Number.isSafeInteger(value)) throw new Error('Сумма слишком велика для точного округления.');
    return value;
  }
}

export const ZERO = decimal(0);
export const ONE = decimal(1);
export const HUNDRED = decimal(100);

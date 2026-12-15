import { parseOffer } from '../src/night/import-listing.js';
import { score, textFixtures } from './next-c-fixtures.mjs';

const evaluate = () => textFixtures.map(({ text }) => parseOffer(text, { now: '2026-12-15T12:00:00Z' }));
for (let i = 0; i < 10; i++) evaluate();
const timings = [];
for (let i = 0; i < 100; i++) {
  const start = performance.now();
  evaluate();
  timings.push(performance.now() - start);
}
timings.sort((a, b) => a - b);
console.log(JSON.stringify({ node: process.version, fixtures: textFixtures.map(f => f.id),
  msPerBatch: { n: timings.length, p50: (timings[49] + timings[50]) / 2, p95: timings[94] },
  ...score(textFixtures, evaluate()) }, null, 2));

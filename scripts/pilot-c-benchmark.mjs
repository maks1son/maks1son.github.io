import { parseOffer } from '../src/night/import-listing.js';
import { scoreSamples, textFixtures } from './pilot-c-corpus.mjs';

const evaluate = () => textFixtures.map(({ text }) => parseOffer(text, { now: '2026-12-15T12:00:00Z' }).fields);
for (let i = 0; i < 10; i++) evaluate();
const timings = [];
for (let i = 0; i < 100; i++) {
  const start = performance.now();
  evaluate();
  timings.push(performance.now() - start);
}
timings.sort((a, b) => a - b);
const data = { node: process.version, fixtures: textFixtures.map(f => f.id),
  msPerBatch: { n: timings.length, median: (timings[49] + timings[50]) / 2, p95: timings[94] },
  ...scoreSamples(textFixtures, evaluate()) };
console.log(JSON.stringify(data, null, 2));

// Reproduce both frozen synthetic comparisons without changing the scorer.
// node scripts/stability-c-compare.mjs BASE_GIT FINAL_GIT CORPORA OUT
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

assert.equal(process.argv.length, 6, 'BASE_GIT FINAL_GIT CORPORA OUT');
const [base, final, inputs, out] = process.argv.slice(2).map(value => resolve(value));
const script = name => fileURLToPath(new URL(name + '.mjs', import.meta.url));
const sha256 = async path => createHash('sha256').update(await readFile(path)).digest('hex');
const scorer = script('next-f-holdout');
const run = (entry, ...args) => execFileSync(process.execPath, [entry, ...args], { stdio: 'inherit' });
const git = (root, ...args) => execFileSync('git', ['-C', root, ...args], { encoding: 'utf8' }).trim();
const pinned = {
  prior: '5d597bcf2239a6593940ae4d7ee1f213f468a122bd8c0f810c37343cb7827959',
  independent: '22413a9ed603c7f30e9d585f8e33db38c4692ad5eb886fb9fe49ef7f68076086'
};
assert.equal(git(base, 'rev-parse', 'HEAD'), '206458307d58239df72694aa58be134d647b21dd', 'Unexpected baseline SHA');
assert.notEqual(git(final, 'rev-parse', 'HEAD'), git(base, 'rev-parse', 'HEAD'), 'Both checkouts are the baseline');
for (const root of [base, final])
  assert.equal(git(root, 'status', '--porcelain', '--untracked-files=no'), '', 'Expected a clean checkout: ' + root);
assert.equal(await sha256(scorer), '6945175c431a10ea1b117afe5b6466b5a2c988ea6237f0836feb6cadbc5b967b',
  'The frozen evaluation script must be unchanged (use LF line endings)');
for (const [name, expected] of Object.entries(pinned))
  assert.equal(await sha256(join(inputs, name, 'corpus-files.sha256')), expected, 'Changed input manifest: ' + name);
await mkdir(out, { recursive: true });
const comparisons = [];
for (const name of Object.keys(pinned)) {
  const corpus = join(inputs, name);
  const before = join(out, name + '-before');
  const after = join(out, name + '-after');
  const comparison = join(out, name + '-compare.json');
  console.log('Corpus:', name);
  run(scorer, base, corpus, before);
  run(scorer, final, corpus, after);
  run(script('next-f-compare-holdout'), before, after, comparison);
  comparisons.push(comparison);
}
const table = execFileSync(process.execPath, [script('stability-c-metrics'), ...comparisons], { encoding: 'utf8' });
await writeFile(join(out, 'fields.md'), table, 'utf8');
console.log('Open repeat, not a new blind sample:', join(out, 'fields.md'));

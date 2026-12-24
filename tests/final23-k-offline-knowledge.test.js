import test from 'node:test';
import assert from 'node:assert/strict';
import { explainLibraryLoadError } from '../src/night/calc17/library-load-error.js';
test('cold knowledge module transport failure has an actionable local message; original reason survives', () => {
  for (const cause of [
    new TypeError('Failed to fetch dynamically imported module: http://127.0.0.1:46223/assets/example.js'),
    new TypeError('error loading dynamically imported module: http://127.0.0.1:46223/assets/example.js'),
    new TypeError('Importing a module script failed.'),
    new Error('Unable to preload CSS for /assets/example.css'),
  ]) {
    const error=explainLibraryLoadError(cause);
    assert.equal(error.cause,cause);
    assert.match(error.message,/откройте базу знаний ещё раз/);
    assert.doesNotMatch(error.message,/127\.0\.0\.1|\/assets\//);
  }
});
test('a bug during module initialization remains an actual bug; retry advice is not substituted', () => {
  for(const reason of [new TypeError('Cannot read properties of undefined'),new SyntaxError('Unexpected token'),new Error('Хранилище недоступно')]){
    assert.equal(explainLibraryLoadError(reason),reason);
  }
});

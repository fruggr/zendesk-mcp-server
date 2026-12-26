import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { expect, it } from 'vitest';
// @ts-expect-error - plain JS script, no type declarations
import { logicalChunkName, packageBreakdown } from '../../scripts/bundle-size.mjs';

// The unit test feeds hand-written markers. Rolldown's own changed once, and the
// size report then lost every package without failing anything.
it.each([
  ['index', ['src', 'zod']],
  ['http', ['src', 'oidc-provider']],
  ['article-sections', ['parse5', 'unified']],
])('names the packages of the built %s chunk', (chunk, expected) => {
  const dist = resolve('dist');
  const file = readdirSync(dist).find(
    (name) => name.endsWith('.js') && logicalChunkName(name) === chunk,
  );
  const source = readFileSync(join(dist, file ?? `${chunk}.js`), 'utf8');

  const names = packageBreakdown(source).map(({ name }: { name: string }) => name);

  expect(names).toEqual(expect.arrayContaining(expected));
});

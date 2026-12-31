import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
// @ts-expect-error 型のない小さなツール
import { LIST, uiChars } from '../tools/font.mjs';

it('画面に出る字が、切り出した書体にすべて入っている（足りなければ npm run font）', () => {
  const have = new Set(readFileSync(LIST, 'utf8'));
  expect([...(uiChars() as string)].filter((c) => !have.has(c)).join('')).toBe('');
});

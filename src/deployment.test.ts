import { explorerBasePath } from './deployment';

test.each([
  [undefined, '/'],
  ['', '/'],
  ['/', '/'],
  ['/explorer/', '/explorer'],
  ['https://example.test/chain/explorer/', '/chain/explorer'],
])('resolves router base for %s', (url, expected) => {
  expect(explorerBasePath(url)).toBe(expected);
});

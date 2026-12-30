import {
  boundedSource,
  carriesFrom,
  crumbLabel,
  locationFrom,
  readFrom,
  safeFrom,
  withFrom,
} from './fromNav';

test('keeps only internal explorer paths as a return target', () => {
  expect(safeFrom('/')).toBe('/');
  expect(safeFrom('/validators')).toBe('/validators');
  expect(safeFrom('/search?q=42')).toBe('/search?q=42');
  expect(safeFrom('/height/12?from=%2F')).toBe('/height/12?from=%2F');
  expect(safeFrom('https://evil.example/')).toBeNull();
  expect(safeFrom('//evil.example')).toBeNull();
  expect(safeFrom('/\\evil')).toBeNull();
  expect(safeFrom('/not-a-route')).toBeNull();
});

test('attaches from to detail destinations and leaves list links unchanged', () => {
  expect(carriesFrom('/height/9')).toBe(true);
  expect(carriesFrom('/transaction/abc?tab=transfers')).toBe(true);
  expect(carriesFrom('/validators')).toBe(true);
  expect(carriesFrom('/search?q=1')).toBe(false);
  expect(withFrom('/height/9', '/')).toBe('/height/9?from=%2F');
  expect(withFrom('/transaction/abc?tab=transfers', '/search?q=abc')).toBe(
    '/transaction/abc?tab=transfers&from=%2Fsearch%3Fq%3Dabc',
  );
  expect(withFrom('/statistics', '/')).toBe('/statistics');
});

test('labels the originating screen and reads from the query', () => {
  expect(crumbLabel('/')).toBe('Blocks');
  expect(crumbLabel('/validators')).toBe('Validators');
  expect(crumbLabel('/search?q=wallet')).toBe('Search results');
  expect(crumbLabel('/height/373097')).toBe('Height #373097');
  expect(crumbLabel('/block/hash/abc')).toBe('Block');
  expect(crumbLabel('/transaction/sig')).toBe('Transaction');
  expect(crumbLabel('/address/1111abc')).toBe('Address');
  expect(readFrom('?from=%2Fvalidators')).toBe('/validators');
  expect(locationFrom('/search', '?q=42')).toBe('/search?q=42');
});

test('strips nested from values when the return path grows too long', () => {
  const nested = `/block/hash/${'a'.repeat(64)}?from=${encodeURIComponent(`/height/1?from=${'/x'.repeat(400)}`)}`;
  expect(nested.length).toBeGreaterThan(700);
  expect(boundedSource(nested)).not.toContain('from=%2Fx');
});

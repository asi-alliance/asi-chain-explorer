const MAX_FROM_LENGTH = 5000;
const BOUND_FROM_LENGTH = 700;

const SAFE_PATH =
  /^\/(?:$|(?:height|block|transaction|address)\/|(?:transactions|validators|validator-history|search|statistics|pending|blocks)(?:\/|$))/;

const FROM_DESTINATION =
  /^\/(?:height|block|transaction|address)(?:\/|$)|^\/(?:validators|validator-history)$/;

export function pathOf(value: string): string {
  return value.split('?')[0];
}

function stripNestedReturn(parent: string): string {
  const parentQuery = parent.indexOf('?');
  const root = parentQuery < 0 ? parent : parent.slice(0, parentQuery);
  const nested = new URLSearchParams(parentQuery < 0 ? '' : parent.slice(parentQuery + 1));
  nested.delete('from');
  nested.delete('home');
  return nested.size ? `${root}?${nested}` : root;
}

export function boundedSource(value: string): string {
  if (value.length < BOUND_FROM_LENGTH) return value;
  const queryIndex = value.indexOf('?');
  if (queryIndex < 0) return value;

  const path = value.slice(0, queryIndex);
  const params = new URLSearchParams(value.slice(queryIndex + 1));
  for (const key of ['from', 'home']) {
    const parent = params.get(key);
    if (parent) params.set(key, stripNestedReturn(parent));
  }

  const next = params.toString();
  return next ? `${path}?${next}` : path;
}

export function locationFrom(pathname: string, search = ''): string {
  const query = !search ? '' : search.startsWith('?') ? search : `?${search}`;
  return boundedSource(`${pathname || '/'}${query}`);
}

export function safeFrom(value: string | null | undefined): string | null {
  if (typeof value !== 'string' || value.length === 0 || value.length >= MAX_FROM_LENGTH) {
    return null;
  }
  if (
    !value.startsWith('/') ||
    value.startsWith('//') ||
    value.includes('\\') ||
    value.includes('://')
  ) {
    return null;
  }
  const path = pathOf(value);
  if (path !== '/' && !SAFE_PATH.test(path)) return null;
  return value;
}

export function carriesFrom(path: string): boolean {
  return FROM_DESTINATION.test(pathOf(path));
}

export function withFrom(path: string, from: string | null | undefined, force = false): string {
  if (!path || (!force && !carriesFrom(path))) return path;
  const source = safeFrom(from);
  if (!source) return path;

  const queryIndex = path.indexOf('?');
  const pathname = queryIndex < 0 ? path : path.slice(0, queryIndex);
  const params = new URLSearchParams(queryIndex < 0 ? '' : path.slice(queryIndex + 1));
  params.set('from', boundedSource(source));
  return `${pathname}?${params.toString()}`;
}

export function readFrom(search: string): string | null {
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return safeFrom(params.get('from'));
}

export function crumbTarget(from: string | null, fallback = '/'): string {
  return from ?? fallback;
}

export function crumbLabel(from: string): string {
  const path = pathOf(from);
  if (path === '/' || path === '/blocks') return 'Blocks';
  if (path.startsWith('/height/')) {
    const height = decodeURIComponent(path.slice('/height/'.length));
    return height ? `Height #${height}` : 'Blocks';
  }
  if (path.startsWith('/block/')) return 'Block';
  if (path.startsWith('/transaction/')) return 'Transaction';
  if (path === '/transactions') return 'Transactions';
  if (path === '/validators' || path.startsWith('/validators/')) return 'Validators';
  if (path === '/validator-history' || path.startsWith('/validator-history/'))
    return 'Validator history';
  if (path.startsWith('/address/')) return 'Address';
  if (path === '/search' || path.startsWith('/search/')) return 'Search results';
  if (path === '/statistics' || path.startsWith('/statistics/')) return 'Network status';
  if (path === '/pending' || path.startsWith('/pending/')) return 'Pending';
  return 'Blocks';
}

export function shortCrumb(value: string, head = 8, tail = 6): string {
  return value.length <= head + tail + 1 ? value : `${value.slice(0, head)}…${value.slice(-tail)}`;
}

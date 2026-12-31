/** Keep the standard explorer independent of the Protocol 7 preview. */
export function isCanary(): boolean {
  return process.env.REACT_APP_PROTOCOL_PROFILE === 'ca-canary';
}

/** Inclusion alone does not establish a successful Protocol 7 execution. */
export function deploymentStatus(errored?: boolean | null): string {
  if (errored) return 'Failed';
  return isCanary() ? 'Included' : 'Success';
}

/** CRA may supply a path or a full asset URL. Routes use only the path. */
export function explorerBasePath(publicUrl: string | undefined): string {
  const path = new URL(publicUrl || '/', 'https://example.invalid/').pathname;
  return path.replace(/\/+$/, '') || '/';
}

/**
 * Resolves root-relative public or bundled asset paths against Vite's configured
 * BASE_URL so assets load reliably both at "/" locally and at "/<repo>/" on GitHub Pages.
 */
export function resolveAssetUrl(assetPath: string, baseOverride?: string): string {
  if (/^(https?:|data:|blob:)/i.test(assetPath)) {
    return assetPath;
  }
  const metaEnv = (import.meta as ImportMeta & { env?: { BASE_URL?: string } }).env;
  const rawBase = (baseOverride ?? metaEnv?.BASE_URL ?? "/").trim();
  const base = !rawBase || rawBase === "/" ? "/" : `${rawBase.replace(/\/+$/, "")}/`;
  const normalized = assetPath.replace(/^\/+/, "");
  return `${base}${normalized}`;
}

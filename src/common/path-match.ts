export function pathToRegex(pattern: string): RegExp {
  const parts = pattern.split("*").map((s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  return new RegExp("^" + parts.join(".*") + "$");
}

export function matchPath(pattern: string, path: string): boolean {
  const pathOnly = path.split("?")[0];
  return pathToRegex(pattern).test(pathOnly);
}

export function normalizePathPattern(path: string): string {
  return path.split("?")[0];
}

export function pluralToKind(plural: string): string {
  if (plural === "drpolicies") return "DRPolicy";
  if (plural.endsWith("ies")) return plural.charAt(0).toUpperCase() + plural.slice(1, -3) + "y";
  if (plural.endsWith("ses")) return plural.charAt(0).toUpperCase() + plural.slice(1, -2);
  if (plural.endsWith("s")) return plural.charAt(0).toUpperCase() + plural.slice(1, -1);
  return plural.charAt(0).toUpperCase() + plural.slice(1);
}

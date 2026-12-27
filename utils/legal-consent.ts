export type LegalSummary = { kind: string; version: string; title: string };

export type ConsentItem = { kind: string; version: string };

export type ConsentMap = Record<string, string>;

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function normalizeString(value: string): string {
  return value.trim();
}

export function normalizeLegalList(input: unknown): LegalSummary[] {
  if (!Array.isArray(input)) {
    return [];
  }

  const seen = new Set<string>();
  const result: LegalSummary[] = [];

  for (const item of input) {
    if (!item || typeof item !== 'object' || Array.isArray(item)) {
      continue;
    }
    const record = item as Record<string, unknown>;
    const { kind, version, title } = record;
    if (!isNonEmptyString(kind) || !isNonEmptyString(version) || !isNonEmptyString(title)) {
      continue;
    }
    const normalizedKind = normalizeString(kind);
    const normalizedVersion = normalizeString(version);
    const normalizedTitle = normalizeString(title);
    if (seen.has(normalizedKind)) {
      continue;
    }
    seen.add(normalizedKind);
    result.push({
      kind: normalizedKind,
      version: normalizedVersion,
      title: normalizedTitle,
    });
  }

  return result;
}

export function parseConsentMap(raw: string | null | undefined): ConsentMap {
  if (typeof raw !== 'string' || raw.length === 0) {
    return {};
  }
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const result: ConsentMap = {};
    for (const [key, value] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof value === 'string') {
        result[key] = value;
      }
    }
    return result;
  } catch {
    return {};
  }
}

export function serializeConsentMap(map: ConsentMap): string {
  return JSON.stringify(map);
}

export function buildConsentItems(legal: readonly LegalSummary[]): ConsentItem[] {
  return legal.map((item) => ({ kind: item.kind, version: item.version }));
}

export function buildConsentMap(legal: readonly LegalSummary[]): ConsentMap {
  const map: ConsentMap = {};
  for (const item of legal) {
    map[item.kind] = item.version;
  }
  return map;
}

export function isConsentSatisfied(stored: ConsentMap, legal: readonly LegalSummary[]): boolean {
  if (legal.length === 0) {
    return true;
  }
  return legal.every((item) => stored[item.kind] === item.version);
}

export function formatTitles(legal: readonly LegalSummary[]): string {
  return legal.map((item) => `《${item.title}》`).join('、');
}

export function formatUpdateTitleList(legal: readonly LegalSummary[]): string {
  if (legal.length === 0) {
    return '';
  }
  const firstVersion = legal[0].version;
  const allSameVersion = legal.every((item) => item.version === firstVersion);
  if (allSameVersion) {
    return formatTitles(legal);
  }
  return legal.map((item) => `《${item.title}》（版本 ${item.version}）`).join('、');
}

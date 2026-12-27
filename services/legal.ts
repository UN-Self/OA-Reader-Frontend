import { authenticatedFetch, getApiBaseUrl } from '@/services/api';
import { getItem, setItem } from '@/storage/universal-storage';
import {
  buildConsentItems,
  buildConsentMap,
  normalizeLegalList,
  parseConsentMap,
  serializeConsentMap,
  type ConsentItem,
  type ConsentMap,
  type LegalSummary,
} from '@/utils/legal-consent';

export type { ConsentItem, ConsentMap, LegalSummary } from '@/utils/legal-consent';

export type LegalDocument = LegalSummary & { body_md: string };

const LEGAL_CONSENTS_STORAGE_KEY = 'legal_consents_v1';

export async function fetchLegalList(): Promise<LegalSummary[]> {
  const response = await fetch(`${getApiBaseUrl()}/legal`);
  if (!response.ok) {
    throw new Error(`legal list fetch failed with status ${response.status}`);
  }
  const data: unknown = await response.json();
  return normalizeLegalList(data);
}

export async function fetchLegalDocument(kind: string): Promise<LegalDocument> {
  const response = await fetch(`${getApiBaseUrl()}/legal/${encodeURIComponent(kind)}`);
  if (!response.ok) {
    throw new Error(`legal document fetch failed with status ${response.status}`);
  }
  const data: unknown = await response.json();
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    throw new Error('invalid legal document response');
  }
  const record = data as Record<string, unknown>;
  if (
    typeof record.kind !== 'string' ||
    typeof record.version !== 'string' ||
    typeof record.title !== 'string' ||
    typeof record.body_md !== 'string'
  ) {
    throw new Error('invalid legal document response');
  }
  return {
    kind: record.kind,
    version: record.version,
    title: record.title,
    body_md: record.body_md,
  };
}

export async function submitUserConsents(token: string, items: ConsentItem[]): Promise<void> {
  const response = await authenticatedFetch(`${getApiBaseUrl()}/user/consents`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ items }),
  });
  if (!response.ok) {
    throw new Error(`submit user consents failed with status ${response.status}`);
  }
}

export async function getStoredConsents(): Promise<ConsentMap> {
  const raw = await getItem(LEGAL_CONSENTS_STORAGE_KEY);
  return parseConsentMap(raw);
}

export async function saveStoredConsents(map: ConsentMap): Promise<void> {
  await setItem(LEGAL_CONSENTS_STORAGE_KEY, serializeConsentMap(map));
}

export async function reportConsents(
  token: string,
  knownLegal?: readonly LegalSummary[]
): Promise<LegalSummary[]> {
  let legal = normalizeLegalList(knownLegal);
  if (legal.length === 0) {
    const fetched = await fetchLegalList();
    legal = normalizeLegalList(fetched);
  }
  if (legal.length === 0) {
    throw new Error('暂无可上报的协议版本');
  }

  const items = buildConsentItems(legal);
  let lastError: unknown;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    try {
      await submitUserConsents(token, items);
      await saveStoredConsents(buildConsentMap(legal));
      return legal;
    } catch (error) {
      lastError = error;
    }
  }
  throw lastError instanceof Error ? lastError : new Error('submit user consents failed');
}

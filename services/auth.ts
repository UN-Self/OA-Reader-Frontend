// /api/auth/cas：ticket 换 JWT。只负责 HTTP 调用；token/profile 的存储与路由由调用方处理。
// ticket 不落任何存储，用完即丢。错误码解析与 /api/user/profile/sync 共用 services/cas.ts。

import { getApiBaseUrl } from '@/services/api';
import { CasError, parseCasErrorBody, type CasLoginResult } from '@/services/cas';
import type { UserProfile } from '@/types/profile';

export { CasError, type CasErrorCode } from '@/services/cas';
export type { CasLoginResult };

const CAS_AUTH_PATH = '/auth/cas';

type CasAuthResponse = {
  access_token?: unknown;
  user?: UserProfile;
};

/** 读 JSON，读不了（空体 / 非 JSON）返回 null，由调用方决定怎么处理。 */
async function readJsonOrNull(response: Response): Promise<unknown> {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

export async function exchangeCasTicket(ticket: string): Promise<CasLoginResult> {
  let response: Response;
  try {
    response = await fetch(`${getApiBaseUrl()}${CAS_AUTH_PATH}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ ticket }),
    });
  } catch (error) {
    // fetch 本身抛异常：网络不可达 / TLS 失败等
    const message = error instanceof Error ? error.message : 'Network request failed';
    throw new CasError('unknown', message, null);
  }

  if (!response.ok) {
    throw parseCasErrorBody(await readJsonOrNull(response), response.status, CAS_AUTH_PATH);
  }

  // 防御后端返回形状不对
  const data = (await readJsonOrNull(response)) as CasAuthResponse | null;
  if (typeof data?.access_token !== 'string' || data.access_token.length === 0) {
    throw new CasError('unknown', 'CAS auth response missing access_token', response.status);
  }

  return {
    access_token: data.access_token,
    user: data.user ?? {},
  };
}

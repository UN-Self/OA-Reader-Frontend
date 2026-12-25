// CAS 登录地址构造与回调识别。

import type { CasCallbackResult, CasService } from '@/types/cas';

export const CAS_BASE_URL = 'https://sso.stu.edu.cn';

/**
 * 后端错误体里的 code。/api/auth/cas 与 /api/user/profile/sync 是同一套约定。
 * 分支逻辑只依赖 code，不匹配文案（文案随时会变）。
 *
 * - ticket_invalid：票无效/过期/已用 → 重新取票一次
 * - service_mismatch：后端 CAMPUS_SERVICE_APP 与 WebView 传的 service 不一致 → 配置问题，不重试
 * - user_not_allowed：身份有效但本地不允许建号 → 不重试，否则无限循环
 * - invalid_request：缺 ticket / JSON 非法 → 开发期问题
 * - cas_unavailable：CAS 不可达 / 后端未配 CAMPUS_SERVICE_APP → 提示稍后重试
 * - unknown：错误体没有 code（非 JSON / 网关直接报错 / fetch 抛异常）
 */
export type CasErrorCode =
  | 'ticket_invalid'
  | 'service_mismatch'
  | 'user_not_allowed'
  | 'invalid_request'
  | 'cas_unavailable'
  | 'unknown';

const CAS_ERROR_CODES: ReadonlySet<string> = new Set<CasErrorCode>([
  'ticket_invalid',
  'service_mismatch',
  'user_not_allowed',
  'invalid_request',
  'cas_unavailable',
]);

/** /api/auth/cas 成功响应。结构与旧的 /api/auth/token 完全相同。 */
export type CasLoginResult = {
  access_token: string;
  user: { id?: string; username?: string; display_name?: string; roles?: string[] } & Record<string, unknown>;
};

export class CasError extends Error {
  readonly code: CasErrorCode;
  readonly status: number | null;

  constructor(code: CasErrorCode, message: string, status: number | null = null) {
    super(message);
    this.name = 'CasError';
    this.code = code;
    this.status = status;
  }
}

/**
 * 把后端错误响应解析成 CasError。
 * body 没有 code 时按状态码给保守值：401 当 ticket_invalid（调用方最多自动重试一次），其余 unknown。
 */
export function parseCasErrorBody(body: unknown, status: number, path: string): CasError {
  const code = (body as { code?: unknown } | null)?.code;
  const resolved: CasErrorCode =
    typeof code === 'string' && CAS_ERROR_CODES.has(code)
      ? (code as CasErrorCode)
      : status === 401 ? 'ticket_invalid' : 'unknown';
  const error = (body as { error?: unknown } | null)?.error;
  const message = typeof error === 'string' && error
    ? error
    : `${path} request failed with status ${status}`;
  return new CasError(resolved, message, status);
}

/**
 * 三个 service 的回调地址。必须与后端配置字节级一致，否则 serviceValidate 拒绝 ticket。
 * - app：换 JWT 用，对应后端 CAMPUS_SERVICE_APP。WebView 不真的加载它，拦到 ticket 就返回 false。
 *         生产用默认值；本地联调通过 EXPO_PUBLIC_CAS_SERVICE_APP 指向本地后端。
 * - portal：#4 画像。注意尾斜杠，与 CAS 实际 302 落点一致。
 * - edu：#4 课表。**必须 http**，https 签出的 ticket 后端消费会 500。
 */
const DEFAULT_CAS_SERVICE_APP = 'https://oa-reader-backend.unself.cn/api/auth/cas/app';

export const CAS_SERVICE_URLS = {
  app: process.env.EXPO_PUBLIC_CAS_SERVICE_APP || DEFAULT_CAS_SERVICE_APP,
  portal: 'https://my.stu.edu.cn/v3/',
  edu: 'http://jw.stu.edu.cn/',
} satisfies Record<CasService, string>;

const SERVICE_IDENTITIES: Record<CasService, string | null> = {
  app: serviceIdentity(CAS_SERVICE_URLS.app),
  portal: serviceIdentity(CAS_SERVICE_URLS.portal),
  edu: serviceIdentity(CAS_SERVICE_URLS.edu),
};

/** 协议 + 主机 + 端口 + 路径（不含查询串）。 */
function serviceIdentity(url: string): string | null {
  try {
    const parsed = new URL(url);
    return `${parsed.protocol}//${parsed.hostname}${parsed.port ? `:${parsed.port}` : ''}${parsed.pathname}`;
  } catch {
    return null;
  }
}

/** CAS 登录地址：/login?service=<url>，silent 时追加 gateway=true（TGC 活着则免密带 ticket 回来）。 */
export function buildCasLoginUrl(service: CasService, silent = false) {
  const query = new URLSearchParams({ service: CAS_SERVICE_URLS[service] });
  if (silent) {
    query.set('gateway', 'true');
  }
  return `${CAS_BASE_URL}/login?${query.toString()}`;
}

/**
 * 快速判断 URL 是否「可能是」某个 service 的回调。
 * 
 * Android 的 onShouldStartLoadWithRequest 是同步钩子走异步桥，JS 超过 250ms 没回就默认放行。
 * 这里只用字符串前缀，不走 URL 解析，保证在超时内返回；命中后再用 parseCasCallback 严格比对。
 */
export function mightBeCasCallback(url: string): boolean {
  // 所有 service 的 origin（protocol//host[:port]），拼成前缀。CAS 登录页和其他第三方请求会在第一个字符就不匹配。
  for (const identity of Object.values(SERVICE_IDENTITIES)) {
    if (identity && url.startsWith(identity)) {
      return true;
    }
  }
  return false;
}

/**
 * 识别 CAS 回调：URL 是否落在三个 service 之一上。
 *
 * - 落在某个 service 上且带 ticket → { kind: 'ticket', ticket, service }
 * - 落在某个 service 上、无 ticket → { kind: 'no-ticket', service }，只会出现在 gateway=true 且 TGC 已死时
 * - 不是任何 service              → null，继续加载
 *
 * 严格比对协议/主机/端口/路径，避免 /cas/app 与 /cas/application 混淆；
 * http 与 https 视为不同 service（edu 必须 http）。
 */
export function parseCasCallback(url: string): CasCallbackResult | null {
  const identity = serviceIdentity(url);
  if (!identity) {
    return null;
  }

  const service = (Object.keys(SERVICE_IDENTITIES) as CasService[]).find(
    (key) => SERVICE_IDENTITIES[key] === identity
  );
  if (!service) {
    return null;
  }

  const ticket = new URL(url).searchParams.get('ticket')?.trim();
  return ticket ? { kind: 'ticket', ticket, service } : { kind: 'no-ticket', service };
}

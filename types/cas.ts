// CAS 相关类型。

/** 三个 CAS service。app = 换 JWT；portal / edu = #4 画像同步用，本次只做拦截识别。 */
export type CasService = 'app' | 'portal' | 'edu';

/** CasWebView 拦截到 service 回调后的结果。 */
export type CasCallbackResult =
  | { kind: 'ticket'; ticket: string; service: CasService }
  | { kind: 'no-ticket'; service: CasService };

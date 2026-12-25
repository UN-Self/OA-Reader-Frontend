// 内联换票脚本（app/+html.tsx）在页面加载时创建的 Promise；登录页复用它避免重复换票。
type OarCasExchangeResult =
  | {
      ok: true;
      data: {
        access_token: string;
        refresh_token?: string;
        user?: Record<string, unknown>;
      };
    }
  | { ok: false; code: string };

interface Window {
  __oarCasExchange?: Promise<OarCasExchangeResult>;
}

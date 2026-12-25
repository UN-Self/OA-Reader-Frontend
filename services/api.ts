const PROD_API_BASE_URL = 'https://oa-reader-backend.unself.cn/api';

export function getApiBaseUrl() {
  return process.env.EXPO_PUBLIC_API_BASE_URL || PROD_API_BASE_URL;
}

export function buildAuthHeaders(token?: string | null) {
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
}

export async function parseApiErrorMessage(response: Response, fallbackLabel: string): Promise<string> {
  try {
    const data = await response.json();
    if (typeof data?.error === 'string' && data.error) {
      return data.error;
    }
  } catch {
    // 非 JSON 错误响应只显示状态码。
  }
  return `${fallbackLabel} request failed with status ${response.status}`;
}

export async function authenticatedFetch(url: string, options?: RequestInit): Promise<Response> {
  const response = await fetch(url, options);
  if (response.status !== 401) {
    return response;
  }

  // JWT 过期：根布局的 SilentReAuth 会在 token 变空后自动走 gateway 续期，这里只等它结束。
  // 续期成功就带新 token 重放一次；失败则保持旧行为（清 token，让守卫送去登录页）。
  const { clearAuthToken } = await import('@/hooks/use-auth-token');
  const { beginReauth, waitForReauth } = await import('@/services/reauth');
  const { getAccessToken } = await import('@/storage/auth-storage');
  await clearAuthToken();
  // 必须自己先启动续期：SilentReAuth 是在 React 重渲染后的 effect 里才调 beginReauth，
  // 晚那一拍会让 waitForReauth() 看到 pending=false 直接返回失败，请求就先报"登录已过期"了。
  // beginReauth 幂等（已有 pending / 冷却中 / 已登出都返回 false），不会重复启动。
  beginReauth();

  const reauthed = await waitForReauth();
  const nextToken = reauthed ? await getAccessToken() : null;
  if (!nextToken) {
    throw new Error('登录已过期，请重新登录');
  }

  const headers = new Headers(options?.headers);
  headers.set('Authorization', `Bearer ${nextToken}`);
  return fetch(url, { ...options, headers });
}

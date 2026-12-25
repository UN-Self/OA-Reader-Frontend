import React, { type PropsWithChildren } from 'react';
import { ScrollViewStyleReset } from 'expo-router/html';

// 构建时把 API base 写死进内联脚本；ticket TTL 很短，必须在 bundle 下载前就发起换票。
const API_BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL || 'https://oa-reader-backend.unself.cn/api';

const CAS_EXCHANGE_SCRIPT = `
(function () {
  var API = ${JSON.stringify(API_BASE_URL)};
  var hash = location.hash || '';
  if (!hash) return;
  var params = new URLSearchParams(hash.charAt(0) === '#' ? hash.slice(1) : hash);
  var ticket = (params.get('ticket') || '').trim();
  if (!ticket) return;
  history.replaceState(null, '', location.pathname + location.search);
  window.__oarCasExchange = fetch(API + '/auth/cas', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ticket: ticket })
  }).then(function (resp) {
    return resp.text().then(function (text) {
      var data = null;
      try { data = text ? JSON.parse(text) : null; } catch (e) {}
      if (resp.ok) {
        if (!data || typeof data.access_token !== 'string' || !data.access_token) {
          return { ok: false, code: 'unknown' };
        }
        try {
          localStorage.setItem('access_token', data.access_token);
          if (data.refresh_token) localStorage.setItem('refresh_token', data.refresh_token);
          localStorage.setItem('user_profile', JSON.stringify(data.user || {}));
        } catch (e) {}
        return { ok: true, data: data };
      }
      var code = data && typeof data.code === 'string' ? data.code : (resp.status === 401 ? 'ticket_invalid' : 'unknown');
      return { ok: false, code: code };
    });
  }).catch(function () {
    return { ok: false, code: 'cas_unavailable' };
  });
})();
`;

export default function Html({ children }: PropsWithChildren) {
  return (
    <html lang="zh-CN">
      <head>
        <meta charSet="utf-8" />
        <meta httpEquiv="X-UA-Compatible" content="IE=edge" />
        <title>OA Reader - 校内OA通知助手</title>
        <meta
          name="description"
          content="实时获取校内OA系统通知，智能摘要，个性化推荐，便捷查阅。"
        />
        <meta name="keywords" content="OA,校园通知,OA助手,智能摘要,个性化推荐" />

        <meta
          name="viewport"
          content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover"
        />

        {/* iOS Web Clip（添加到主屏幕后全屏打开） */}
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="default" />
        <meta name="apple-mobile-web-app-title" content="OA Reader" />

        {/* Android/Chrome 等 */}
        <meta name="mobile-web-app-capable" content="yes" />
        <meta name="theme-color" content="#ffffff" />
        <meta name="format-detection" content="telephone=no" />

        <script dangerouslySetInnerHTML={{ __html: CAS_EXCHANGE_SCRIPT }} />

        <ScrollViewStyleReset />
      </head>
      <body>{children}</body>
    </html>
  );
}


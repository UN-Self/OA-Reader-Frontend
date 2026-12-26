import test from 'node:test';
import assert from 'node:assert/strict';

// cas.ts 无运行时跨模块依赖，node --test 可直接跑
import { buildCasLoginUrl, mightBeCasCallback, parseCasCallback, parseCasErrorBody, CasError } from './cas.ts';

const PORTAL_SERVICE_URL =
  'https://service.stu.edu.cn/api/login/cas?redirect_url=https%3A%2F%2Fservice.stu.edu.cn%2Ffe%2F%3Fplatform_id%3D33%26platform_id%3D33';

test('buildCasLoginUrl: service 必须与后端配置字节级一致；silent 追加 gateway=true', () => {
  const enc = encodeURIComponent;
  assert.equal(buildCasLoginUrl('app'),
    `https://sso.stu.edu.cn/login?service=${enc('https://oa-reader-backend.unself.cn/api/auth/cas/app')}`);
  assert.equal(buildCasLoginUrl('portal'),
    `https://sso.stu.edu.cn/login?service=${enc(PORTAL_SERVICE_URL)}`);
  // edu 必须 http，https 签出的 ticket 后端消费会 500
  assert.equal(buildCasLoginUrl('edu'), `https://sso.stu.edu.cn/login?service=${enc('http://jw.stu.edu.cn/')}`);
  assert.equal(buildCasLoginUrl('app', true),
    `https://sso.stu.edu.cn/login?service=${enc('https://oa-reader-backend.unself.cn/api/auth/cas/app')}&gateway=true`);
  assert.equal(buildCasLoginUrl('portal', true),
    `https://sso.stu.edu.cn/login?service=${enc(PORTAL_SERVICE_URL)}&gateway=true`);
});

test('parseCasCallback: 三个 service 的 ticket 回调都能识别并标明来源', () => {
  assert.deepEqual(parseCasCallback('https://oa-reader-backend.unself.cn/api/auth/cas/app?ticket=ST-1'),
    { kind: 'ticket', ticket: 'ST-1', service: 'app' });
  assert.deepEqual(parseCasCallback(`${PORTAL_SERVICE_URL}&ticket=ST-2`),
    { kind: 'ticket', ticket: 'ST-2', service: 'portal' });
  assert.deepEqual(parseCasCallback('http://jw.stu.edu.cn/?ticket=ST-3'),
    { kind: 'ticket', ticket: 'ST-3', service: 'edu' });
  // ticket 不在首位
  assert.deepEqual(parseCasCallback('https://service.stu.edu.cn/api/login/cas?a=1&ticket=ST-4'),
    { kind: 'ticket', ticket: 'ST-4', service: 'portal' });
  // Android 快速前缀预判与 parseCasCallback 保持一致
  assert.equal(mightBeCasCallback(`${PORTAL_SERVICE_URL}&ticket=ST-2`), true);
  assert.equal(mightBeCasCallback(buildCasLoginUrl('portal', true)), false);
});

test('parseCasCallback: gateway=true 但 TGC 已死 → 回到 service 不带 ticket', () => {
  assert.deepEqual(parseCasCallback('https://oa-reader-backend.unself.cn/api/auth/cas/app'),
    { kind: 'no-ticket', service: 'app' });
  assert.deepEqual(parseCasCallback(PORTAL_SERVICE_URL),
    { kind: 'no-ticket', service: 'portal' });
  assert.deepEqual(parseCasCallback('http://jw.stu.edu.cn/'),
    { kind: 'no-ticket', service: 'edu' });
});

test('parseCasCallback: 不是三个 service 之一的地址一律 null（防伪造 / 防拿别处的 ticket）', () => {
  // 路径前缀相似
  assert.equal(parseCasCallback('https://oa-reader-backend.unself.cn/api/auth/cas/application?ticket=ST-1'), null);
  assert.equal(parseCasCallback('https://oa-reader-backend.unself.cn/api/auth/cas/app/extra?ticket=ST-1'), null);
  assert.equal(parseCasCallback('https://service.stu.edu.cn/api/login/cas/extra?ticket=ST-1'), null);
  // 同路径不同主机 / 协议
  assert.equal(parseCasCallback('https://evil.example/api/auth/cas/app?ticket=ST-1'), null);
  assert.equal(parseCasCallback('http://service.stu.edu.cn/api/login/cas?ticket=ST-1'), null);
  // 已退役的旧门户地址不再匹配
  assert.equal(parseCasCallback('https://my.stu.edu.cn/v3/?ticket=ST-1'), null);
  // edu 必须是 http：https 落点不是我们签的 service
  assert.equal(parseCasCallback('https://jw.stu.edu.cn/?ticket=ST-1'), null);
  // CAS 登录页自身（service 参数里嵌着我们的地址）
  assert.equal(parseCasCallback(`https://sso.stu.edu.cn/login?service=${encodeURIComponent(PORTAL_SERVICE_URL)}`), null);
});

test('parseCasErrorBody: 401 的三种 code 必须各自保留，前端处理方式完全不同', () => {
  const cases = ['ticket_invalid', 'service_mismatch', 'user_not_allowed'];
  for (const code of cases) {
    const err = parseCasErrorBody({ code, error: '随便什么文案' }, 401, '/auth/cas');
    assert.ok(err instanceof CasError, code);
    assert.equal(err.code, code);
    assert.equal(err.status, 401);
  }
});

test('parseCasErrorBody: cas_unavailable / invalid_request 原样保留；error 文案只用于展示', () => {
  assert.equal(parseCasErrorBody({ code: 'cas_unavailable', error: 'x' }, 502, '/auth/cas').code, 'cas_unavailable');
  assert.equal(parseCasErrorBody({ code: 'invalid_request', error: 'x' }, 400, '/auth/cas').code, 'invalid_request');
  assert.equal(parseCasErrorBody({ code: 'ticket_invalid', error: '文案随时会变' }, 401, '/auth/cas').message, '文案随时会变');
});

test('parseCasErrorBody: body 没有 code 时按状态码保守推断', () => {
  // 401 没 code：当 ticket_invalid，让调用方最多自动重试一次
  assert.equal(parseCasErrorBody(null, 401, '/auth/cas').code, 'ticket_invalid');
  assert.equal(parseCasErrorBody({}, 401, '/auth/cas').code, 'ticket_invalid');
  // 非 401 没 code：unknown，走「稍后重试」
  assert.equal(parseCasErrorBody(null, 500, '/auth/cas').code, 'unknown');
  assert.equal(parseCasErrorBody({ code: 123 }, 500, '/auth/cas').code, 'unknown');
  // 不认识的 code 字符串不能冒充已知 code
  assert.equal(parseCasErrorBody({ code: 'not_a_code' }, 401, '/auth/cas').code, 'ticket_invalid');
  assert.equal(parseCasErrorBody({ code: 'not_a_code' }, 500, '/auth/cas').code, 'unknown');
  // 没文案时兜底
  assert.equal(parseCasErrorBody(null, 503, '/auth/cas').message, '/auth/cas request failed with status 503');
});

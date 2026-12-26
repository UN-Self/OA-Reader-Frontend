import test from 'node:test';
import assert from 'node:assert/strict';

// 纯逻辑、无运行时依赖，node --test 直接跑
import { createTicketCollector } from './login-ticket-collector.ts';

const tick = (ms) => new Promise((r) => setTimeout(r, ms));

test('两站都拿到票 → 立刻结束，不等超时', async () => {
  const got = [];
  const c = createTicketCollector(['portal', 'edu'], 4000, (t) => got.push(t));
  c.resolve('portal', 'P');
  c.resolve('edu', 'E');
  await tick(20);
  assert.deepEqual(got, [{ portal: 'P', edu: 'E' }]);
});

test('并行：只等慢的那一站，不是两站相加', async () => {
  const t0 = Date.now();
  const got = [];
  const c = createTicketCollector(['portal', 'edu'], 4000, (t) => got.push(t));
  await tick(30);
  c.resolve('portal', 'P');
  await tick(30);
  c.resolve('edu', 'E');
  const elapsed = Date.now() - t0;
  assert.deepEqual(got, [{ portal: 'P', edu: 'E' }]);
  assert.ok(elapsed < 200, `耗时 ${elapsed}ms，应≈两段延迟之和而非超时之和`);
});

test('一站无会话（无票）→ 跳过，另一站照常；两站都结束才回调', async () => {
  const got = [];
  const c = createTicketCollector(['portal', 'edu'], 4000, (t) => got.push(t));
  c.resolve('portal');
  assert.deepEqual(got, [], '只结束一站时不应回调');
  c.resolve('edu', 'E');
  assert.deepEqual(got, [{ edu: 'E' }]);
});

test('一站超时 → 自动跳过，不等它', async () => {
  const got = [];
  const c = createTicketCollector(['portal', 'edu'], 40, (t) => got.push(t));
  c.resolve('edu', 'E');
  assert.deepEqual(got, [], 'portal 还没超时，不回调');
  await tick(60);
  assert.deepEqual(got, [{ edu: 'E' }]);
});

test('两站都超时 → 回调空对象，登录照常结束', async () => {
  const got = [];
  createTicketCollector(['portal', 'edu'], 20, (t) => got.push(t));
  await tick(40);
  assert.deepEqual(got, [{}]);
});

test('结束后迟到的票被丢弃，不会二次回调', async () => {
  const got = [];
  const c = createTicketCollector(['portal', 'edu'], 20, (t) => got.push(t));
  await tick(40);
  c.resolve('portal', 'LATE');
  assert.deepEqual(got, [{}]);
});

test('cancel 后不再回调（用户关掉登录页）', async () => {
  const got = [];
  const c = createTicketCollector(['portal', 'edu'], 20, (t) => got.push(t));
  c.cancel();
  await tick(40);
  c.resolve('portal', 'P');
  assert.deepEqual(got, [{}]);
});

test('services 为空 → 立刻回调空对象', async () => {
  const got = [];
  createTicketCollector([], 20, (t) => got.push(t));
  assert.deepEqual(got, [{}]);
});

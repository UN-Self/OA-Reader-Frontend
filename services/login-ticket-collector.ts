// 登录后并行取票的收集器：多个 CasWebView 各自去 CAS 换一张票，谁先回来记谁，
// 全部有结果（票 / 无会话 / 失败 / 超时）后回调一次。纯逻辑、无 React 依赖，node --test 可直接跑。
// 用法见 app/login.tsx。

export type TicketMap = Partial<Record<string, string>>;

export type TicketCollector = {
  /** 某站有结果。ticket 为空表示该站无会话 / 加载失败 / 超时，直接跳过。 */
  resolve: (service: string, ticket?: string) => void;
  /** 用户中途关掉登录页等场景：清掉所有超时，之后不再回调。 */
  cancel: () => void;
};

/**
 * @param services 要取票的站点列表，每站一个超时
 * @param timeoutMs 单站超时：各站独立计时、互不影响，总等待 ≈ 最慢的那一站
 * @param onDone 所有站都有结果后触发一次，参数是拿到的 { [service]: ticket }（失败站点缺省）
 */
export function createTicketCollector(
  services: readonly string[],
  timeoutMs: number,
  onDone: (tickets: TicketMap) => void
): TicketCollector {
  const tickets: TicketMap = {};
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  let remaining = services.length;
  let settled = false;

  const settle = () => {
    if (settled) {
      return;
    }
    settled = true;
    for (const timer of timers.values()) {
      clearTimeout(timer);
    }
    timers.clear();
    onDone({ ...tickets });
  };

  const resolve = (service: string, ticket?: string) => {
    if (settled || !timers.has(service)) {
      return;
    }
    clearTimeout(timers.get(service));
    timers.delete(service);
    if (ticket) {
      tickets[service] = ticket;
    }
    remaining -= 1;
    if (remaining === 0) {
      settle();
    }
  };

  for (const service of services) {
    timers.set(service, setTimeout(() => resolve(service), timeoutMs));
  }

  // services 为空时没有站可等，直接结束
  if (remaining === 0) {
    settle();
  }

  return { resolve, cancel: settle };
}

// JWT 过期后的无感续期协调：同一时刻只允许一次 gateway 续期，并发 401 共享结果。
// WebView 实例由 app/_layout.tsx 的根布局持有，这里只管「谁在续、续完了没」。

import { getItem, removeItem, setItem } from '@/storage/universal-storage';

/** 用户主动登出的持久化标记。内存态会在冷启动后丢失，必须落盘才能区分
 *  「JWT 过期（可续期）」与「用户登出（不可续期）」。 */
const LOGGED_OUT_KEY = 'auth_logged_out';
const SEEN_LOGIN_KEY = 'auth_seen_login';

type Listener = () => void;

type ReauthState = {
  /** 是否已从持久化读完登出标记。未就绪时路由守卫不能做判断，否则会把可续期误判成需登录。 */
  ready: boolean;
  /** 是否有一次续期正在进行。 */
  pending: boolean;
  /** 最近一次续期失败的标记，避免同一个坏状态被反复触发。 */
  lastFailedAt: number | null;
  /** 用户主动登出后为 true：此时 token 为空是正常的，不能触发续期。登录成功后清除。 */
  loggedOut: boolean;
  /** 曾经登录过（含续期成功）。为 false 时 token 为空是「不存在」而不是「过期」，续期必然失败。 */
  seenLogin: boolean;
};

const listeners = new Set<Listener>();
let state: ReauthState = { ready: false, pending: false, lastFailedAt: null, loggedOut: false, seenLogin: false };
let resolvePending: ((ok: boolean) => void) | null = null;

/** 失败后多久内不再自动续期，避免 CAS 不可达时每个请求都去撞。 */
const FAILURE_COOLDOWN_MS = 30_000;

/** 一次续期的总时长上限：超时按失败处理，避免 WebView 无任何回调时 pending 永远为 true。 */
const REAUTH_TIMEOUT_MS = 10_000;

/** 续期看门狗：pending 置位时启动，任何 finish* 都会清掉。 */
let watchdog: ReturnType<typeof setTimeout> | null = null;

function clearWatchdog() {
  if (watchdog !== null) {
    clearTimeout(watchdog);
    watchdog = null;
  }
}

function emit() {
  listeners.forEach((l) => {
    try {
      l();
    } catch (error) {
      console.error('Reauth listener error:', error);
    }
  });
}

export function subscribeReauth(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function getReauthState() {
  return state;
}

/** 是否应该发起一次续期：登录过、没登出过、没有进行中的、且不在失败冷却期。 */
export function shouldStartReauth(now = Date.now()): boolean {
  if (!state.seenLogin || state.loggedOut || state.pending) {
    return false;
  }
  return !(state.lastFailedAt && now - state.lastFailedAt < FAILURE_COOLDOWN_MS);
}

/**
 * 根布局挂的隐藏 WebView 调用：标记开始一次续期。
 * 返回 false 表示已有进行中的 / 已登出 / 处于冷却期，调用方不应再挂 WebView。
 */
export function beginReauth(): boolean {
  if (!shouldStartReauth()) {
    return false;
  }
  state = { ...state, ready: true, pending: true, lastFailedAt: null };
  // WebView 没任何回调（网络半死不活、renderer 被回收）时也要能收尾。
  clearWatchdog();
  watchdog = setTimeout(() => finishReauthFailure(), REAUTH_TIMEOUT_MS);
  emit();
  return true;
}

/** WebView 拦到 ticket、后端换 JWT 成功后调用。登录成功意味着不再是登出态。 */
export function finishReauthSuccess() {
  clearWatchdog();
  state = { ready: true, pending: false, lastFailedAt: null, loggedOut: false, seenLogin: true };
  resolvePending?.(true);
  resolvePending = null;
  emit();
  void setItem(SEEN_LOGIN_KEY, '1');
  void removeItem(LOGGED_OUT_KEY);
}

/** WebView 回落无 ticket（TGC 已死）、换 JWT 失败、或看门狗超时后调用。 */
export function finishReauthFailure() {
  clearWatchdog();
  state = { ready: true, pending: false, lastFailedAt: Date.now(), loggedOut: false, seenLogin: state.seenLogin };
  resolvePending?.(false);
  resolvePending = null;
  emit();
}

/** 用户主动登出：置位后不再自动续期，直到下次登录成功。标记落盘，冷启动后仍生效。 */
export async function markLoggedOut() {
  clearWatchdog();
  resolvePending?.(false);
  resolvePending = null;
  state = { ready: true, pending: false, lastFailedAt: null, loggedOut: true, seenLogin: state.seenLogin };
  emit();
  await setItem(LOGGED_OUT_KEY, '1');
}

/** 冷启动时读持久化标记，决定 token 为空时应不应该自动续期。
 *
 * 只有「曾经登录过且没主动登出」才续期：这时 token 为空是「过期」，TGC 可能还活着。
 * 从未登录过（全新安装）token 为空是「不存在」，续期必然失败，白屏等它没有意义。 */
export async function hydrateReauth(): Promise<void> {
  const [loggedOut, seenLogin] = await Promise.all([getItem(LOGGED_OUT_KEY), getItem(SEEN_LOGIN_KEY)]);
  state = { ...state, ready: true, loggedOut: loggedOut === '1', seenLogin: seenLogin === '1' };
  emit();
}

/**
 * 路由守卫用：现在能不能安全地判定「token 为空就是该去登录页」。
 * ready 之前（还没读完登出标记）或正在续期时都应该等。
 */
export function shouldHoldRoute(): boolean {
  return !state.ready || state.pending;
}

/**
 * 请求方（authenticatedFetch）等待当前这次续期结束。
 * 没有进行中的续期时立即返回 false。
 * 超时不在这里做：beginReauth 的看门狗一定会调 finish*，由它 resolve。
 */
export function waitForReauth(): Promise<boolean> {
  if (!state.pending) {
    return Promise.resolve(false);
  }
  return new Promise((resolve) => {
    resolvePending = resolve;
  });
}

/** 登录成功（含续期成功）后调用：落盘「登录过」标记，并清除登出标记。 */
export function markLoggedIn() {
  state = { ...state, loggedOut: false, seenLogin: true };
  void setItem(SEEN_LOGIN_KEY, '1');
  void removeItem(LOGGED_OUT_KEY);
}

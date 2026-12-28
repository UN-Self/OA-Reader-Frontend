import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { fetchLegalList, reportConsents, type LegalSummary } from '@/services/legal';
import { normalizeLegalList } from '@/utils/legal-consent';

export type LegalGateStatus = 'loading' | 'error' | 'ready';

export type UseLegalGateResult = {
  /** 协议清单加载状态：加载中 / 失败（含空或非法列表）/ 就绪 */
  status: LegalGateStatus;
  /** 当前已加载（或从 Web 暂存恢复）的协议版本列表 */
  legal: LegalSummary[];
  /** 重新请求 /api/legal */
  retry: () => void;
  /** 用户是否勾选同意；只由用户操作切换，加载/重试不会自动改写 */
  agreed: boolean;
  /** 直接设置勾选状态（供复选框使用） */
  setAgreed: (value: boolean) => void;
  /** 切换勾选状态（供复选框使用） */
  toggleAgreed: () => void;
  /** 登录按钮可用条件：协议就绪 && 已勾选 && 列表非空 */
  canLogin: boolean;
  /** 提示气泡触发标记；未勾选点登录时递增，供 LegalAgreeTip 重新展示 */
  tipTrigger: number;
  /** 手动触发一次提示（重新计时由提示组件负责） */
  triggerTip: () => void;
  /**
   * 处理登录按钮点击：满足 canLogin 时执行 onLogin 并返回 true；
   * 未勾选时只触发提示标记、不登录、不弹确认框；其余不可登录场景返回 false。
   */
  requestLogin: (onLogin: () => void) => boolean;
  /**
   * 登录成功后按已同意列表上报并保存（内部调用 reportConsents）。
   * 可传入暂存/恢复的协议列表；不传则使用当前 legal。
   */
  reportLoginConsents: (
    token: string,
    legalOverride?: readonly LegalSummary[]
  ) => Promise<LegalSummary[]>;
  /** 生成可序列化的协议版本快照，供 Web 在跳转 CAS 前暂存 */
  getLegalSnapshot: () => LegalSummary[];
  /** 恢复 Web 暂存的协议版本；非法或空快照返回 null 且不改动状态 */
  restoreLegalSnapshot: (snapshot: unknown) => LegalSummary[] | null;
};

export function useLegalGate(): UseLegalGateResult {
  const [status, setStatus] = useState<LegalGateStatus>('loading');
  const [legal, setLegal] = useState<LegalSummary[]>([]);
  const [agreed, setAgreedState] = useState(false);
  const [tipTrigger, setTipTrigger] = useState(0);
  const requestSeqRef = useRef(0);

  const load = useCallback(async () => {
    const seq = requestSeqRef.current + 1;
    requestSeqRef.current = seq;
    setStatus('loading');
    try {
      const list = normalizeLegalList(await fetchLegalList());
      if (seq !== requestSeqRef.current) {
        return;
      }
      if (list.length === 0) {
        setLegal([]);
        setStatus('error');
        return;
      }
      setLegal(list);
      setStatus('ready');
    } catch {
      if (seq !== requestSeqRef.current) {
        return;
      }
      setLegal([]);
      setStatus('error');
    }
  }, []);

  useEffect(() => {
    void load();
    return () => {
      // 卸载后让在途请求结果失效
      requestSeqRef.current += 1;
    };
  }, [load]);

  const retry = useCallback(() => {
    void load();
  }, [load]);

  const setAgreed = useCallback((value: boolean) => {
    setAgreedState(Boolean(value));
  }, []);

  const toggleAgreed = useCallback(() => {
    setAgreedState((value) => !value);
  }, []);

  const triggerTip = useCallback(() => {
    setTipTrigger((value) => value + 1);
  }, []);

  const canLogin = useMemo(
    () => status === 'ready' && agreed && legal.length > 0,
    [agreed, legal.length, status]
  );

  const requestLogin = useCallback(
    (onLogin: () => void): boolean => {
      if (!agreed) {
        setTipTrigger((value) => value + 1);
        return false;
      }
      if (!canLogin) {
        return false;
      }
      onLogin();
      return true;
    },
    [agreed, canLogin]
  );

  const reportLoginConsents = useCallback(
    async (token: string, legalOverride?: readonly LegalSummary[]): Promise<LegalSummary[]> => {
      const target = normalizeLegalList(legalOverride ?? legal);
      if (target.length === 0) {
        throw new Error('暂无可上报的协议版本');
      }
      const reported = await reportConsents(token, target);
      setLegal(reported);
      setStatus('ready');
      return reported;
    },
    [legal]
  );

  const getLegalSnapshot = useCallback(
    (): LegalSummary[] => legal.map((item) => ({ ...item })),
    [legal]
  );

  const restoreLegalSnapshot = useCallback((snapshot: unknown): LegalSummary[] | null => {
    const restored = normalizeLegalList(snapshot);
    if (restored.length === 0) {
      return null;
    }
    // 使在途 /api/legal 请求结果失效，避免覆盖刚恢复的暂存版本
    requestSeqRef.current += 1;
    setLegal(restored);
    setStatus('ready');
    return restored;
  }, []);

  return {
    status,
    legal,
    retry,
    agreed,
    setAgreed,
    toggleAgreed,
    canLogin,
    tipTrigger,
    triggerTip,
    requestLogin,
    reportLoginConsents,
    getLegalSnapshot,
    restoreLegalSnapshot,
  };
}

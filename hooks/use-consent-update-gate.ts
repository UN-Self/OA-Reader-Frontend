import { useCallback, useEffect, useRef, useState } from 'react';

import { fetchLegalList, getStoredConsents, reportConsents, type LegalSummary } from '@/services/legal';
import { isConsentSatisfied } from '@/utils/legal-consent';

export function useConsentUpdateGate(token: string | null) {
  const [legalToConfirm, setLegalToConfirm] = useState<LegalSummary[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | undefined>(undefined);
  const checkedTokenRef = useRef<string | null>(null);

  useEffect(() => {
    if (!token) {
      checkedTokenRef.current = null;
      setLegalToConfirm(null);
      setBusy(false);
      setError(undefined);
      return;
    }

    if (checkedTokenRef.current === token) {
      return;
    }
    checkedTokenRef.current = token;

    let cancelled = false;
    void (async () => {
      try {
        const [legal, stored] = await Promise.all([fetchLegalList(), getStoredConsents()]);
        if (cancelled) {
          return;
        }
        if (legal.length > 0 && !isConsentSatisfied(stored, legal)) {
          setLegalToConfirm(legal);
        } else {
          setLegalToConfirm(null);
        }
      } catch {
        // 拉取失败静默放行，不阻塞正常使用。
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [token]);

  const agree = useCallback(async () => {
    if (!token || !legalToConfirm) {
      return;
    }
    setBusy(true);
    setError(undefined);
    try {
      await reportConsents(token, legalToConfirm);
      setLegalToConfirm(null);
    } catch {
      setError('同意协议上报失败，请重试');
    } finally {
      setBusy(false);
    }
  }, [token, legalToConfirm]);

  const dismiss = useCallback(() => {
    setLegalToConfirm(null);
    setError(undefined);
  }, []);

  return { legalToConfirm, busy, error, agree, dismiss };
}

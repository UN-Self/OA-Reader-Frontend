import { useCallback, useState } from 'react';
import { useRouter } from 'expo-router';

import { ConsentDialog } from '@/components/consent-dialog';
import { LegalDocumentSheet } from '@/components/legal-document-sheet';
import { resetFavorites } from '@/hooks/use-favorites';
import { useConsentUpdateGate } from '@/hooks/use-consent-update-gate';
import { markLoggedOut } from '@/services/reauth';
import { clearAuthStorage } from '@/storage/auth-storage';

type ConsentUpdateOverlayProps = {
  token: string | null;
  setAuthToken: (token: string | null) => Promise<void>;
};

export function ConsentUpdateOverlay({ token, setAuthToken }: ConsentUpdateOverlayProps) {
  const router = useRouter();
  const { legalToConfirm, busy, error, agree, dismiss } = useConsentUpdateGate(token);
  const [sheetKind, setSheetKind] = useState<string | null>(null);

  const handleLogout = useCallback(async () => {
    await markLoggedOut();
    await clearAuthStorage();
    resetFavorites();
    dismiss();
    setSheetKind(null);
    await setAuthToken(null);
    router.replace('/login');
  }, [dismiss, router, setAuthToken]);

  return (
    <>
      <ConsentDialog
        visible={!!legalToConfirm}
        legal={legalToConfirm ?? []}
        busy={busy}
        error={error}
        onAgree={() => void agree()}
        onLogout={() => void handleLogout()}
        onOpenDocument={setSheetKind}
      />
      <LegalDocumentSheet
        visible={!!sheetKind}
        kind={sheetKind}
        onClose={() => setSheetKind(null)}
      />
    </>
  );
}

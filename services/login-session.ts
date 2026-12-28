import { resetFavorites } from '@/hooks/use-favorites';
import { setAuthToken } from '@/hooks/use-auth-token';
import { finishReauthSuccess } from '@/services/reauth';
import { setUserProfileRaw } from '@/storage/auth-storage';

export async function persistLoginSession(accessToken: string, user: unknown): Promise<void> {
  await setUserProfileRaw(JSON.stringify(user || {}));
  resetFavorites();
  await setAuthToken(accessToken);
  finishReauthSuccess();
}

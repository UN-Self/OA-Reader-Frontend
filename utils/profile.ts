import type { UserProfile } from '@/types/profile';

export function getDisplayName(profile: UserProfile | null | undefined, fallback = '用户') {
  const displayName = profile?.display_name?.trim();
  if (displayName) {
    return displayName;
  }

  const username = profile?.username?.trim();
  if (username) {
    return username;
  }

  return fallback;
}

import type { UserProfile } from '@/types/profile';

export const PROFILE_LIMITS = {
  nameMinLength: 2,
  nameMaxLength: 20,
} as const;

export function sanitizeDisplayName(value: string) {
  return value.trim();
}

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

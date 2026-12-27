import type { UserProfile } from '@/types/profile';

export function parseUserProfile(value: string): UserProfile | null {
  const profile = JSON.parse(value) as UserProfile | null;
  if (!profile || typeof profile !== 'object' || Array.isArray(profile)) {
    return null;
  }

  const { id, username, display_name, roles, is_vip, vip_expired_at, profile_updated_at } = profile;
  return { id, username, display_name, roles, is_vip, vip_expired_at, profile_updated_at };
}

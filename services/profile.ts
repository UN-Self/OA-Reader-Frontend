import { Platform } from 'react-native';

import { buildAuthHeaders, getApiBaseUrl } from '@/services/api';
import { toStoredAvatarUrl } from '@/services/profile-avatar-url';
import { getAccessToken, setUserProfileRaw } from '@/storage/auth-storage';
import type { UserProfile } from '@/types/profile';
import { buildAvatarFormValue } from '@/services/profile-avatar-upload';

export type ProfileUpdatePayload = Pick<
  UserProfile,
  'display_name' | 'profile_tags' | 'bio' | 'profile_updated_at' | 'avatar_url'
>;

export type ProfileAvatarUploadPayload = {
  uri: string;
  fileName?: string | null;
  mimeType?: string | null;
  webFile?: File | null;
};

export type ProfileAvatarUploadResponse = {
  avatar_url: string;
};

export type ProfileSyncTickets = {
  portalTicket: string;
  eduTicket?: string | null;
};

export type ProfileSyncResult = {
  profile_changed: boolean;
  schedule_changed: boolean;
  embedding_updated: boolean;
  schedule_rows: number;
  department?: string;
  major?: string;
  identity_type?: string;
  identity?: string;
  profile_synced_at?: string;
  term?: {
    id: string;
    start_date: string;
    total_weeks: number;
  };
};

export const PROFILE_API = {
  getProfile: '/user/profile',
  updateProfile: '/user/profile',
  uploadAvatar: '/user/profile/avatar',
  syncProfile: '/user/profile/sync',
} as const;

const PROFILE_SYNC_TIMEOUT_MS = 15_000;

async function buildAuthorizedHeaders(includeJsonContentType = false) {
  const token = await getAccessToken();
  return {
    ...(includeJsonContentType ? { 'Content-Type': 'application/json' } : {}),
    ...buildAuthHeaders(token),
  };
}

async function parseErrorMessage(response: Response) {
  try {
    const data = await response.json();
    if (typeof data?.error === 'string' && data.error) {
      return data.error;
    }
  } catch {
    // ignore and fall through to generic status error
  }

  return `Profile API request failed with status ${response.status}`;
}

export async function fetchProfile() {
  const response = await fetch(`${getApiBaseUrl()}${PROFILE_API.getProfile}`, {
    headers: await buildAuthorizedHeaders(),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as UserProfile;
}

async function patchProfile(payload: ProfileUpdatePayload) {
  const response = await fetch(`${getApiBaseUrl()}${PROFILE_API.updateProfile}`, {
    method: 'PATCH',
    headers: await buildAuthorizedHeaders(true),
    body: JSON.stringify({
      ...payload,
      avatar_url: toStoredAvatarUrl(payload.avatar_url),
    }),
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  return (await response.json()) as UserProfile;
}

async function postProfileAvatar(payload: ProfileAvatarUploadPayload) {
  const formData = new FormData();
  formData.append('avatar', buildAvatarFormValue(payload, Platform.OS === 'web') as any);

  const response = await fetch(`${getApiBaseUrl()}${PROFILE_API.uploadAvatar}`, {
    method: 'POST',
    headers: await buildAuthorizedHeaders(),
    body: formData,
  });

  if (!response.ok) {
    throw new Error(await parseErrorMessage(response));
  }

  const result = (await response.json()) as ProfileAvatarUploadResponse;
  return {
    ...result,
    avatar_url: toStoredAvatarUrl(result.avatar_url),
  };
}

export async function refreshProfileCache() {
  const profile = await fetchProfile();
  await setUserProfileRaw(JSON.stringify(profile));
  return profile;
}

export async function updateProfile(payload: ProfileUpdatePayload) {
  const profile = await patchProfile(payload);
  await setUserProfileRaw(JSON.stringify(profile));
  return profile;
}

export async function uploadProfileAvatar(payload: ProfileAvatarUploadPayload) {
  return await postProfileAvatar(payload);
}

/**
 * 用一网通办 +（可选）教务一次性 ticket 同步画像与课表。
 * 不走 authenticatedFetch（避免异常 401 清 token 踢回登录页），且任一失败均返回 null，不阻塞进首页。
 * 日志严禁输出 ticket 明文。
 */
export async function syncUserProfile(
  accessToken: string,
  tickets: ProfileSyncTickets,
  timeoutMs = PROFILE_SYNC_TIMEOUT_MS
): Promise<ProfileSyncResult | null> {
  const portalTicket = tickets.portalTicket.trim();
  if (!accessToken || !portalTicket) {
    return null;
  }

  const body: { portal_ticket: string; edu_ticket?: string } = {
    portal_ticket: portalTicket,
  };
  const eduTicket = tickets.eduTicket?.trim();
  if (eduTicket) {
    body.edu_ticket = eduTicket;
  }

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const response = await fetch(`${getApiBaseUrl()}${PROFILE_API.syncProfile}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...buildAuthHeaders(accessToken),
      },
      body: JSON.stringify(body),
      signal: controller?.signal,
    });

    if (!response.ok) {
      let code: string | undefined;
      try {
        const data = (await response.json()) as { code?: unknown };
        if (typeof data?.code === 'string') {
          code = data.code;
        }
      } catch {
        // 非 JSON 错误体直接记录状态码
      }
      console.warn('[ProfileSync] 同步失败，已跳过:', { status: response.status, code });
      return null;
    }

    return (await response.json()) as ProfileSyncResult;
  } catch (error) {
    const reason = error instanceof Error ? error.name : 'unknown';
    console.warn('[ProfileSync] 同步请求异常，已跳过:', reason);
    return null;
  } finally {
    if (timer !== null) {
      clearTimeout(timer);
    }
  }
}

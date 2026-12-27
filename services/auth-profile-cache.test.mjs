import test from 'node:test';
import assert from 'node:assert/strict';

import { parseUserProfile } from './auth-profile-cache.ts';

test('parseUserProfile keeps supported data from a legacy profile', () => {
  const profile = {
    id: 'user-1',
    username: 'cas-user',
    display_name: '测试用户',
    roles: ['user'],
    is_vip: false,
    vip_expired_at: '2027-01-01T00:00:00Z',
    profile_updated_at: '2026-12-12T12:00:00Z',
  };

  assert.deepEqual(parseUserProfile(JSON.stringify({
    ...profile,
    avatar_url: 'https://example.com/photo.webp',
    avatar_local_uri: 'file:///old-photo.webp',
    bio: '历史简介',
    profile_tags: ['历史标签'],
  })), profile);
});

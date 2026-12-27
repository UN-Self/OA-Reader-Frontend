export type UserProfile = {
  id?: string;
  username?: string;
  display_name?: string;
  roles?: string[];
  is_vip?: boolean;
  vip_expired_at?: string;
  profile_updated_at?: string;
};

export type UserProfilePatch = Partial<UserProfile>;

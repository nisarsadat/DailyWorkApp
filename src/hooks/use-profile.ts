import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ProfileService } from '@/services/profile';
import type { UUID } from '@/types';

export interface ProfileView {
  displayName: string;
  email: string;
  /** Profile photo data URI, or null when none is set. */
  avatar: string | null;
}

export const profileKeys = {
  all: ['profile'] as const,
  detail: (userId: UUID) => [...profileKeys.all, 'detail', userId] as const,
};

/**
 * Read the signed-in user's profile (display name, email, photo).
 *
 * Falls back the same way every screen does — saved profile row, then the
 * auth metadata, then the part of the email before the @ — so the name a
 * screen shows is always the name the edit form pre-fills. Keeping those in
 * step matters: an empty fallback here used to leave the edit form blank
 * while the dashboard happily showed a name.
 */
export function useProfile(
  userId: UUID | undefined,
  fallbackEmail: string | undefined,
  fallbackDisplayName: string | undefined,
) {
  const email = fallbackEmail ?? '';
  const emailPrefix = email.split('@')[0]?.trim() ?? '';
  const fallback: ProfileView = {
    displayName: (fallbackDisplayName ?? '').trim() || emailPrefix,
    email,
    avatar: null,
  };

  return useQuery({
    queryKey: userId ? profileKeys.detail(userId) : profileKeys.all,
    queryFn: async () => {
      try {
        const profile = await new ProfileService(userId!).getProfile();
        return {
          displayName: profile?.displayName?.trim() || fallback.displayName,
          email: profile?.email || fallback.email,
          avatar: profile?.avatar ?? null,
        };
      } catch {
        return fallback;
      }
    },
    enabled: !!userId,
    staleTime: 30_000,
  });
}

/**
 * Update the user's display name.
 * Invalidates the profile query so every screen reading it re-renders with
 * the new name immediately.
 */
export function useUpdateDisplayName(userId: UUID | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (displayName: string) => {
      if (!userId) throw new Error('No signed-in user');
      return new ProfileService(userId).updateDisplayName(displayName);
    },
    onSuccess: (_result, displayName) => {
      if (!userId) return;
      queryClient.setQueryData(
        profileKeys.detail(userId),
        (previous: ProfileView | undefined) => ({
          displayName: displayName.trim(),
          email: previous?.email ?? '',
          avatar: previous?.avatar ?? null,
        }),
      );
      queryClient.invalidateQueries({ queryKey: profileKeys.detail(userId) });
    },
  });
}

/**
 * Save or clear the user's profile photo.
 * The query cache is updated straight away so the new photo appears on every
 * screen without a refetch round-trip.
 */
export function useUpdateAvatar(userId: UUID | undefined) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (avatar: string | null) => {
      if (!userId) throw new Error('No signed-in user');
      return new ProfileService(userId).updateAvatar(avatar);
    },
    onSuccess: (_result, avatar) => {
      if (!userId) return;
      queryClient.setQueryData(
        profileKeys.detail(userId),
        (previous: ProfileView | undefined) => ({
          displayName: previous?.displayName ?? '',
          email: previous?.email ?? '',
          avatar,
        }),
      );
      queryClient.invalidateQueries({ queryKey: profileKeys.detail(userId) });
    },
  });
}

import { PlayerProfile } from '../types';
export const DEFAULT_GUEST_PROFILE: PlayerProfile = {
  id: 'usr_guest',
  username: 'Kỳ thủ Việt',
  isAdmin: false,
  title: 'Kỳ thủ',
  avatarUrl: '',
  bio: 'Chơi vui là chính!',
  country: 'Việt Nam',
  flag: '🇻🇳',
  playStyle: 'Cân bằng',
  ratings: {
    bullet: 700,
    blitz: 700,
    rapid: 700,
    puzzle: 700,
  },
  stats: {
    wins: 0,
    losses: 0,
    draws: 0,
    totalGames: 0,
  },
};

/**
 * Ensures that any profile loaded from storage or created dynamically
 * has non-null, valid numeric properties and cannot crash the UI.
 * Standardizes default initial Elo to 700 for non-admin players.
 */
export function sanitizeProfile(raw: any): PlayerProfile {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_GUEST_PROFILE, id: `usr_${Math.random().toString(36).substring(2, 7)}` };
  }

  return {
    id: typeof raw.id === 'string' && raw.id ? raw.id : `usr_${Math.random().toString(36).substring(2, 7)}`,
    username: typeof raw.username === 'string' && raw.username.trim() !== '' ? raw.username : 'Kỳ thủ Việt',
    isAdmin: false,
    title: raw.title || DEFAULT_GUEST_PROFILE.title,
    avatarUrl: raw.avatarUrl || DEFAULT_GUEST_PROFILE.avatarUrl,
    bio: raw.bio || DEFAULT_GUEST_PROFILE.bio,
    country: raw.country || DEFAULT_GUEST_PROFILE.country,
    flag: raw.flag || DEFAULT_GUEST_PROFILE.flag,
    playStyle: raw.playStyle || DEFAULT_GUEST_PROFILE.playStyle,
    ratings: {
      bullet: Number(raw.ratings?.bullet) || 700,
      blitz: Number(raw.ratings?.blitz) || 700,
      rapid: Number(raw.ratings?.rapid) || 700,
      puzzle: Number(raw.ratings?.puzzle) || 700,
    },
    stats: {
      wins: Number(raw.stats?.wins) || 0,
      losses: Number(raw.stats?.losses) || 0,
      draws: Number(raw.stats?.draws) || 0,
      totalGames: Number(raw.stats?.totalGames) || 0,
    },
  };
}

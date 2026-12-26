import { MatchHistoryItem } from '../types';

const STORAGE_KEY = 'chesshehe_match_history';
const LEGACY_STORAGE_KEY = 'openchess_match_history';

export const loadMatchHistory = (): MatchHistoryItem[] => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.filter(item => item && !/^match-0[1-4]$/.test(item.id));
      }
    }
  } catch (err) {
    console.error('Failed to load match history:', err);
  }
  return [];
};

export const saveMatchHistory = (history: MatchHistoryItem[]): void => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  } catch (err) {
    console.error('Failed to save match history:', err);
  }
};

export const recordMatch = (item: Omit<MatchHistoryItem, 'id' | 'timestamp'>): MatchHistoryItem => {
  const current = loadMatchHistory();
  const newItem: MatchHistoryItem = {
    ...item,
    id: `match_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    timestamp: Date.now(),
  };
  const updated = [newItem, ...current];
  saveMatchHistory(updated);
  return newItem;
};

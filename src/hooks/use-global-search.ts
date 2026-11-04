import { useEffect, useState, useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GlobalSearchService, type SearchResult, type SearchResultType } from '@/services/search';
import { useAppStore } from '@/stores';
import type { SupportedLocale } from '@/models';
import type { UUID } from '@/types';

const EMPTY_COUNTS: Record<SearchResultType, number> = {
  account: 0,
  transaction: 0,
  loan: 0,
  person: 0,
  reminder: 0,
  category: 0,
  currency: 0,
};

const RECENT_KEY = '@dailywork/recent-searches';
const MAX_RECENT = 6;

export const searchKeys = {
  all: ['search'] as const,
  query: (userId: UUID, term: string) => [...searchKeys.all, userId, term] as const,
};

/**
 * Delay a fast-changing value (a search box) so we query the database once the
 * user pauses, not on every keystroke.
 */
export function useDebouncedValue<T>(value: T, delay = 220): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);

  return debounced;
}

/**
 * Search every table the user owns. Runs against the local database, so it
 * never waits on the network.
 */
export function useGlobalSearch(userId: UUID | undefined, query: string) {
  const locale = useAppStore((state) => state.locale) as SupportedLocale;
  const term = query.trim();

  return useQuery({
    queryKey: userId ? searchKeys.query(userId, term) : searchKeys.all,
    queryFn: async () => {
      const service = new GlobalSearchService(userId!, locale);
      /*
       * The two queries are independent: a failure in the "see all" counts
       * must not throw away the results the user actually asked for. A real
       * search failure is logged with its cause instead of being silently
       * reported to the user as "no matches".
       */
      const results = await service.search(term).catch((err: unknown) => {
        console.error('[global-search] search failed', err);
        throw err;
      });

      let counts = EMPTY_COUNTS;
      try {
        counts = await service.counts(term);
      } catch (err) {
        console.error('[global-search] count query failed', err);
      }
      return { results, counts };
    },
    enabled: !!userId && term.length >= 1,
    placeholderData: { results: [] as SearchResult[], counts: EMPTY_COUNTS },
    staleTime: 10_000,
  });
}

/**
 * Recent search terms, persisted so the search screen can offer them the next
 * time it opens.
 */
export function useRecentSearches() {
  const [recent, setRecent] = useState<string[]>([]);

  useEffect(() => {
    let mounted = true;
    AsyncStorage.getItem(RECENT_KEY)
      .then((raw) => {
        if (!mounted || !raw) return;
        const parsed = JSON.parse(raw) as unknown;
        if (Array.isArray(parsed)) {
          setRecent(parsed.filter((item): item is string => typeof item === 'string'));
        }
      })
      .catch(() => {
        /* recent searches are a convenience — never block the UI on them */
      });
    return () => {
      mounted = false;
    };
  }, []);

  const remember = useCallback((term: string) => {
    const trimmed = term.trim();
    if (!trimmed) return;

    setRecent((previous) => {
      const next = [trimmed, ...previous.filter((item) => item !== trimmed)].slice(0, MAX_RECENT);
      AsyncStorage.setItem(RECENT_KEY, JSON.stringify(next)).catch(() => {});
      return next;
    });
  }, []);

  const clear = useCallback(() => {
    setRecent([]);
    AsyncStorage.removeItem(RECENT_KEY).catch(() => {});
  }, []);

  return { recent, remember, clear };
}

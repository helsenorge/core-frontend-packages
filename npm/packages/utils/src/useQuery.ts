import { useCallback, useEffect, useRef, useState } from 'react';

import { safeStableStringify } from './string-utils';

export interface UseQueryOptions<TData, TArgs extends unknown[]> {
  /** Nøkkel som identifiserer forespørselen. Cache-nøkkelen lages av queryKey og args (påvirker caching/deduplisering). */
  queryKey: string | readonly unknown[];
  /** Asynkron funksjon som henter data. Får AbortSignal som første argument. */
  queryFn: AsyncQueryFn<TArgs, TData>;
  /** Kjør automatisk når nøkkel/argumenter endrer seg */
  enabled?: boolean;
  /**
   * Millisekunder data regnes som ferske; 0 betyr alltid utdatert.
   * Automatisk henting skjer kun ved mount, ved endring av nøkkel/args og når enabled blir true, og hoppes over hvis data er ferske.
   * En rerender med samme nøkkel starter ikke ny henting.
   */
  staleTime?: number;
  /** Behold forrige data mens ny henting pågår. NB! Gjelder bruk av refetch, ikke når nøkkel har endret seg. */
  keepPreviousData?: boolean;
  /** Kalles når data har blitt hentet */
  onSuccess?: (data: TData) => void;
  /** Kalles ved feil */
  onError?: (err: unknown) => void;
  /** Argumenter som sendes til den asynkrone funksjonen. Inngår i cache-nøkkelen, så verdiene må kunne serialiseres til JSON (Date er tillatt). */
  args?: TArgs;
  /**
   * Valgfri funksjon for å slå sammen ny data med eksisterende når fetchNext brukes
   */
  merge?: (oldData: TData | undefined, newData: TData) => TData;
  /**
   * Data å vise mens ny nøkkel/argumenter hentes og det ikke finnes cache for den nøkkelen ennå.
   * Kan være en verdi eller en funksjon som får sist hentede data (i denne komponent-instansen, uavhengig av nøkkel) og nåværende kontekst.
   * NB! prevData er sist hentede data, ikke sist viste data.
   */
  placeholderData?: TData | ((prevData: TData | undefined, ctx: { queryKey: string | readonly unknown[]; args: TArgs }) => TData);
}

export interface LocalQueryResult<TData, TArgs extends unknown[] = []> {
  /**
   * Rådata for gjeldende nøkkel/argumenter. Undefined før første svar for nøkkelen, og mens refetch pågår når keepPreviousData er false.
   * Mens lasting pågår uten cachet data brukes placeholderData hvis den er satt.
   */
  data: TData | undefined;
  /**
   * Siste feil kastet av den asynkrone funksjonen (hvis noen). Nullstilles ved vellykket ny henting.
   */
  error: unknown;
  /**
   * True mens en forespørsel for gjeldende nøkkel/argumenter er i gang.
   */
  isLoading: boolean;
  /**
   * Praktisk flagg som er true når siste forespørsel feilet (også når feilverdien er falsy).
   */
  isError: boolean;
  /**
   * Tidspunkt (ms) når data sist ble oppdatert med suksess.
   */
  dataUpdatedAt: number | undefined;
  /**
   * Om cachet data regnes som utdatert i henhold til `staleTime`.
   * Utdatert data returneres fortsatt. Automatisk refetch skjer kun ved mount, ved endring av nøkkel/args og når enabled blir true.
   */
  isStale: boolean;
  /**
   * Manuelt trigge refetch, uavhengig av ferskhet (respekterer deduplisering og abort-regler).
   */
  refetch: () => void;
  /**
   * Avledet status: 'idle' (aldri hentet), 'loading', 'success' eller 'error'.
   */
  status: 'idle' | 'loading' | 'success' | 'error';
  /** Hent neste «side» ved å gi eksplisitte args; resultatet merges inn i eksisterende data hvis merge er satt. */
  fetchNext: (nextArgs: TArgs) => void;
}

export type AsyncQueryFn<TArgs extends unknown[], TData> = (signal: AbortSignal, ...args: TArgs) => Promise<TData>;

const isFresh = <TData>(entry: CacheEntry<TData>, staleTime: number): boolean => {
  if (entry.state.updatedAt === undefined) {
    return false;
  }
  if (staleTime === 0) {
    return false;
  }
  return Date.now() - entry.state.updatedAt < staleTime;
};

interface CacheEntry<TData> {
  state: {
    data?: TData;
    error?: unknown;
    /** Om siste forespørsel feilet. Egen boolean siden feilverdien kan være falsy */
    isError: boolean;
    updatedAt?: number;
    /** Tidspunkt for siste feil, brukes for å ikke prøve feil på nytt innenfor staleTime */
    errorAt?: number;
    loading: boolean;
  };
  promise?: Promise<unknown>;
  abort?: AbortController;
}

/**
 * useQuery er en React-hook for å hente og cache asynkrone data.
 *
 * - Lokal cache per input (kun i denne komponent-instansen), med mulighet for å sette hvor lenge data anses som ferskt
 * - Deduplisering av forespørsler som allerede er i gang
 * - Avbryter requests som ikke trengs mer fordi input er endret eller komponenten unmountes, og ignorerer svar fra dem
 * - Manuell refetch
 * - Mulig å beholde forrige data mens refetch pågår
 * - Støtte for paginering/infinite scroll ved å slå sammen nye resultater med gamle
 * - Støtte for placeholderdata mens data lastes og det ikke finnes cachet data
 *
 * @param options Objekt med options, se UseQueryOptions
 */
export function useQuery<TData, TArgs extends unknown[] = []>(options: UseQueryOptions<TData, TArgs>): LocalQueryResult<TData, TArgs> {
  const { queryKey, enabled = true, staleTime = 0, args = [] as unknown as TArgs } = options;

  const keyString = safeStableStringify([queryKey, args]);

  const cacheRef = useRef<Map<string, CacheEntry<TData>>>(new Map());
  const [, forceRender] = useState({});
  const [prevData, setPrevData] = useState<TData | undefined>(undefined);
  // Siste options lagres i en ref slik at startFetch er stabil og siste versjon av callbacks alltid brukes
  const optionsRef = useRef(options);

  useEffect(() => {
    optionsRef.current = options;
  });

  const getEntry = useCallback((): CacheEntry<TData> => {
    let entry = cacheRef.current.get(keyString);
    if (!entry) {
      entry = { state: { loading: false, isError: false } };
      cacheRef.current.set(keyString, entry);
    }
    return entry;
  }, [keyString]);

  const startFetch = useCallback(
    (manual = false, overrideArgs?: TArgs, mergeMode = false) => {
      if (!enabled && !manual) {
        return;
      }
      const { queryFn, staleTime: currentStaleTime = 0, args: currentArgs = [] as unknown as TArgs, merge: mergeFn } = optionsRef.current;
      const entry = getEntry();

      if (!manual && isFresh(entry, currentStaleTime)) {
        return;
      }

      // Dedupliser requests
      if (entry.promise) {
        return;
      }

      if (!manual && entry.state.errorAt !== undefined && Date.now() - entry.state.errorAt < currentStaleTime) {
        return; // Don't retry errors within staleTime window
      }

      const abort = new AbortController();
      entry.abort = abort;

      const usedArgs = overrideArgs ?? currentArgs;
      entry.state = {
        ...entry.state,
        loading: true,
        error: undefined,
        isError: false,
        errorAt: undefined,
      };
      forceRender({});

      // Håndterer feil fra queryFn og merge, men ikke feil kastet i onSuccess
      const handleError = (err: unknown): void => {
        if (abort.signal.aborted) {
          return;
        }
        entry.state = {
          ...entry.state,
          error: err,
          isError: true,
          errorAt: Date.now(),
          loading: false,
        };
        optionsRef.current.onError?.(err);
      };

      const p = queryFn(abort.signal, ...usedArgs)
        .then(data => {
          if (abort.signal.aborted) {
            // Ignorer avbrutte forespørsler
            return;
          }
          // Slå sammen data fra flere forespørsler
          let nextData: TData;
          try {
            nextData = mergeMode && mergeFn ? mergeFn(entry.state.data, data) : data;
          } catch (err) {
            handleError(err);
            return;
          }
          entry.state = {
            data: nextData,
            error: undefined,
            isError: false,
            updatedAt: Date.now(),
            loading: false,
          };
          setPrevData(nextData);
          optionsRef.current.onSuccess?.(data);
        }, handleError)
        .finally(() => {
          if (entry.promise === p) {
            entry.promise = undefined;
            forceRender({});
          }
        });

      entry.promise = p;
    },
    [getEntry, enabled]
  );

  useEffect(() => {
    startFetch();
    const entry = getEntry();
    // Avbryt forespørselen for denne nøkkelen når nøkkelen endres eller komponenten unmountes
    return (): void => {
      entry.abort?.abort();
      entry.promise = undefined;
      entry.state = { ...entry.state, loading: false };
    };
  }, [getEntry, startFetch]);

  const refetch = useCallback(() => startFetch(true), [startFetch]);
  const fetchNext = useCallback((nextArgs: TArgs) => startFetch(true, nextArgs, true), [startFetch]);

  const entry = getEntry();
  const { placeholderData, keepPreviousData = true } = options;
  let data = entry.state.loading && !keepPreviousData ? undefined : entry.state.data;
  // Placeholder vises kun mens det lastes og det ikke finnes cachet data
  if (data === undefined && entry.state.loading && placeholderData !== undefined) {
    data =
      typeof placeholderData === 'function'
        ? (placeholderData as (prev: TData | undefined, ctx: { queryKey: string | readonly unknown[]; args: TArgs }) => TData)(prevData, {
            queryKey,
            args,
          })
        : placeholderData;
  }
  const isStale = !isFresh(entry, staleTime);

  let status: LocalQueryResult<TData, TArgs>['status'] = 'idle';
  if (entry.state.loading) {
    status = 'loading';
  } else if (entry.state.isError) {
    status = 'error';
  } else if (entry.state.data !== undefined) {
    status = 'success';
  }

  return {
    data,
    error: entry.state.error,
    isLoading: entry.state.loading,
    isError: entry.state.isError,
    dataUpdatedAt: entry.state.updatedAt,
    isStale,
    refetch,
    status,
    fetchNext,
  };
}

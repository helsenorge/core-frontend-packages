import { type ReactElement, StrictMode } from 'react';

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { type UseQueryOptions, useQuery } from '../useQuery';

interface TestHarnessProps {
  options: UseQueryOptions<string, [string]>;
  nextArgs?: [string];
}

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
  reject: (reason?: unknown) => void;
}

const createDeferred = <T,>(): Deferred<T> => {
  let resolve!: (value: T) => void;
  let reject!: (reason?: unknown) => void;
  const promise = new Promise<T>((res, rej) => {
    resolve = res;
    reject = rej;
  });
  return { promise, resolve, reject };
};

const TestHarness = ({ options, nextArgs }: TestHarnessProps): ReactElement => {
  const query = useQuery(options);

  return (
    <>
      <span data-testid="status">{query.status}</span>
      <span data-testid="data">{query.data ?? ''}</span>
      <span data-testid="is-error">{String(query.isError)}</span>
      <span data-testid="data-updated-at">{query.dataUpdatedAt ?? ''}</span>
      <span data-testid="error">{query.error instanceof Error ? query.error.message : ''}</span>
      <button onClick={query.refetch}>{'Refetch'}</button>
      {nextArgs && <button onClick={() => query.fetchNext(nextArgs)}>{'Fetch next'}</button>}
    </>
  );
};

// Minimal type for Node sin process, siden pakken ikke har Node-typer
type RejectionLytter = (reason: unknown) => void;
interface NodeProcess {
  listeners: (event: 'unhandledRejection') => RejectionLytter[];
  removeAllListeners: (event: 'unhandledRejection') => void;
  on: (event: 'unhandledRejection', lytter: RejectionLytter) => void;
  off: (event: 'unhandledRejection', lytter: RejectionLytter) => void;
}

// Flusher ventende effekter og mikrotasks
const flush = async (): Promise<void> => {
  await act(async () => {
    await Promise.resolve();
  });
};

describe('Gitt at useQuery brukes', () => {
  it('Så hentes data automatisk og status blir success', async () => {
    const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => `resultat-${value}`);

    render(<TestHarness options={{ queryKey: ['auto'], queryFn, args: ['a'] }} />);

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('success'));
    expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it('Så kjøres ikke queryFn automatisk når enabled er false, men refetch virker', async () => {
    const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => `resultat-${value}`);

    render(<TestHarness options={{ queryKey: ['disabled'], queryFn, args: ['a'], enabled: false }} />);

    expect(screen.getByTestId('status')).toHaveTextContent('idle');
    expect(queryFn).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Refetch' }));

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('success'));
    expect(queryFn).toHaveBeenCalledTimes(1);
  });

  it('Så merges data når fetchNext brukes med merge-funksjon', async () => {
    const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => value);

    render(
      <TestHarness
        options={{
          queryKey: ['merge'],
          queryFn,
          args: ['a'],
          merge: (oldData, newData) => `${oldData ?? ''}${newData}`,
        }}
        nextArgs={['b']}
      />
    );

    await waitFor(() => expect(screen.getByTestId('data')).toHaveTextContent('a'));

    fireEvent.click(screen.getByRole('button', { name: 'Fetch next' }));

    await waitFor(() => expect(screen.getByTestId('data')).toHaveTextContent('ab'));
    expect(queryFn).toHaveBeenCalledTimes(2);
  });

  it('Så settes error-status og onError kalles ved feil', async () => {
    const onError = vi.fn();
    const queryFn = vi.fn(async () => Promise.reject(new Error('Feilet')));

    render(<TestHarness options={{ queryKey: ['error'], queryFn, args: ['a'], onError }} />);

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('error'));
    expect(screen.getByTestId('is-error')).toHaveTextContent('true');
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('Så dedupliseres refetch når request allerede pågår', async () => {
    const deferred = createDeferred<string>();
    const queryFn = vi.fn(async () => deferred.promise);
    const args: [string] = ['a'];
    render(<TestHarness options={{ queryKey: ['dedupe'], queryFn, args }} />);

    fireEvent.click(screen.getByRole('button', { name: 'Refetch' }));

    expect(queryFn).toHaveBeenCalledTimes(1);

    deferred.resolve('resultat-a');
    await flush();
    expect(screen.getByTestId('status')).toHaveTextContent('success');
  });

  it('Så brukes placeholderData-funksjon mens første request laster', async () => {
    const deferred = createDeferred<string>();
    const queryFn = vi.fn(async () => deferred.promise);

    render(
      <TestHarness
        options={{
          queryKey: ['placeholder'],
          queryFn,
          args: ['a'],
          placeholderData: (prev, ctx) => `${prev ?? 'placeholder'}-${String(ctx.queryKey)}`,
        }}
      />
    );

    expect(screen.getByTestId('status')).toHaveTextContent('loading');
    expect(screen.getByTestId('data')).toHaveTextContent('placeholder-placeholder');

    deferred.resolve('resultat-a');
    await waitFor(() => expect(screen.getByTestId('data')).toHaveTextContent('resultat-a'));
  });

  it('Så ignoreres sen resolve fra gammel request når queryKey er endret', async () => {
    const deferredA = createDeferred<string>();
    const onSuccess = vi.fn();
    const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => {
      if (value === 'a') {
        return deferredA.promise;
      }
      return 'resultat-b';
    });

    const { rerender } = render(<TestHarness options={{ queryKey: ['stale', 'a'], queryFn, args: ['a'], onSuccess }} />);
    rerender(<TestHarness options={{ queryKey: ['stale', 'b'], queryFn, args: ['b'], onSuccess }} />);

    await waitFor(() => expect(screen.getByTestId('data')).toHaveTextContent('resultat-b'));
    expect(onSuccess).toHaveBeenCalledTimes(1);
    expect(onSuccess).toHaveBeenLastCalledWith('resultat-b');

    deferredA.resolve('resultat-a');
    await waitFor(() => expect(screen.getByTestId('data')).toHaveTextContent('resultat-b'));
    expect(onSuccess).toHaveBeenCalledTimes(1);
  });

  it('Så ignoreres sen reject fra gammel request når queryKey er endret', async () => {
    const deferredA = createDeferred<string>();
    const onError = vi.fn();
    const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => {
      if (value === 'a') {
        return deferredA.promise;
      }
      return 'resultat-b';
    });

    const { rerender } = render(<TestHarness options={{ queryKey: ['stale-error', 'a'], queryFn, args: ['a'], onError }} />);
    rerender(<TestHarness options={{ queryKey: ['stale-error', 'b'], queryFn, args: ['b'], onError }} />);

    await waitFor(() => expect(screen.getByTestId('status')).toHaveTextContent('success'));

    deferredA.reject(new Error('For sen feil'));
    await waitFor(() => expect(screen.getByTestId('data')).toHaveTextContent('resultat-b'));
    expect(onError).not.toHaveBeenCalled();
  });

  describe('Gitt at callbacks endres mens en forespørsel pågår', () => {
    describe('Når forespørselen lykkes', () => {
      it('Så kalles siste onSuccess og ikke den gamle', async () => {
        const deferred = createDeferred<string>();
        const queryFn = vi.fn(async () => deferred.promise);
        const args: [string] = ['a'];
        const oldOnSuccess = vi.fn();
        const newOnSuccess = vi.fn();
        const { rerender } = render(<TestHarness options={{ queryKey: ['latest-success'], queryFn, args, onSuccess: oldOnSuccess }} />);

        rerender(<TestHarness options={{ queryKey: ['latest-success'], queryFn, args, onSuccess: newOnSuccess }} />);
        deferred.resolve('resultat-a');

        await waitFor(() => expect(newOnSuccess).toHaveBeenCalledWith('resultat-a'));
        expect(oldOnSuccess).not.toHaveBeenCalled();
        expect(queryFn).toHaveBeenCalledTimes(1);
      });
    });

    describe('Når forespørselen feiler', () => {
      it('Så kalles siste onError og ikke den gamle', async () => {
        const deferred = createDeferred<string>();
        const queryFn = vi.fn(async () => deferred.promise);
        const args: [string] = ['a'];
        const oldOnError = vi.fn();
        const newOnError = vi.fn();
        const { rerender } = render(<TestHarness options={{ queryKey: ['latest-error'], queryFn, args, onError: oldOnError }} />);

        rerender(<TestHarness options={{ queryKey: ['latest-error'], queryFn, args, onError: newOnError }} />);
        deferred.reject(new Error('Feilet'));

        await waitFor(() => expect(newOnError).toHaveBeenCalledTimes(1));
        expect(oldOnError).not.toHaveBeenCalled();
      });
    });
  });

  describe('Gitt at options, queryFn og args lages inline ved hver render', () => {
    describe('Når forespørselen er ferdig og effekter flushes flere ganger', () => {
      it('Så kalles queryFn kun én gang', async () => {
        const deferreds: Deferred<string>[] = [];
        const spy = vi.fn(async (value: string) => {
          const deferred = createDeferred<string>();
          deferreds.push(deferred);
          return deferred.promise.then(data => `${data}-${value}`);
        });
        const InlineHarness = (): ReactElement => {
          const query = useQuery({ queryKey: ['inline'], queryFn: (_signal: AbortSignal, value: string) => spy(value), args: ['a'] });
          return <span data-testid="status">{query.status}</span>;
        };

        render(<InlineHarness />);
        await flush();
        deferreds[0].resolve('resultat-a');
        await flush();
        await flush();
        await flush();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('status')).toHaveTextContent('success');
      });

      it('Så kalles queryFn kun én gang også uten args', async () => {
        const deferreds: Deferred<string>[] = [];
        const spy = vi.fn(async () => {
          const deferred = createDeferred<string>();
          deferreds.push(deferred);
          return deferred.promise;
        });
        const InlineHarness = (): ReactElement => {
          const query = useQuery({ queryKey: ['inline-uten-args'], queryFn: () => spy() });
          return <span data-testid="status">{query.status}</span>;
        };

        render(<InlineHarness />);
        await flush();
        deferreds[0].resolve('resultat');
        await flush();
        await flush();
        await flush();

        expect(spy).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('status')).toHaveTextContent('success');
      });
    });
  });

  describe('Gitt at hooken rendres i StrictMode med stabile options', () => {
    describe('Når forespørselen lykkes', () => {
      it('Så blir status success', async () => {
        const deferred = createDeferred<string>();
        const queryFn = vi.fn(async () => deferred.promise);
        const args: [string] = ['a'];

        render(
          <StrictMode>
            <TestHarness options={{ queryKey: ['strict'], queryFn, args }} />
          </StrictMode>
        );
        await flush();
        deferred.resolve('resultat-a');
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('success');
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
      });
    });
  });

  describe('Gitt at nøkkel endres fra A til B og tilbake til A mens A laster', () => {
    describe('Når forespørselen for A er ferdig', () => {
      it('Så blir status success med data for A', async () => {
        const deferreds: Record<string, Deferred<string>[]> = { a: [], b: [] };
        const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => {
          const deferred = createDeferred<string>();
          deferreds[value].push(deferred);
          return deferred.promise;
        });
        const argsA: [string] = ['a'];
        const argsB: [string] = ['b'];

        const { rerender } = render(<TestHarness options={{ queryKey: ['tilbake', 'a'], queryFn, args: argsA }} />);
        rerender(<TestHarness options={{ queryKey: ['tilbake', 'b'], queryFn, args: argsB }} />);
        rerender(<TestHarness options={{ queryKey: ['tilbake', 'a'], queryFn, args: argsA }} />);
        await flush();
        deferreds.a.forEach(deferred => deferred.resolve('resultat-a'));
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('success');
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
      });
    });
  });

  describe('Gitt at en forespørsel pågår', () => {
    const lagQueryFn = (): { queryFn: (signal: AbortSignal, value: string) => Promise<string>; signals: AbortSignal[] } => {
      const signals: AbortSignal[] = [];
      const queryFn = vi.fn(async (signal: AbortSignal) => {
        signals.push(signal);
        return createDeferred<string>().promise;
      });
      return { queryFn, signals };
    };

    describe('Når queryKey endres', () => {
      it('Så avbrytes signalet til den første forespørselen', async () => {
        const { queryFn, signals } = lagQueryFn();

        const { rerender } = render(<TestHarness options={{ queryKey: ['abort', 'a'], queryFn, args: ['a'] }} />);
        rerender(<TestHarness options={{ queryKey: ['abort', 'b'], queryFn, args: ['b'] }} />);
        await flush();

        expect(signals).toHaveLength(2);
        expect(signals[0].aborted).toBe(true);
        expect(signals[1].aborted).toBe(false);
      });
    });

    describe('Når komponenten unmountes', () => {
      it('Så avbrytes signalet til forespørselen', async () => {
        const { queryFn, signals } = lagQueryFn();

        const { unmount } = render(<TestHarness options={{ queryKey: ['abort-unmount'], queryFn, args: ['a'] }} />);
        await flush();
        unmount();

        expect(signals).toHaveLength(1);
        expect(signals[0].aborted).toBe(true);
      });
    });
  });

  describe('Gitt at onSuccess kaster en feil', () => {
    describe('Når forespørselen lykkes', () => {
      it('Så blir status success med data og onError kalles ikke', async () => {
        const deferred = createDeferred<string>();
        const queryFn = vi.fn(async () => deferred.promise);
        const args: [string] = ['a'];
        const onError = vi.fn();
        const onSuccess = vi.fn(() => {
          throw new Error('Feil i onSuccess');
        });

        // Feilen fra onSuccess skal ikke svelges, men havner som unhandled rejection. Den fanges her for å kunne verifiseres.
        const nodeProcess = (globalThis as unknown as { process: NodeProcess }).process;
        const vitestLyttere = nodeProcess.listeners('unhandledRejection');
        const uhandterteFeil: unknown[] = [];
        const lytter = (reason: unknown): void => {
          uhandterteFeil.push(reason);
        };
        nodeProcess.removeAllListeners('unhandledRejection');
        nodeProcess.on('unhandledRejection', lytter);

        try {
          render(<TestHarness options={{ queryKey: ['onsuccess-kaster'], queryFn, args, onSuccess, onError }} />);
          deferred.resolve('resultat-a');
          await flush();
        } finally {
          nodeProcess.off('unhandledRejection', lytter);
          vitestLyttere.forEach(l => nodeProcess.on('unhandledRejection', l));
        }

        expect(uhandterteFeil).toEqual([new Error('Feil i onSuccess')]);
        expect(onSuccess).toHaveBeenCalledTimes(1);
        expect(screen.getByTestId('status')).toHaveTextContent('success');
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
        expect(onError).not.toHaveBeenCalled();
      });
    });
  });

  describe('Gitt at placeholderData er satt', () => {
    describe('Når queryFn feiler', () => {
      it('Så er data undefined etter feilen', async () => {
        const deferred = createDeferred<string>();
        const queryFn = vi.fn(async () => deferred.promise);
        const args: [string] = ['a'];

        render(<TestHarness options={{ queryKey: ['placeholder-feil'], queryFn, args, placeholderData: 'placeholder' }} />);
        expect(screen.getByTestId('data')).toHaveTextContent('placeholder');

        deferred.reject(new Error('Feilet'));
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('error');
        expect(screen.getByTestId('data')).toBeEmptyDOMElement();
      });
    });

    describe('Når første vellykkede forespørsel er fetchNext', () => {
      it('Så får merge undefined som oldData og ikke placeholder', async () => {
        const deferred = createDeferred<string>();
        const queryFn = vi.fn(async () => deferred.promise);
        const args: [string] = ['a'];
        const merge = vi.fn((oldData: string | undefined, newData: string) => `${oldData ?? ''}${newData}`);

        render(
          <TestHarness
            options={{ queryKey: ['placeholder-merge'], queryFn, args, enabled: false, merge, placeholderData: 'placeholder' }}
            nextArgs={['b']}
          />
        );
        fireEvent.click(screen.getByRole('button', { name: 'Fetch next' }));
        deferred.resolve('b');
        await flush();

        expect(merge).toHaveBeenCalledTimes(1);
        expect(merge).toHaveBeenCalledWith(undefined, 'b');
        expect(screen.getByTestId('data')).toHaveTextContent('b');
      });
    });
  });

  describe('Gitt at data er hentet med suksess', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    describe('Når en refetch feiler senere', () => {
      it('Så er dataUpdatedAt fortsatt tidspunktet for suksessen', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(1_000);
        const deferreds: Deferred<string>[] = [];
        const queryFn = vi.fn(async () => {
          const deferred = createDeferred<string>();
          deferreds.push(deferred);
          return deferred.promise;
        });
        const args: [string] = ['a'];

        render(<TestHarness options={{ queryKey: ['updated-at'], queryFn, args }} />);
        deferreds[0].resolve('resultat-a');
        await flush();
        expect(screen.getByTestId('data-updated-at')).toHaveTextContent('1000');

        vi.setSystemTime(5_000);
        fireEvent.click(screen.getByRole('button', { name: 'Refetch' }));
        deferreds[1].reject(new Error('Feilet'));
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('error');
        expect(screen.getByTestId('data-updated-at')).toHaveTextContent('1000');
      });
    });
  });

  describe('Gitt at en nøkkel har feilet innenfor staleTime-vinduet', () => {
    describe('Når nøkkelen endres og deretter endres tilbake', () => {
      it('Så hentes ikke den feilede nøkkelen automatisk på nytt', async () => {
        const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => {
          if (value === 'a') {
            throw new Error('Feilet');
          }
          return `resultat-${value}`;
        });
        const argsA: [string] = ['a'];
        const argsB: [string] = ['b'];

        const { rerender } = render(<TestHarness options={{ queryKey: ['feil-vindu'], queryFn, args: argsA, staleTime: 10_000 }} />);
        await flush();
        expect(screen.getByTestId('status')).toHaveTextContent('error');

        rerender(<TestHarness options={{ queryKey: ['feil-vindu'], queryFn, args: argsB, staleTime: 10_000 }} />);
        await flush();
        rerender(<TestHarness options={{ queryKey: ['feil-vindu'], queryFn, args: argsA, staleTime: 10_000 }} />);
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('error');
        expect(queryFn.mock.calls.filter(([, value]) => value === 'a')).toHaveLength(1);
      });
    });
  });

  describe('Gitt at queryFn avviser med undefined', () => {
    describe('Når forespørselen er ferdig', () => {
      it('Så er status error og isError true', async () => {
        const queryFn = vi.fn(async () => Promise.reject(undefined));
        const args: [string] = ['a'];

        render(<TestHarness options={{ queryKey: ['falsy-feil'], queryFn, args }} />);
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('error');
        expect(screen.getByTestId('is-error')).toHaveTextContent('true');
      });
    });
  });

  describe('Gitt at keepPreviousData er false', () => {
    describe('Når refetch pågår', () => {
      it('Så er data undefined', async () => {
        const deferreds: Deferred<string>[] = [];
        const queryFn = vi.fn(async () => {
          const deferred = createDeferred<string>();
          deferreds.push(deferred);
          return deferred.promise;
        });
        const args: [string] = ['a'];

        render(<TestHarness options={{ queryKey: ['ikke-behold'], queryFn, args, keepPreviousData: false }} />);
        deferreds[0].resolve('resultat-a');
        await flush();
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');

        fireEvent.click(screen.getByRole('button', { name: 'Refetch' }));

        expect(screen.getByTestId('status')).toHaveTextContent('loading');
        expect(screen.getByTestId('data')).toBeEmptyDOMElement();
      });
    });
  });

  describe('Gitt at staleTime er satt og data er hentet', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    const byttAtilBtilA = async (tidFørRetur: number): Promise<ReturnType<typeof vi.fn>> => {
      vi.useFakeTimers();
      vi.setSystemTime(1_000);
      const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => `resultat-${value}`);
      const argsA: [string] = ['a'];
      const argsB: [string] = ['b'];

      const { rerender } = render(<TestHarness options={{ queryKey: ['stale-tid'], queryFn, args: argsA, staleTime: 10_000 }} />);
      await flush();
      rerender(<TestHarness options={{ queryKey: ['stale-tid'], queryFn, args: argsB, staleTime: 10_000 }} />);
      await flush();
      vi.advanceTimersByTime(tidFørRetur);
      rerender(<TestHarness options={{ queryKey: ['stale-tid'], queryFn, args: argsA, staleTime: 10_000 }} />);
      await flush();
      return queryFn;
    };

    describe('Når nøkkelen byttes fra A til B og tilbake til A før staleTime er utløpt', () => {
      it('Så starter returen til A ingen ny forespørsel', async () => {
        const queryFn = await byttAtilBtilA(9_999);

        expect(queryFn.mock.calls.filter(([, value]) => value === 'a')).toHaveLength(1);
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
      });
    });

    describe('Når nøkkelen byttes fra A til B og tilbake til A etter at staleTime er utløpt', () => {
      it('Så starter returen til A én ny forespørsel', async () => {
        const queryFn = await byttAtilBtilA(10_000);

        expect(queryFn.mock.calls.filter(([, value]) => value === 'a')).toHaveLength(2);
      });
    });
  });

  describe('Gitt at args inneholder en Date', () => {
    describe('Når komponenten rendres på nytt med en annen dato', () => {
      it('Så hentes data på nytt for den nye datoen', async () => {
        const queryFn = vi.fn(async (_signal: AbortSignal, dato: Date) => `resultat-${dato.toISOString()}`);
        const DatoHarness = ({ dato }: { dato: Date }): ReactElement => {
          const query = useQuery<string, [Date]>({ queryKey: ['dato'], queryFn, args: [dato] });
          return <span data-testid="data">{query.data ?? ''}</span>;
        };

        const { rerender } = render(<DatoHarness dato={new Date('2024-01-01T00:00:00.000Z')} />);
        await flush();
        rerender(<DatoHarness dato={new Date('2025-01-01T00:00:00.000Z')} />);
        await flush();

        expect(queryFn).toHaveBeenCalledTimes(2);
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-2025-01-01T00:00:00.000Z');
      });
    });
  });

  describe('Gitt at keepPreviousData er false og staleTime er satt', () => {
    describe('Når en refetch for A avbrytes av bytte til B og nøkkelen byttes tilbake til A', () => {
      it('Så er status success med første data for A', async () => {
        const deferreds: Record<string, Deferred<string>[]> = { a: [], b: [] };
        const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => {
          const deferred = createDeferred<string>();
          deferreds[value].push(deferred);
          return deferred.promise;
        });
        const argsA: [string] = ['a'];
        const argsB: [string] = ['b'];
        const options = { keepPreviousData: false, staleTime: 60_000, queryFn };

        const { rerender } = render(<TestHarness options={{ ...options, queryKey: ['avbrutt-refetch', 'a'], args: argsA }} />);
        deferreds.a[0].resolve('resultat-a');
        await flush();
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');

        fireEvent.click(screen.getByRole('button', { name: 'Refetch' }));
        rerender(<TestHarness options={{ ...options, queryKey: ['avbrutt-refetch', 'b'], args: argsB }} />);
        deferreds.b[0].resolve('resultat-b');
        await flush();
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-b');

        rerender(<TestHarness options={{ ...options, queryKey: ['avbrutt-refetch', 'a'], args: argsA }} />);
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('success');
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
      });
    });
  });

  describe('Gitt at keepPreviousData er false og merge er satt', () => {
    describe('Når fetchNext brukes etter at data er hentet', () => {
      it('Så får merge cachet data som oldData', async () => {
        const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => value);
        const args: [string] = ['a'];
        const merge = vi.fn((oldData: string | undefined, newData: string) => `${oldData ?? ''}${newData}`);

        render(
          <TestHarness options={{ queryKey: ['ikke-behold-merge'], queryFn, args, keepPreviousData: false, merge }} nextArgs={['b']} />
        );
        await flush();
        expect(screen.getByTestId('data')).toHaveTextContent('a');

        fireEvent.click(screen.getByRole('button', { name: 'Fetch next' }));
        await flush();

        expect(merge).toHaveBeenCalledWith('a', 'b');
        expect(screen.getByTestId('data')).toHaveTextContent('ab');
      });
    });
  });

  describe('Gitt at merge kaster en feil', () => {
    describe('Når fetchNext brukes', () => {
      it('Så blir status error med feilen fra merge og onError kalles én gang', async () => {
        const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => value);
        const args: [string] = ['a'];
        const onError = vi.fn();
        const mergeFeil = new Error('Feil i merge');
        const merge = vi.fn((): string => {
          throw mergeFeil;
        });

        render(<TestHarness options={{ queryKey: ['merge-kaster'], queryFn, args, merge, onError }} nextArgs={['b']} />);
        await flush();
        fireEvent.click(screen.getByRole('button', { name: 'Fetch next' }));
        await flush();

        expect(screen.getByTestId('status')).toHaveTextContent('error');
        expect(screen.getByTestId('error')).toHaveTextContent('Feil i merge');
        expect(onError).toHaveBeenCalledTimes(1);
        expect(onError).toHaveBeenCalledWith(mergeFeil);
      });
    });
  });

  describe('Gitt at data er hentet ved tidspunkt 0 med staleTime', () => {
    afterEach(() => {
      vi.useRealTimers();
    });

    describe('Når nøkkelen endres fra A til B og tilbake til A', () => {
      it('Så regnes data for A som ferske og hentes ikke på nytt', async () => {
        vi.useFakeTimers();
        vi.setSystemTime(0);
        const queryFn = vi.fn(async (_signal: AbortSignal, value: string) => `resultat-${value}`);
        const argsA: [string] = ['a'];
        const argsB: [string] = ['b'];

        const { rerender } = render(<TestHarness options={{ queryKey: ['tid-null'], queryFn, args: argsA, staleTime: 10_000 }} />);
        await flush();
        rerender(<TestHarness options={{ queryKey: ['tid-null'], queryFn, args: argsB, staleTime: 10_000 }} />);
        await flush();
        rerender(<TestHarness options={{ queryKey: ['tid-null'], queryFn, args: argsA, staleTime: 10_000 }} />);
        await flush();

        expect(queryFn.mock.calls.filter(([, value]) => value === 'a')).toHaveLength(1);
        expect(screen.getByTestId('data')).toHaveTextContent('resultat-a');
      });
    });
  });
});

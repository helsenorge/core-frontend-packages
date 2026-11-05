import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import useKeepPreviousData from '../useKeepPreviousData';

describe('Gitt at useKeepPreviousData brukes', () => {
  describe('Når data er definert', () => {
    it('Så returneres data', () => {
      const { result } = renderHook(() => useKeepPreviousData('a'));

      expect(result.current).toBe('a');
    });
  });

  describe('Når data blir undefined etter å ha vært definert', () => {
    it('Så returneres forrige data', () => {
      const { result, rerender } = renderHook(({ data }: { data: string | undefined }) => useKeepPreviousData(data), {
        initialProps: { data: 'a' as string | undefined },
      });

      rerender({ data: undefined });

      expect(result.current).toBe('a');
    });
  });

  describe('Når data endres flere ganger før den blir undefined', () => {
    it('Så returneres siste definerte data', () => {
      const { result, rerender } = renderHook(({ data }: { data: string | undefined }) => useKeepPreviousData(data), {
        initialProps: { data: 'a' as string | undefined },
      });

      rerender({ data: 'b' });
      rerender({ data: undefined });

      expect(result.current).toBe('b');
    });
  });

  describe('Når data aldri har vært definert', () => {
    it('Så returneres undefined', () => {
      const { result } = renderHook(() => useKeepPreviousData(undefined));

      expect(result.current).toBeUndefined();
    });
  });
});

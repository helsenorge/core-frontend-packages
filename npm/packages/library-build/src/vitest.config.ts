import react from '@vitejs/plugin-react';
import { type ViteUserConfigFn, coverageConfigDefaults, defineConfig } from 'vitest/config';

export const getConfig: ViteUserConfigFn = () => {
  return {
    plugins: [react()],
    resolve: {
      tsconfigPaths: true,
    },
    test: {
      include: ['src/**/__tests__/**/*.[jt]s?(x)', 'src/**/?(*.)+(spec|test).[jt]s?(x)'],
      globals: true,
      environment: 'jsdom',
      environmentOptions: {
        jsdom: {
          url: 'http://tjenester.helsenorge.utvikling',
        },
      },
      setupFiles: ['@helsenorge/library-build/setupTests.vite'],
      css: {
        modules: {
          classNameStrategy: 'non-scoped',
        },
      },
      coverage: {
        enabled: true,
        reporter: ['cobertura', 'lcov'],
        include: ['src/**/*.{ts,tsx}'],
        exclude: [
          ...coverageConfigDefaults.exclude,
          '**/__devonly__/**',
          '**/__mocks__/**',
          '**/mocks/**',
          '**/__data__/**',
          '**/*.stories.tsx',
        ],
      },
      reporters: ['default', 'junit'],
      outputFile: {
        junit: 'test-report.xml',
      },
      server: {
        deps: {
          inline: [/@helsenorge/, '@portabletext/react'],
        },
      },
      execArgv: ['--no-webstorage'],
      fsModuleCache: true,
    },
  };
};

export default defineConfig(env => getConfig(env));

// @ts-check

import js from '@eslint/js';
import eslintReact from '@eslint-react/eslint-plugin';
import { defineConfig, globalIgnores } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import importPlugin from 'eslint-plugin-import-x';
import jsxA11yX from 'eslint-plugin-jsx-a11y-x';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import testingLibrary from 'eslint-plugin-testing-library';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import jsxNoLiterals from './jsx-no-literals.js';
import rules from './rules.js';

export const defaultFiles = ['**/*.[jt]s?(x)'];
export const defaultIgnores = ['**/dist/**', '**/lib/**', '**/public/**', '**/build/**', '**/coverage/**', '!npm/packages/build/**'];
export const testFiles = ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'];

/** @type {Parameters<typeof defineConfig>[0]} */
export const configs = [
  {
    files: defaultFiles,
    extends: [eslintReact.configs.x, eslintReact.configs.jsx, eslintReact.configs.dom],
  },
  {
    files: defaultFiles,
    plugins: {
      'hn-eslint': {
        rules: {
          'jsx-no-literals': jsxNoLiterals,
        },
      },
    },
  },
  {
    files: defaultFiles,
    extends: [js.configs.recommended, tseslint.configs.recommended, reactRefresh.configs.vite],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    plugins: {
      'import-x': importPlugin,
    },
    rules: {
      ...rules,
    },
  },
  // Tests
  {
    files: testFiles,
    // https://github.com/testing-library/eslint-plugin-testing-library?tab=readme-ov-file#react
    ...testingLibrary.configs['flat/react'],
  },
  // Accessibility
  {
    files: defaultFiles,
    ignores: testFiles,
    ...jsxA11yX.configs.recommended,
  },
  // https://github.com/prettier/eslint-config-prettier
  eslintConfigPrettier,
  // https://www.npmjs.com/package/eslint-plugin-react-hooks
  reactHooks.configs.flat['recommended-latest'],
  eslintReact.configs['disable-conflict-eslint-plugin-react-hooks'],
];

export default defineConfig([...configs, globalIgnores(defaultIgnores)]);

// @ts-check

import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import eslintConfigPrettier from 'eslint-config-prettier/flat';
import importPlugin from 'eslint-plugin-import-x';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactPlugin from 'eslint-plugin-react';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import testingLibrary from 'eslint-plugin-testing-library';
import globals from 'globals';
import tseslint from 'typescript-eslint';

import rules from './rules.js';

export const defaultFiles = ['**/*.[jt]s?(x)'];
export const defaultIgnores = ['**/dist/**', '**/lib/**', '**/public/**', '**/build/**', '**/coverage/**', '!npm/packages/build/**'];
export const testFiles = ['**/__tests__/**/*.[jt]s?(x)', '**/?(*.)+(spec|test).[jt]s?(x)'];

export const configs = [
  {
    files: defaultFiles,
    settings: {
      react: {
        // Must be an explicit version to support esling-plugin-react
        // Any 19.x value is equivalent her. Only needs updating on a React major bump.
        version: '19.0.0',
      },
    },
    ...reactPlugin.configs.flat.recommended,
    ...reactPlugin.configs.flat['jsx-runtime'],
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
    // https://github.com/jsx-eslint/eslint-plugin-jsx-a11y?tab=readme-ov-file#usage---flat-config-eslintconfigjs
    ...jsxA11y.flatConfigs.recommended,
  },
  // https://github.com/prettier/eslint-config-prettier
  eslintConfigPrettier,
  // https://www.npmjs.com/package/eslint-plugin-react-hooks
  reactHooks.configs.flat['recommended-latest'],
];

export default defineConfig([...configs, globalIgnores(defaultIgnores)]);

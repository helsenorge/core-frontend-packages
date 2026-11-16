/** @type {import('eslint/config').Config['rules']} */
const rules = {
  // https://github.com/typescript-eslint/typescript-eslint/blob/main/packages/eslint-plugin/src/configs/recommended.ts
  '@typescript-eslint/explicit-function-return-type': 'warn',
  // https://github.com/eslint/eslint/blob/main/packages/js/src/configs/eslint-recommended.js
  'arrow-body-style': 'off',
  'no-console': 'error',
  'no-irregular-whitespace': ['error', { skipComments: true }],
  'prefer-arrow-callback': 'off',
  '@eslint-react/no-missing-component-display-name': 'warn',
  '@eslint-react/no-missing-context-display-name': 'warn',
  '@eslint-react/dom-no-dangerously-set-innerhtml': 'error',
  '@eslint-react/no-create-ref': 'warn',
  '@eslint-react/jsx-no-key-after-spread': 'warn',
  '@eslint-react/no-access-state-in-setstate': 'warn',
  'hn-eslint/jsx-no-literals': 'error',
  'import-x/no-duplicates': ['error', { 'prefer-inline': true, considerQueryString: true }],
  'import-x/order': [
    'warn',
    {
      groups: ['builtin', 'external', 'type', 'internal', ['parent', 'sibling'], 'index'],
      pathGroups: [
        {
          pattern: 'react',
          group: 'external',
          position: 'before',
        },
        {
          pattern: 'HNResources',
          group: 'external',
          position: 'after',
        },
        {
          pattern: 'HNEntities/**',
          group: 'external',
          position: 'after',
        },
        {
          pattern: 'types/**',
          group: 'type',
        },
        {
          pattern: '../types/**',
          group: 'type',
        },
        {
          pattern: '../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../../../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../../../../../../types/**',
          group: 'type',
        },
        {
          pattern: '../../../../../../../../../../types/**',
          group: 'type',
        },
        {
          pattern: '@helsenorge/designsystem-react/**',
          group: 'internal',
          position: 'before',
        },
        {
          pattern: '@helsenorge/**',
          group: 'internal',
          position: 'before',
        },
        {
          pattern: './*.scss',
          group: 'sibling',
          position: 'after',
        },
        {
          pattern: './*.css',
          group: 'sibling',
          position: 'after',
        },
      ],
      pathGroupsExcludedImportTypes: ['react'],
      'newlines-between': 'always',
      alphabetize: {
        order: 'asc',
        caseInsensitive: true,
      },
    },
  ],
  // https://typescript-eslint.io/rules/no-import-type-side-effects/
  '@typescript-eslint/no-import-type-side-effects': 'error',
  // https://typescript-eslint.io/rules/consistent-type-imports/
  '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
};

export default rules;

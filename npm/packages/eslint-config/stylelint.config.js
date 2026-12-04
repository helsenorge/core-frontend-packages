import { fileURLToPath } from 'node:url';

/** @helsenorge/designsystem-react er en valgfri peer dependency. Uten den kan vi ikke validere custom properties mot design-tokens. */
const getTokensDir = () => {
  try {
    return fileURLToPath(new URL('.', import.meta.resolve('@helsenorge/designsystem-react/scss/supernova/styles/colors.css')));
  } catch {
    return undefined;
  }
};

const tokensDir = getTokensDir();

/** @type {import('stylelint').Config} */
export default {
  extends: 'stylelint-config-standard-scss',
  ...(tokensDir && { referenceFiles: `${tokensDir}*.css` }),
  rules: {
    'no-unknown-custom-properties': tokensDir ? [true, { severity: 'error' }] : null,
    'selector-class-pattern': null,
    'function-name-case': [
      'lower',
      {
        ignoreFunctions: ['getSpacer'],
      },
    ],
    'unit-no-unknown': [
      true,
      {
        ignoreUnits: ['4xs', '3xs', '2xs', 'xs', 's', 'm', 'l', 'xl', '2xl', '3xl', '4xl', '5xl', '6xl'],
      },
    ],
  },
};

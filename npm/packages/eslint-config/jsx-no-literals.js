/** @type {import('eslint').Rule.RuleModule} */
const jsxNoLiterals = {
  meta: {
    type: /** @type {'problem'} */ ('problem'),
    docs: {
      description: 'Disallow unwrapped string literals in JSX text',
    },
    schema: [],
    messages: {
      literalNotInJSXExpression: 'Missing JSX expression container around literal string: "{{text}}"',
    },
  },
  // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
  create(context) {
    const listeners = /** @type {unknown} */ ({
      /** @param {{ type: string, value: string }} node */
      // eslint-disable-next-line @typescript-eslint/explicit-function-return-type
      JSXText(node) {
        const text = node.value.trim();
        if (text) {
          context.report({
            node,
            messageId: 'literalNotInJSXExpression',
            data: { text },
          });
        }
      },
    });
    return /** @type {import('eslint').Rule.RuleListener} */ (listeners);
  },
};

export default jsxNoLiterals;

// ESLint 9 flat config: the same rules as the old .eslintrc.cjs (which
// ESLint 9 no longer reads), for TypeScript, React and React hooks, with
// Prettier owning formatting.
const js = require('@eslint/js');
const tsPlugin = require('@typescript-eslint/eslint-plugin');
const react = require('eslint-plugin-react');
const reactHooks = require('eslint-plugin-react-hooks');
const prettier = require('eslint-config-prettier');
const globals = require('globals');

module.exports = [
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/.expo/**',
      '**/web-build/**',
      '**/android/**',
      '**/ios/**',
      // Like the old `eslint . --ext .ts,.tsx`: only TypeScript is linted.
      '**/*.{js,cjs,mjs}',
      'e2e/**/playwright-report/**',
    ],
  },
  js.configs.recommended,
  ...tsPlugin.configs['flat/recommended'],
  react.configs.flat.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    languageOptions: {
      ecmaVersion: 2020,
      sourceType: 'module',
      parserOptions: { ecmaFeatures: { jsx: true } },
      globals: { ...globals.es2020, ...globals.node },
    },
    settings: { react: { version: 'detect' } },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
      'react/react-in-jsx-scope': 'off',
      'react/prop-types': 'off',
    },
  },
  {
    // @react-three/fiber's JSX intrinsics (mesh, boxGeometry, ambientLight,
    // ...) are Three.js object props, not DOM/React Native ones;
    // eslint-plugin-react's no-unknown-property rule flags every one.
    files: ['packages/three-model/src/**/*.tsx'],
    rules: { 'react/no-unknown-property': 'off' },
  },
  prettier,
];

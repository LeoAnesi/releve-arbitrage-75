import js from '@eslint/js';
import comments from '@eslint-community/eslint-plugin-eslint-comments/configs';
import stylistic from '@stylistic/eslint-plugin';
import angular from 'angular-eslint';
import { defineConfig, globalIgnores } from 'eslint/config';
import importX from 'eslint-plugin-import-x';
import prettier from 'eslint-plugin-prettier/recommended';
import unicorn from 'eslint-plugin-unicorn';
import unusedImports from 'eslint-plugin-unused-imports';
import globals from 'globals';
import ts from 'typescript-eslint';

/** Règles communes au TypeScript et aux scripts Node. */
const reglesCommunes = {
  'import-x/no-extraneous-dependencies': 'error',
  'import-x/order': [
    'error',
    {
      groups: [['external', 'builtin'], 'internal', ['parent', 'sibling', 'index']],
      alphabetize: { order: 'asc', caseInsensitive: false },
      'newlines-between': 'always',
    },
  ],
  'sort-imports': ['error', { ignoreCase: true, ignoreDeclarationSort: true }],
  'unused-imports/no-unused-imports': 'error',
  '@eslint-community/eslint-comments/no-unused-disable': 'error',
  '@eslint-community/eslint-comments/no-unlimited-disable': 'error',
  '@stylistic/padding-line-between-statements': [
    'error',
    { blankLine: 'always', prev: '*', next: 'return' },
  ],
  '@stylistic/spaced-comment': ['error', 'always', { markers: ['/'] }],
  'unicorn/filename-case': ['error', { case: 'kebabCase' }],
  complexity: ['error', { max: 8, variant: 'modified' }],
  'max-depth': ['error', 3],
  'max-lines': ['error', { max: 200, skipComments: true, skipBlankLines: true }],
  eqeqeq: ['error', 'always', { null: 'ignore' }],
  'guard-for-in': 'error',
  'no-bitwise': 'error',
  'no-caller': 'error',
  'no-eval': 'error',
  'no-labels': 'error',
  'no-new': 'error',
  'no-new-wrappers': 'error',
  'no-var': 'error',
  'object-shorthand': ['error', 'always', { avoidExplicitReturnArrows: true }],
  'prefer-const': 'error',
  radix: 'error',
};

export default defineConfig([
  globalIgnores([
    'dist/',
    'release/',
    'coverage/',
    'reports/',
    '.angular/',
    '.stryker-tmp/',
    // Outillage des agents, déployé par `apm install`.
    'apm_modules/',
    '.agents/',
    '.claude/',
  ]),
  {
    files: ['**/*.{ts,mts,mjs}'],
    extends: [js.configs.recommended, comments.recommended],
    plugins: {
      'import-x': importX,
      'unused-imports': unusedImports,
      '@stylistic': stylistic,
      unicorn,
    },
    languageOptions: { ecmaVersion: 'latest', sourceType: 'module' },
    rules: reglesCommunes,
  },
  {
    files: ['**/*.{ts,mts}'],
    extends: [ts.configs.recommended],
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-non-null-assertion': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { args: 'none', ignoreRestSiblings: true }],
      '@typescript-eslint/unified-signatures': 'error',
    },
  },
  // Une promesse oubliée perd son erreur sans rien dire : ces règles ont besoin des types.
  {
    files: ['electron/**/*.ts', 'shared/**/*.ts', 'src/**/*.ts'],
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/no-floating-promises': 'error',
      '@typescript-eslint/no-misused-promises': 'error',
    },
  },
  {
    files: ['src/**/*.ts'],
    extends: [angular.configs.tsRecommended],
    processor: angular.processInlineTemplates,
    languageOptions: { globals: globals.browser },
    rules: {
      '@angular-eslint/component-selector': [
        'error',
        { type: 'element', prefix: 'app', style: 'kebab-case' },
      ],
      '@angular-eslint/directive-selector': [
        'error',
        { type: 'attribute', prefix: 'app', style: 'camelCase' },
      ],
      '@angular-eslint/prefer-on-push-component-change-detection': 'off',
      'no-console': ['error', { allow: ['warn', 'error'] }],
    },
  },
  {
    files: ['**/*.mjs'],
    languageOptions: { globals: globals.node },
  },
  // Les fonctions passées à `page.evaluate` s'exécutent dans la page.
  {
    files: ['tests/e2e.mjs'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['src/app/**/*.html'],
    extends: [angular.configs.templateRecommended, angular.configs.templateAccessibility],
  },
  prettier,
  // Gabarits extraits des composants : déjà vérifiés avec leur fichier .ts.
  {
    files: ['**/*.ts/*.html'],
    rules: { 'prettier/prettier': 'off' },
  },
]);

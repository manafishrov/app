import { defineConfig } from 'oxlint';

export default defineConfig({
  ignorePatterns: [
    'dist',
    'node_modules',
    'bun.lock',
    '**/*.tsbuildinfo',
    '**/autoImports.d.ts',
    '**/paraglide/**',
    '**/*.gen.ts',
  ],
  env: {
    browser: true,
    es2022: true,
  },
  plugins: ['eslint', 'typescript', 'unicorn', 'oxc'],
  categories: {
    correctness: 'error',
    suspicious: 'error',
    perf: 'error',
    pedantic: 'error',
    style: 'warn',
    restriction: 'warn',
  },
  rules: {
    'sort-keys': 'off',
    'sort-imports': 'off',
    // Keep separate declarations when new category-enabled rules are introduced.
    'one-var': ['warn', 'never'],
    'no-debugger': 'error',
    'no-alert': 'error',
    'no-console': 'error',
    'no-eval': 'error',
    eqeqeq: ['error', 'always'],
    'typescript/no-explicit-any': 'error',
    'typescript/no-non-null-assertion': 'error',
    'typescript/consistent-type-imports': 'error',
    'typescript/consistent-type-definitions': ['error', 'type'],
    'typescript/prefer-readonly-parameter-types': 'off',
    'require-unicode-regexp': 'off',
    'typescript/strict-void-return': 'off',
    'typescript/no-unnecessary-type-parameters': 'off',
    'typescript/explicit-member-accessibility': 'off',
    'func-name-matching': 'off',
    'id-length': ['error', { exceptions: ['_', 'm'] }],
    'no-unused-vars': [
      'error',
      {
        vars: 'all',
        args: 'after-used',
        ignoreRestSiblings: true,
      },
    ],
    'oxc/bad-comparison-sequence': 'error',
    'oxc/bad-object-literal-comparison': 'error',
    'oxc/bad-replace-all-arg': 'error',
    'oxc/const-comparisons': 'error',
    'oxc/uninvoked-array-callback': 'error',
    'oxc/no-rest-spread-properties': 'off',
    'typescript/no-misused-spread': 'off',
    'no-magic-numbers': ['warn', { ignore: [0, 1] }],
    'no-ternary': 'off',
    'unicorn/no-null': 'off',
    'unicorn/filename-case': ['error', { case: 'camelCase' }],
    'func-style': [
      'error',
      'expression',
      {
        allowArrowFunctions: true,
      },
    ],
    'typescript/consistent-return': 'off',
    'typescript/promise-function-async': 'off',
    'no-useless-return': 'off',
    // Ark UI is @manafishrov/ui's dependency, not ours; import its primitives through the library.
    'no-restricted-imports': [
      'error',
      {
        patterns: [
          { regex: '^@ark-ui/', message: 'Import Ark UI primitives through @manafishrov/ui.' },
        ],
      },
    ],
  },
  overrides: [
    {
      // These modules intentionally export a value and type with the same name.
      // ESLint's rule rejects that legal pair; typeCheck still checks redeclarations.
      files: [
        'src/stores/configTypes.ts',
        'src/stores/overlayTypes.ts',
        'src/stores/modelAppearance.ts',
        'src/features/overlay/attitudeStyle.ts',
        'src/stores/rovConfig.ts',
        'src/input/directionVector.ts',
        'src/tauri/toast.ts',
        'src/lib/log.ts',
        'src/stores/updates.ts',
        'src/stores/sdFlash.ts',
        'src/features/settings/forms/camera/constants.ts',
      ],
      rules: {
        'no-redeclare': 'off',
      },
    },
    {
      files: ['*.{config}.ts'],
      env: {
        node: true,
      },
    },
    {
      files: ['**/*.tsx'],
      rules: {
        'unicorn/filename-case': [
          'error',
          {
            case: 'pascalCase',
          },
        ],
      },
    },
    {
      files: ['src/main.tsx'],
      rules: {
        'unicorn/filename-case': 'off',
      },
    },
    {
      files: ['src/routes/**/*.tsx'],
      rules: {
        'unicorn/filename-case': [
          'error',
          {
            case: 'kebabCase',
            ignore: ['^__root$', '^index$'],
          },
        ],
      },
    },
  ],
  options: {
    denyWarnings: true,
    typeAware: true,
    typeCheck: true,
  },
});

import { createConfigForNuxt } from '@nuxt/eslint-config/flat';
import prettierConfig from 'eslint-config-prettier';
import tailwind from 'eslint-plugin-tailwindcss';

// Prettier owns all formatting. eslint handles code quality only.
// eslint-config-prettier (appended LAST) disables any eslint rules that would
// conflict with Prettier. We intentionally do NOT use eslint-plugin-prettier —
// it diverged from standalone Prettier (missing vue/tailwind plugin transforms),
// so formatting is enforced via `prettier`/`format:check`, not through eslint.
export default createConfigForNuxt()
  .prepend({
    ignores: ['.agents/**'],
  })
  .append(tailwind.configs['flat/recommended'])
  .append({
    settings: {
      tailwindcss: {
        // Tailwind CSS 4 doesn't use traditional config file
        config: false,
      },
    },
    rules: {
      'vue/require-default-prop': 'off',
      'vue/no-multiple-template-root': 'off',
      'vue/multi-word-component-names': 'off',
      'vue/html-self-closing': [
        'warn',
        {
          html: {
            void: 'any',
            normal: 'always',
            component: 'always',
          },
          svg: 'always',
          math: 'always',
        },
      ],
      'tailwindcss/no-custom-classname': 'off',
      'no-console': ['warn', { allow: ['warn', 'error'] }],
      'import/order': [
        'warn',
        {
          groups: [
            'builtin',
            'external',
            'internal',
            ['parent', 'sibling', 'index'],
            'type',
          ],
          pathGroups: [
            { pattern: '#shared/**', group: 'internal', position: 'before' },
            { pattern: '@/**', group: 'internal', position: 'after' },
          ],
          'newlines-between': 'never',
          alphabetize: { order: 'asc', caseInsensitive: true },
        },
      ],
    },
  })
  .append({
    files: ['shared/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/*',
                '~/*',
                '~/app/*',
                '@/components/*',
                '@/composables/*',
                '@/utils/*',
              ],
              message:
                'shared/ must not import from app/ — dependency direction violation.',
            },
          ],
        },
      ],
    },
  })
  .append({
    files: ['app/**/*.{ts,vue}'],
    // shadcn CLI output imports `cn` explicitly; tests import the module under test.
    ignores: ['app/components/ui/**', '**/__tests__/**', '**/*.{test,spec}.ts'],
    rules: {
      '@typescript-eslint/no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@/utils',
                '@/utils/*',
                '~/utils',
                '~/utils/*',
                '@/composables',
                '@/composables/**',
                '~/composables',
                '~/composables/**',
              ],
              allowTypeImports: true,
              message:
                'app/utils and app/composables are auto-imported — drop the import (type-only imports are fine).',
            },
          ],
        },
      ],
    },
  })
  .append({
    files: ['app/**/*.{ts,vue}'],
    ignores: [
      '**/__tests__/**',
      '**/*.{test,spec}.ts',
      // Written before this rule. Remove each one when it moves to getColumns().
      'app/components/sales-organization/SalesOrganizationGrantPanel.vue',
      'app/components/sales-organization/SalesOrganizationReach.vue',
      String.raw`app/pages/customers/sales-organisations/\[id\].vue`,
    ],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          // Two or more column objects in one array: a column set written by
          // hand. One special column among generated ones is fine.
          selector:
            'ArrayExpression > ObjectExpression:has(> Property[key.name=/^(cell|accessorKey|accessorFn)$/]) ~ ObjectExpression:has(> Property[key.name=/^(cell|accessorKey|accessorFn)$/])',
          message:
            'Build the columns with getColumns() from useColumns, then add or override only the special one (docs/composables/useColumns.md).',
        },
      ],
    },
  })
  .append(prettierConfig);

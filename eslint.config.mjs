import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import prettierConfig from 'eslint-config-prettier';

export default tseslint.config(
  // Global ignores
  {
    // `.freebuff/` holds local tooling (the preview server), not app code.
    ignores: ['node_modules/', '.expo/', 'dist/', 'android/', 'ios/', '.freebuff/'],
  },

  // Base recommended rules
  js.configs.recommended,

  // TypeScript strict rules
  ...tseslint.configs.recommended,

  // Prettier compatibility (disables conflicting rules)
  prettierConfig,

  // Project-specific rules
  {
    rules: {
      '@typescript-eslint/no-unused-vars': [
        'warn',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_' },
      ],
      '@typescript-eslint/no-explicit-any': 'warn',
      '@typescript-eslint/consistent-type-imports': [
        'warn',
        { prefer: 'type-imports' },
      ],
    },
  },
);

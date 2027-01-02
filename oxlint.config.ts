import cloudflare from '@cloudflare/oxlint-config';
import { defineConfig } from 'oxlint';

export default defineConfig({
  extends: [cloudflare],
  env: cloudflare.env,
  ignorePatterns: [...cloudflare.ignorePatterns, '**/dist/**', '**/.next/**', '**/.exact/**', '**/next-env.d.ts'],
  rules: {
    // Braces on one-line guards only add lines.
    'eslint/curly': 'off',
    'eslint/complexity': ['error', 10],
    'eslint/max-depth': ['error', 3],
    'eslint/max-params': ['error', 4],
    'typescript/no-explicit-any': 'error',
    'typescript/no-non-null-assertion': 'error',
    'typescript/no-unnecessary-condition': 'error',
    'typescript/switch-exhaustiveness-check': 'error',
    'typescript/consistent-type-assertions': ['error', { assertionStyle: 'never' }],
  },
});

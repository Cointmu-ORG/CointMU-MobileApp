import fsd from '@feature-sliced/steiger-plugin';
import { defineConfig } from 'steiger';

export default defineConfig([
  ...fsd.configs.recommended,
  {
    rules: {
      // D-31: the architecture defines slices that have a single consumer by design in the MVP
      // (each feature, entities/account). Revisit once the slice set settles.
      'fsd/insignificant-slice': 'off',
    },
  },
  {
    // D-100: the pages layer outgrew Steiger's fixed 20-slice threshold (the rule has no option
    // to raise it), and slice groups would break the deep-import ESLint rule. Every page slice is
    // one screen or one flow; the other layers keep the 20-slice check.
    files: ['./src/pages/**'],
    rules: { 'fsd/excessive-slicing': 'off' },
  },
]);

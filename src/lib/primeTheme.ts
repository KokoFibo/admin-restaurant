import { definePreset } from '@primeuix/themes';
import Aura from '@primeuix/themes/aura';

/**
 * Tema PrimeVue edisi MIT yang mengikuti warna utama Dapora.
 * Mode gelap mengikuti atribut yang sama dengan tema aplikasi (html[data-theme="dark"]).
 */
export const DaporaPreset = definePreset(Aura, {
  semantic: {
    primary: {
      50: '#f1f7f3',
      100: '#dcece3',
      200: '#bddbc9',
      300: '#93c2a8',
      400: '#65a284',
      500: '#3d735b',
      600: '#2b5b47',
      700: '#23493a',
      800: '#1d3b30',
      900: '#183128',
      950: '#0c1a15',
    },
    colorScheme: {
      light: {
        primary: {
          color: '{primary.600}',
          inverseColor: '#ffffff',
          hoverColor: '{primary.700}',
          activeColor: '{primary.800}',
        },
      },
      dark: {
        primary: {
          color: '{primary.300}',
          inverseColor: '#171F1B',
          hoverColor: '{primary.200}',
          activeColor: '{primary.400}',
        },
      },
    },
  },
});

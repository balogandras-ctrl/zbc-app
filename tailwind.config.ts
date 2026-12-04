import type { Config } from 'tailwindcss';

// Design tokens of the ZBC app (same values as src/theme.ts, which is used where a colour is needed in JS).
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        navy: '#00294C', deep: '#031E32', panel: '#0B3159', line: '#29537A',
        gold: { DEFAULT: '#C5A15B', dark: '#A67F2E', active: '#C9A84C', deep: '#B88100' },
        ink: { 10: '#F7F7F7', 20: '#F2F2F2', 30: '#E6E6E6', 40: '#C7C7C7', 50: '#A6A6A6', 60: '#8A8A8A', black: '#1A1A1A' },
        danger: '#FB1818',
      },
      fontFamily: { sans: ['Inter', 'system-ui', 'sans-serif'] },
      borderRadius: { card: '24px' },
    },
  },
  plugins: [],
} satisfies Config;

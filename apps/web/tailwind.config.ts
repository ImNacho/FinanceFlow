import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-ui)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        // Las cifras de dinero usan la misma familia con dígitos tabulares (ver globals.css);
        // el código real (URLs, tokens) usa `font-code`.
        mono: ['var(--font-ui)', 'ui-sans-serif', 'system-ui', 'sans-serif'],
        code: ['ui-monospace', 'SFMono-Regular', 'Menlo', 'Consolas', 'monospace'],
      },
      colors: {
        // Lacre: rojo de sello, un tono más bajo (regla 14)
        brand: {
          50: '#fff1f3',
          100: '#ffe0e5',
          300: '#f7889b',
          400: '#ef5470',
          500: '#e0314f',
          600: '#c81e43',
          700: '#a3163a',
          800: '#7f1230',
          900: '#5c0d23',
        },
        obsidian: '#0b0b0d',
        graphite: '#131316',
        alabaster: '#f6f6f8',
      },
    },
  },
  plugins: [],
};

export default config;

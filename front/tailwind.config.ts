import type { Config } from 'tailwindcss';

// Paleta de Zuorden (Zuorden/frontend/tailwind.config.ts), solo en tema oscuro.
const config: Config = {
  content: ['./src/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    extend: {
      colors: {
        primary: {
          DEFAULT: 'rgb(var(--brand) / <alpha-value>)',
          light: 'rgb(var(--brand-light) / <alpha-value>)',
          dark: 'rgb(var(--brand-dark) / <alpha-value>)',
        },
        secondary: { DEFAULT: '#00B894', light: '#55EFC4', dark: '#00896D' },
        tertiary: { DEFAULT: '#FDCB6E', dark: '#E0A800' },
        neutral: {
          DEFAULT: 'rgb(var(--n-900) / <alpha-value>)',
          50: 'rgb(var(--n-50) / <alpha-value>)',
          100: 'rgb(var(--n-100) / <alpha-value>)',
          200: 'rgb(var(--n-200) / <alpha-value>)',
          300: 'rgb(var(--n-300) / <alpha-value>)',
          400: 'rgb(var(--n-400) / <alpha-value>)',
          500: 'rgb(var(--n-500) / <alpha-value>)',
          600: 'rgb(var(--n-600) / <alpha-value>)',
          700: 'rgb(var(--n-700) / <alpha-value>)',
          800: 'rgb(var(--n-800) / <alpha-value>)',
          900: 'rgb(var(--n-900) / <alpha-value>)',
        },
        surface: {
          DEFAULT: 'rgb(var(--surface) / <alpha-value>)',
          light: 'rgb(var(--surface-light) / <alpha-value>)',
          border: 'rgb(var(--surface-border) / <alpha-value>)',
        },
        strong: 'rgb(var(--border-strong) / <alpha-value>)',
        danger: '#E74C3C',
        success: '#00B894',
        warning: '#FDCB6E',
      },
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};

export default config;

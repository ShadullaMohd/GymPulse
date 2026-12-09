import type { Config } from 'tailwindcss';

const config: Config = {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      screens: {
        xs: '420px',
      },
      fontFamily: {
        sans: ['Inter', '-apple-system', 'BlinkMacSystemFont', 'Segoe UI', 'Roboto', 'sans-serif'],
        display: [
          '"Plus Jakarta Sans"',
          'Inter',
          '-apple-system',
          'BlinkMacSystemFont',
          'sans-serif',
        ],
      },
      colors: {
        canvas: 'var(--fl-canvas)',
        surface: {
          DEFAULT: 'var(--fl-surface)',
          subtle: 'var(--fl-surface-subtle)',
          hover: 'var(--fl-surface-hover)',
        },
        line: {
          DEFAULT: 'var(--fl-border)',
          subtle: 'var(--fl-border-subtle)',
        },
        ink: {
          DEFAULT: 'var(--fl-ink)',
          body: 'var(--fl-ink-body)',
          muted: 'var(--fl-ink-muted)',
          subtle: 'var(--fl-ink-subtle)',
        },
        brand: {
          DEFAULT: 'var(--fl-primary)',
          hover: 'var(--fl-primary-hover)',
          fg: 'var(--fl-primary-fg)',
          soft: 'var(--fl-primary-soft)',
          'soft-fg': 'var(--fl-primary-soft-fg)',
          'soft-border': 'var(--fl-primary-soft-border)',
          panel: 'var(--fl-brand-panel)',
        },
        accent: {
          DEFAULT: 'var(--fl-accent)',
          fg: 'var(--fl-accent-fg)',
        },
        indigoRoyal: 'var(--fl-indigo)',
        tone: {
          'success-fg': 'var(--fl-success-fg)',
          'success-bg': 'var(--fl-success-bg)',
          'success-border': 'var(--fl-success-border)',
          'warning-fg': 'var(--fl-warning-fg)',
          'warning-bg': 'var(--fl-warning-bg)',
          'warning-border': 'var(--fl-warning-border)',
          'danger-fg': 'var(--fl-danger-fg)',
          'danger-hover': 'var(--fl-danger-hover)',
          'danger-bg': 'var(--fl-danger-bg)',
          'danger-border': 'var(--fl-danger-border)',
          'neutral-fg': 'var(--fl-neutral-fg)',
          'neutral-bg': 'var(--fl-neutral-bg)',
          'neutral-border': 'var(--fl-neutral-border)',
        },
      },
    },
  },
  plugins: [],
};

export default config;

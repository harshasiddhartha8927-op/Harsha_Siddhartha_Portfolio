/** @type {import('tailwindcss').Config} */
export default {
  content: [
    "./index.html",
    "./src/**/*.{js,ts,jsx,tsx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        kanit: ['Kanit', 'sans-serif'],
      },
      colors: {
        canvas: 'rgb(var(--color-canvas) / <alpha-value>)',
        surface: 'rgb(var(--color-surface) / <alpha-value>)',
        'surface-raised': 'rgb(var(--color-surface-raised) / <alpha-value>)',
        'surface-high': 'rgb(var(--color-surface-high) / <alpha-value>)',
        champagne: 'rgb(var(--color-champagne) / <alpha-value>)',
        jade: 'rgb(var(--color-jade) / <alpha-value>)',
        ink: 'rgb(var(--color-canvas) / <alpha-value>)',
        muted: 'rgb(var(--color-muted) / <alpha-value>)',
        outline: 'rgb(var(--color-outline) / <alpha-value>)',
        'outline-light': 'rgb(var(--color-outline-light) / <alpha-value>)',
        'light-container': 'rgb(var(--color-light-container) / <alpha-value>)',
        'ink-muted': 'rgb(var(--color-ink-muted) / <alpha-value>)',
        error: 'rgb(var(--color-error) / <alpha-value>)',
        'error-ink': 'rgb(var(--color-muted) / <alpha-value>)',
      },
    },
  },
  plugins: [],
}

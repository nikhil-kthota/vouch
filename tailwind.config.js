/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    // Square corners everywhere: a deliberate design rule for this product.
    borderRadius: { none: '0', DEFAULT: '0', full: '9999px' },
    extend: {
      colors: {
        paper: '#F0FFF1',
        mist: '#C2F8CB',
        sage: '#B3E9C7',
        lilac: '#8367C7',
        grape: { DEFAULT: '#5603AD', dark: '#3F0280', ink: '#2A0157' },
        ink: '#120A1F',
        ok: { DEFAULT: '#1F6B45', bg: '#DDF7E5', line: '#9ED9B4' },
        warn: { DEFAULT: '#8A5300', bg: '#FFF2D9', line: '#F0CF8E' },
        stop: { DEFAULT: '#A1261D', bg: '#FCE6E3', line: '#EBA59E' },
      },
      fontFamily: {
        display: ['var(--font-display)'],
        sans: ['var(--font-body)'],
        mono: ['var(--font-mono)'],
      },
      letterSpacing: { label: '0.14em' },
      maxWidth: { page: '1240px' },
      keyframes: {
        scan: { '0%': { transform: 'translateY(-10%)' }, '100%': { transform: 'translateY(1100%)' } },
        marquee: { '0%': { transform: 'translateX(0)' }, '100%': { transform: 'translateX(-50%)' } },
        blink: { '0%,100%': { opacity: 1 }, '50%': { opacity: 0.25 } },
      },
      animation: {
        scan: 'scan 2.6s cubic-bezier(.6,0,.4,1) infinite alternate',
        marquee: 'marquee 40s linear infinite',
        blink: 'blink 1.4s ease-in-out infinite',
      },
    },
  },
  plugins: [],
};

import type { Config } from 'tailwindcss';

const config: Config = {
  content: ['./app/**/*.{ts,tsx}', './components/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        ink: {
          900: '#0f172a',
          700: '#334155',
          500: '#64748b',
          300: '#cbd5e1',
          100: '#f1f5f9',
        },
        brand: {
          700: '#1d4ed8',
          600: '#2563eb',
          500: '#3b82f6',
          100: '#dbeafe',
          50: '#eff6ff',
        },
      },
      boxShadow: {
        card: '0 1px 2px rgba(15,23,42,.04), 0 10px 30px -16px rgba(15,23,42,.16)',
        float: '0 16px 40px -18px rgba(37,99,235,.45)',
        sheet: '0 -12px 40px -20px rgba(15,23,42,.28)',
      },
      keyframes: {
        'fade-up': {
          from: { opacity: '0', transform: 'translateY(10px)' },
          to: { opacity: '1', transform: 'translateY(0)' },
        },
        shimmer: {
          '100%': { transform: 'translateX(100%)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .38s cubic-bezier(.22,.61,.36,1) both',
        shimmer: 'shimmer 1.4s infinite',
      },
    },
  },
  plugins: [],
};

export default config;

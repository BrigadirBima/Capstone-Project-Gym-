/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: {
    extend: {
      colors: {
        pink: {
          DEFAULT: '#EE2D84',
          50: '#FFF3F8',
          100: '#FDE6F0',
          300: '#FF8CC0',
          400: '#FF5FA6',
          500: '#EE2D84',
          600: '#D11E6E',
        },
        maroon: {
          950: '#1E0814',
          900: '#2E0E22',
          800: '#3B1229',
          700: '#4F1B37',
          600: '#6B2A4C',
        },
        blush: '#FAF5F8',
        mint: {
          50: '#EEF6F1',
          600: '#1F7A4D',
        },
      },
      fontFamily: {
        sans: ['Inter', 'system-ui', '-apple-system', 'Segoe UI', 'sans-serif'],
      },
      keyframes: {
        'fade-up': {
          '0%': { opacity: '0', transform: 'translateY(18px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        'fade-in': {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        'toast-in': {
          '0%': { opacity: '0', transform: 'translateY(12px) scale(.98)' },
          '100%': { opacity: '1', transform: 'translateY(0) scale(1)' },
        },
        'pop-in': {
          '0%': { opacity: '0', transform: 'scale(.96)' },
          '100%': { opacity: '1', transform: 'scale(1)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .8s cubic-bezier(.2,.7,.2,1) both',
        'toast-in': 'toast-in .35s cubic-bezier(.2,.7,.2,1) both',
        'fade-in': 'fade-in .6s ease both',
        'pop-in': 'pop-in .25s cubic-bezier(.2,.7,.2,1) both',
      },
    },
  },
  plugins: [],
}

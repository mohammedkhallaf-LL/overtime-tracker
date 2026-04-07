/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        surface: {
          0: '#0a0c10',
          1: '#12151c',
          2: '#1a1e2a',
          3: '#232838',
        },
        neon: {
          blue: '#3b82f6',
          cyan: '#22d3ee',
          green: '#34d399',
          red: '#f87171',
          amber: '#fbbf24',
          purple: '#a78bfa',
        },
        ink: {
          primary: '#e8eaf0',
          secondary: '#8b90a8',
          muted: '#555b75',
        }
      },
      fontFamily: {
        display: ['"Outfit"', 'sans-serif'],
        body: ['"Manrope"', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
      animation: {
        'fade-in': 'fadeIn 0.5s ease-out forwards',
        'slide-up': 'slideUp 0.5s ease-out forwards',
        'pulse-soft': 'pulseSoft 2s ease-in-out infinite',
      },
      keyframes: {
        fadeIn: {
          '0%': { opacity: '0' },
          '100%': { opacity: '1' },
        },
        slideUp: {
          '0%': { opacity: '0', transform: 'translateY(12px)' },
          '100%': { opacity: '1', transform: 'translateY(0)' },
        },
        pulseSoft: {
          '0%, 100%': { opacity: '1' },
          '50%': { opacity: '0.6' },
        },
      },
    },
  },
  plugins: [],
}

/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        canvas: '#F6F7F9',
        ink: '#0F172A',
        muted: '#64748B',
        brand: {
          DEFAULT: '#059669',
          50: '#ECFDF5',
          100: '#D1FAE5',
          600: '#047857',
          700: '#047857',
        },
        danger: {
          DEFAULT: '#E11D48',
          50: '#FFF1F2',
          600: '#BE123C',
        },
      },
      fontFamily: {
        sans: [
          '"Plus Jakarta Sans"',
          'system-ui',
          '-apple-system',
          '"PingFang SC"',
          '"Microsoft YaHei"',
          'sans-serif',
        ],
        mono: [
          '"IBM Plex Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'monospace',
        ],
      },
    },
  },
  plugins: [],
}

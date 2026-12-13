/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        display: ['Plus Jakarta Sans', 'system-ui', 'sans-serif'],
      },
      colors: {
        brand: {
          950: '#070D19',
          900: '#0B1528',
          800: '#132342',
          700: '#1D3563',
          600: '#2563EB',
          500: '#3B82F6',
          accent: '#06B6D4',
          emerald: '#10B981',
        },
      },
    },
  },
  plugins: [],
};

import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import purgecss from '@fullhuman/postcss-purgecss';

// Configured with relative base ('./') so GitHub Pages subpath hosting works seamlessly.
export default defineConfig(({ command }) => ({
  plugins: [react()],
  base: './',
  css: {
    postcss: {
      plugins:
        command === 'build'
          ? [
              purgecss({
                content: ['./index.html', './src/**/*.{js,jsx}'],
                defaultExtractor: (content) => content.match(/[\w-/:]+(?<!:)/g) || [],
                safelist: {
                  standard: [
                    'show',
                    'fade',
                    'collapse',
                    'collapsing',
                    'collapsed',
                    'active',
                    'disabled',
                    'modal-open',
                    'modal-backdrop',
                    'modal-static',
                    'is-invalid',
                    'is-valid',
                    'visually-hidden',
                  ],
                  deep: [
                    /^btn-/,
                    /^badge/,
                    /^text-bg-/,
                    /^alert-/,
                    /^bg-/,
                    /^border-/,
                    /^text-/,
                    /^spinner-/,
                    /^placeholder/,
                    /^accordion-/,
                    /^nav-/,
                    /^navbar-/,
                    /^table-/,
                    /^form-/,
                    /^input-/,
                    /^col-/,
                    /^row-cols-/,
                    /^modal-/,
                  ],
                },
              }),
            ]
          : [],
    },
  },
}));

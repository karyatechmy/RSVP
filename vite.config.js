import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Configured with relative base ('./') so GitHub Pages subpath hosting works seamlessly.
export default defineConfig({
  plugins: [react()],
  base: './',
});

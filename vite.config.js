import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync, readdirSync } from 'node:fs';

export default defineConfig({
  build: {
    rollupOptions: {
      input: ['index.html', ...readdirSync('shows', { recursive: true })
        .filter(file => file.endsWith('index.html'))
        .map(file => 'shows/' + file)],
    },
  },
  plugins: [
    react(),
    {
      name: 'ravello-color-scheme',
      transformIndexHtml(html) {
        const { colorScheme } = JSON.parse(readFileSync(new URL('./content/site.json', import.meta.url), 'utf8'));
        const scheme = /^[a-z0-9-]+$/.test(colorScheme ?? '') ? colorScheme : 'copper';
        return html.replace('<html ', `<html data-scheme="${scheme}" `);
      },
    },
  ],
});

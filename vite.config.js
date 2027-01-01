import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const showDetailMiddleware = (middlewares) => {
  const handler = (request, response, next) => {
    const pathname = request.url?.split('?')[0] || '';
    let filePath;
    if (pathname === '/shows/') {
      filePath = 'public/shows/index.html';
    } else {
      const match = pathname.match(/^\/shows\/([a-z0-9]+(?:-[a-z0-9]+)*\/)$/);
      if (match) filePath = `public${pathname}index.html`;
    }
    if (!filePath) {
      next();
      return;
    }

    try {
      const file = fileURLToPath(new URL(filePath, import.meta.url));
      response.setHeader('X-Ravello-Show-Middleware', 'true');
      response.statusCode = 200;
      response.setHeader('Content-Type', 'text/html; charset=utf-8');
      response.end(readFileSync(file));
    } catch {
      next();
    }
  };
  middlewares.stack.unshift({ route: '', handle: handler });
};

export default defineConfig({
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
    {
      name: 'ravello-show-details',
      configureServer(server) {
        showDetailMiddleware(server.middlewares);
      },
      configurePreviewServer(server) {
        showDetailMiddleware(server.middlewares);
      },
    },
  ],
});

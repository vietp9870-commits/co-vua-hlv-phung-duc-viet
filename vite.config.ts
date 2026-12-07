import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    host: true,
    port: 5173,
    watch: {
      ignored: [
        '**/co-vua-hlv-phung-duc-viet/**',
        '**/Steps file ChessBase/**',
        '**/*.pgn',
        '**/*.pdf',
        '**/*.cb*',
        '**/*.zip',
        '**/*.rar',
      ],
    },
    proxy: {
      '/api/chesscom': {
        target: 'https://api.chess.com/pub',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/chesscom/, ''),
        headers: {
          'User-Agent': 'ChessKidByCoachFungdvie/1.0 (https://chess.com)',
          Accept: 'application/json',
        },
      },
      '/api/lichess': {
        target: 'https://lichess.org/api',
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/api\/lichess/, ''),
        headers: {
          Accept: 'application/json',
        },
      },
    },
  },
});

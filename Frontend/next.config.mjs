import { fileURLToPath } from 'node:url';
import { WORKSPACE_ROUTES } from './src/utils/workspaceRoutes.js';

/** @type {import('next').NextConfig} */
const nextConfig = {
  // A protected account build must never reuse the direct localhost API bundle.
  distDir: process.env.NEXT_PUBLIC_API_BASE_URL === '/service' ? '.next-accounts' : '.next',
  turbopack: {
    root: fileURLToPath(new URL('.', import.meta.url)),
    rules: {
      '**/@react-three/fiber/dist/events-*.js': {
        loaders: ['./fiber-timer-loader.cjs'],
      },
    },
  },
  poweredByHeader: false,
  async headers() {
    return [{ source: '/:path*', headers: [
      { key: 'X-Content-Type-Options', value: 'nosniff' },
      { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
    ] }];
  },
  // Existing JSX workspace views are components, not Next.js Pages Router routes.
  pageExtensions: ['ts', 'tsx'],
  // Resolve old bookmarks before the dynamic workspace page is rendered or cached.
  async redirects() {
    return WORKSPACE_ROUTES.flatMap(({ aliases, path }) =>
      aliases.map(alias => ({
        source: '/workspace/' + alias,
        destination: path,
        permanent: false,
      }))
    );
  },
  // Carry forward the existing public Vite settings without exposing server secrets.
  env: {
    NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL || process.env.VITE_API_BASE_URL || 'http://127.0.0.1:9000',
    NEXT_PUBLIC_SUPABASE_URL: process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.VITE_SUPABASE_URL || '',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '',
  },
};
export default nextConfig;

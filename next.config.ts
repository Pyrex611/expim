import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  serverExternalPackages: ['better-sqlite3', 'pg'],
  outputFileTracingIncludes: {
    '/': ['./src/sql/**/*', './src/lib/db/*.sql'],
    '/api/**': ['./src/sql/**/*', './src/lib/db/*.sql'],
  },
};

export default nextConfig;
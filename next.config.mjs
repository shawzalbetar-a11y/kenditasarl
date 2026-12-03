import createNextIntlPlugin from 'next-intl/plugin';

const withNextIntl = createNextIntlPlugin();

const isMockStorageAllowed =
  process.env.NODE_ENV !== 'production' &&
  (process.env.MOCK_CLOUDINARY === '1' || process.env.MOCK_STORAGE === '1');

/** @type {import('next').NextConfig} */
const nextConfig = {
  ...(process.env.PHASE09A1_DIST_DIR ? { distDir: process.env.PHASE09A1_DIST_DIR } : {}),
  images: {
    remotePatterns: [
      {
        protocol: 'https',
        hostname: 'images.unsplash.com',
      },
      {
        protocol: 'https',
        hostname: 'res.cloudinary.com',
      },
      {
        protocol: 'https',
        hostname: 'via.placeholder.com',
      },
      ...(isMockStorageAllowed ? [
        {
          protocol: 'http',
          hostname: 'localhost',
          port: '3000',
          pathname: '/api/mock-storage/**',
        },
        {
          protocol: 'http',
          hostname: '127.0.0.1',
          port: '3000',
          pathname: '/api/mock-storage/**',
        },
      ] : [])
    ]
  }
};

export default withNextIntl(nextConfig);

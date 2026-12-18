/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  experimental: { cpus: 2 },
  outputFileTracingExcludes: { '/*': ['./data/**/*'] },
  transpilePackages: ['lunar-javascript'],
};

module.exports = nextConfig;

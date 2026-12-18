import type { MetadataRoute } from 'next';
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: '紫微研读 · 离线排盘',
    short_name: '紫微研读',
    lang: 'zh-CN',
    start_url: '/offline',
    scope: '/offline',
    display: 'standalone',
    background_color: '#123830',
    theme_color: '#123830',
    icons: [{ src: '/compass.svg', type: 'image/svg+xml', sizes: 'any' }],
  };
}

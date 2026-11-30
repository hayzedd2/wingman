import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Wingman',
    short_name: 'Wingman',
    description: 'A free, self-hostable AI companion for job applications.',
    permissions: ['sidePanel', 'storage', 'activeTab', 'scripting'],
    host_permissions: [
      'https://*/*',
      'http://*/*',
    ],
    action: {
      default_title: 'Open Wingman',
    },
    icons: {
      16: 'icon/16.png',
      32: 'icon/32.png',
      48: 'icon/48.png',
      128: 'icon/128.png',
    },
    minimum_chrome_version: '119',
  },
  vite: () => ({
    plugins: [tailwindcss()],
  }),
});

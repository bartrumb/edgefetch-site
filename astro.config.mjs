// @ts-check
import { defineConfig } from 'astro/config';
import { satteri } from '@astrojs/markdown-satteri';
import starlight from '@astrojs/starlight';
import { dataTokens, dataTokensInMdx } from './src/lib/data-tokens.mjs';

const repo = 'https://github.com/bartrumb/edgefetch';

// https://astro.build/config
export default defineConfig({
  site: 'https://edgefetch.dev',
  markdown: { processor: satteri({ mdastPlugins: [dataTokens] }) },
  vite: { plugins: [dataTokensInMdx] },
  // Pages that were merged into others. Keep these: the old addresses are linked from releases and search results.
  redirects: {
      '/deploy/one-click/': '/guides/deploy-hub/',
      '/deploy/roll-your-own/': '/reference/http-api/',
      '/adapters/agent/': '/adapters/write/',
      '/adapters/why-pure-data/': '/adapters/write/',
      '/reference/github-docs/': '/project/',
      '/registries/': '/site-owners/',
  },

  integrations: [
      starlight({
          title: 'EdgeFetch',
          description:
              'Reads web pages for AI agents and returns clean Markdown or JSON. Runs on your own machine as a command-line tool, an MCP server or a hub.',
          social: [{ icon: 'github', label: 'GitHub', href: repo }],
          logo: { src: './src/assets/edgefetch-raven-mark.png', alt: 'EdgeFetch' },
          favicon: '/favicon.png',
          customCss: ['./src/styles/theme.css'],
          components: {
              Head: './src/components/Head.astro',
              Hero: './src/components/Hero.astro',
          },
          head: [
              { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.googleapis.com' } },
              { tag: 'link', attrs: { rel: 'preconnect', href: 'https://fonts.gstatic.com', crossorigin: '' } },
              {
                  tag: 'link',
                  attrs: {
                      rel: 'stylesheet',
                      href: 'https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@400;500&family=Schibsted+Grotesk:wght@400;500;600;700;800&display=swap',
                  },
              },
              { tag: 'meta', attrs: { property: 'og:image', content: 'https://edgefetch.dev/og.png' } },
              { tag: 'meta', attrs: { name: 'twitter:card', content: 'summary_large_image' } },
              { tag: 'meta', attrs: { name: 'theme-color', content: '#101c2c' } },
          ],
          sidebar: [
              {
                  label: 'Start here',
                  items: [
                      { label: 'Quick start', slug: 'start/quick-start' },
                      { label: 'Install', slug: 'start/install' },
                      { label: 'Connect an MCP client', slug: 'start/mcp-clients' },
                  ],
              },
              {
                  label: 'Guides',
                  items: [
                      { label: 'Run a hub', slug: 'guides/deploy-hub' },
                      { label: 'Run nodes', slug: 'guides/workers' },
                      { label: 'Admin console', slug: 'guides/admin-console' },
                      { label: 'Home Assistant', slug: 'guides/home-assistant' },
                      { label: 'Verify a release', slug: 'guides/verify-release' },
                      { label: 'Troubleshooting', slug: 'guides/troubleshooting' },
                  ],
              },
              {
                  label: 'Adapters',
                  items: [
                      { label: 'Site adapters', slug: 'adapters' },
                      { label: 'Directory', slug: 'adapters/directory' },
                      { label: 'Write an adapter', slug: 'adapters/write' },
                      { label: 'Playground', slug: 'adapters/playground' },
                  ],
              },
              {
                  label: 'How it works',
                  items: [
                      { label: 'Architecture', slug: 'concepts/architecture' },
                      { label: 'Code architecture', slug: 'concepts/code-architecture' },
                      { label: 'robots.txt and politeness', slug: 'concepts/politeness' },
                      { label: 'Search', slug: 'concepts/search' },
                      { label: 'Security', slug: 'concepts/security' },
                  ],
              },
              {
                  label: 'Reference',
                  items: [
                      { label: 'MCP tools', slug: 'reference/tools' },
                      { label: 'HTTP API', slug: 'reference/http-api' },
                      { label: 'Keys and secrets', slug: 'reference/api-keys' },
                  ],
              },
              {
                  label: 'Project',
                  items: [
                      { label: 'For website owners', slug: 'site-owners' },
                      { label: 'Contributing', slug: 'contributing' },
                      { label: 'Status, license, contact', slug: 'project' },
                      { label: 'Sponsor on GitHub', link: 'https://github.com/sponsors/bartrumb', attrs: { target: '_blank', rel: 'noopener' } },
                      { label: 'Raven merch shop', link: 'https://merch.edgefetch.dev', attrs: { target: '_blank', rel: 'noopener' } },
                  ],
              },
          ],
      }),
	],
});
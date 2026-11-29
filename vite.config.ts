import { defineConfig, loadEnv, type PluginOption, type HtmlTagDescriptor } from 'vite';

/**
 * The entry (src/boot.ts) runs the one-time kallax.abpq.cc → kubik.abpq.cc
 * migration, then dynamically imports the app (src/main.ts). Preload the app
 * chunk, its static imports and their CSS from the HTML so they download in
 * parallel with the entry instead of after it.
 */
function preloadApp(): PluginOption {
  return {
    name: 'kubik-preload-app',
    apply: 'build',
    transformIndexHtml: {
      order: 'post',
      handler(_html, ctx) {
        const bundle = ctx.bundle;
        if (!bundle) return;
        const app = Object.values(bundle).find(c => c.type === 'chunk' && !!c.facadeModuleId?.replace(/\\/g, '/').endsWith('/src/main.ts'));
        if (!app || app.type !== 'chunk') return;
        const js = new Set<string>(), css = new Set<string>();
        const walk = (file: string) => {
          const c = bundle[file];
          if (!c || c.type !== 'chunk' || c.isEntry || js.has(file)) return;
          js.add(file);
          (c as { viteMetadata?: { importedCss: Set<string> } }).viteMetadata?.importedCss.forEach(f => css.add(f));
          c.imports.forEach(walk);
        };
        walk(app.fileName);
        const tags: HtmlTagDescriptor[] = [
          ...[...css].map(f => ({ tag: 'link', attrs: { rel: 'stylesheet', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
          ...[...js].map(f => ({ tag: 'link', attrs: { rel: 'modulepreload', crossorigin: true, href: `/${f}` }, injectTo: 'head' as const })),
        ];
        return tags;
      },
    },
  };
}

export default defineConfig(async ({ command, mode }) => {
  const plugins: PluginOption[] = [preloadApp()];
  // DEV ONLY: in-memory accounts API (dev/mock-api.ts) — `VITE_MOCK_API=1 npx vite`.
  // Imported dynamically so it is never loaded for `vite build`.
  const env = loadEnv(mode, '.', 'VITE_');
  if (command === 'serve' && env.VITE_MOCK_API === '1') {
    const { mockApi } = await import('./dev/mock-api.ts');
    const latency = env.VITE_MOCK_LATENCY ? Number(env.VITE_MOCK_LATENCY) : undefined;
    plugins.push(mockApi({ latency: Number.isFinite(latency) ? latency : undefined }));
  }
  return {
    plugins,
    build: { target: 'es2022', chunkSizeWarningLimit: 1500 },
  };
});

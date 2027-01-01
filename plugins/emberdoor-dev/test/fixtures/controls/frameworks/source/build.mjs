// Builds one page with React, Vue, Svelte and Angular, twice: `static/<name>.html` is rendered ahead of time and needs no
// script; `client/<name>/` is drawn by the framework in the browser. It is run by hand in a folder of its own that has the
// packages of BUILT.md, never by a test and never inside this repository.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { build } from 'esbuild';
import * as sfc from 'vue/compiler-sfc';
import { compile as compileSvelte } from 'svelte/compiler';

const BASE = 'input,button{min-height:44px;min-width:44px}button:disabled{opacity:.5}[aria-busy="true"]{opacity:.7}';
const page = (body, css = '', script = '') => `<!doctype html>\n<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Join</title><style>${BASE}</style>${css ? `<style>${css.trim()}</style>` : ''}</head>\n<body>${body}${script}</body></html>\n`;
const write = (file, text) => { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, text); };

function vuePlugin(ssr) {
  return { name: 'vue', setup(b) { b.onLoad({ filter: /\.vue$/ }, ({ path: file }) => {
    const { descriptor } = sfc.parse(fs.readFileSync(file, 'utf8'), { filename: file });
    const id = 'data-v-7ba5bd90';
    const script = sfc.compileScript(descriptor, { id, inlineTemplate: true, genDefaultAs: 'component', templateOptions: { ssr, ssrCssVars: [], scoped: true, id, compilerOptions: { scopeId: id } } });
    const css = descriptor.styles.map((s) => sfc.compileStyle({ source: s.content, id, scoped: true, filename: file }).code).join('\n');
    return { contents: `${script.content}\ncomponent.__scopeId = '${id}';\nexport default component;\nexport const css = ${JSON.stringify(css)};`, loader: 'js', resolveDir: process.cwd() };
  }); } };
}
const sveltePlugin = (generate) => ({ name: 'svelte', setup(b) { b.onLoad({ filter: /\.svelte$/ }, ({ path: file }) => {
  const r = compileSvelte(fs.readFileSync(file, 'utf8'), { filename: file, generate, css: 'external' });
  return { contents: `${r.js.code}\nexport const css = ${JSON.stringify(r.css?.code ?? '')};`, loader: 'js', resolveDir: process.cwd() };
}); } });

const COMMON = { bundle: true, format: 'esm', logLevel: 'error', define: { 'process.env.NODE_ENV': '"production"', __VUE_OPTIONS_API__: 'false', __VUE_PROD_DEVTOOLS__: 'false', __VUE_PROD_HYDRATION_MISMATCH_DETAILS__: 'false' } };
async function bundle(name, entry, { server, plugins = [] }) {
  const out = server ? `work/${name}.server.mjs` : `client/${name}/app.js`;
  await build({ ...COMMON, stdin: { contents: entry, resolveDir: process.cwd(), loader: 'jsx' }, outfile: out, plugins, jsx: 'automatic', minify: !server, platform: server ? 'node' : 'browser', ...(server ? { packages: 'external' } : { conditions: ['browser', 'production'] }) });
  return out;
}

const NAMES = {
  react: { server: "import { renderToString } from 'react-dom/server'; import { Join } from './Join.jsx'; export const html = renderToString(<Join />);", client: "import { createRoot } from 'react-dom/client'; import { Join } from './Join.jsx'; createRoot(document.getElementById('root')).render(<Join />);" },
  vue: { plugins: vuePlugin, server: "import { createSSRApp } from 'vue'; import { renderToString } from 'vue/server-renderer'; import Join, { css as c } from './Join.vue'; export const css = c; export const html = await renderToString(createSSRApp(Join));", client: "import { createApp } from 'vue'; import Join, { css } from './Join.vue'; document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css })); createApp(Join).mount('#root');" },
  svelte: { plugins: (ssr) => sveltePlugin(ssr ? 'server' : 'client'), server: "import { render } from 'svelte/server'; import Join, { css as c } from './Join.svelte'; export const css = c; export const html = render(Join).body;", client: "import { mount } from 'svelte'; import Join, { css } from './Join.svelte'; document.head.appendChild(Object.assign(document.createElement('style'), { textContent: css })); mount(Join, { target: document.getElementById('root') });" },
};
for (const [name, s] of Object.entries(NAMES)) {
  const plugins = (ssr) => (s.plugins ? [s.plugins(ssr)] : []);
  const out = await bundle(name, s.server, { server: true, plugins: plugins(true) });
  const { html, css } = await import(`./${out}`);
  const sheet = `work/${name}.server.css`; // React has its styles in a CSS module, which esbuild writes beside the script
  write(`static/${name}.html`, page(`<div id="root">${html}</div>`, css ?? (fs.existsSync(sheet) ? fs.readFileSync(sheet, 'utf8') : '')));
  await bundle(name, s.client, { server: false, plugins: plugins(false) });
  const own = `client/${name}/app.css`;
  write(`client/${name}/index.html`, page('<div id="root"></div>', fs.existsSync(own) ? fs.readFileSync(own, 'utf8') : '', '<script type="module" src="./app.js"></script>'));
}

// Angular: its own compiler (ahead of time, strict templates) and its own server renderer.
write('tsconfig.json', JSON.stringify({ compilerOptions: { target: 'ES2022', module: 'ES2022', moduleResolution: 'bundler', outDir: 'work/angular', rootDir: '.', strict: true, skipLibCheck: true, experimentalDecorators: true, lib: ['ES2022', 'DOM'], types: [] }, angularCompilerOptions: { strictTemplates: true }, files: ['join.component.ts'] }));
execFileSync(process.execPath, ['node_modules/@angular/compiler-cli/bundles/src/bin/ngc.js', '-p', 'tsconfig.json'], { stdio: 'inherit' });
// The packages of Angular are published half compiled: '@angular/compiler' finishes them when they are loaded.
write('work/angular.server.mjs', "import '@angular/compiler'; import { provideZonelessChangeDetection } from '@angular/core'; import { bootstrapApplication } from '@angular/platform-browser'; import { provideServerRendering, renderApplication } from '@angular/platform-server'; import { JoinComponent } from './angular/join.component.js'; const providers = [provideServerRendering(), provideZonelessChangeDetection()]; export const render = (document) => renderApplication((context) => bootstrapApplication(JoinComponent, { providers }, context), { document, url: 'http://localhost/', allowedHosts: ['localhost'] });");
const { render } = await import('./work/angular.server.mjs');
write('static/angular.html', await render(page('<app-join></app-join>')));
await bundle('angular', "import '@angular/compiler'; import { provideZonelessChangeDetection } from '@angular/core'; import { bootstrapApplication } from '@angular/platform-browser'; import { JoinComponent } from './work/angular/join.component.js'; bootstrapApplication(JoinComponent, { providers: [provideZonelessChangeDetection()] });", { server: false });
write('client/angular/index.html', page('<app-join></app-join>', '', '<script type="module" src="./app.js"></script>'));
console.log('built');

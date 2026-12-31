# How these pages were made

`react.html`, `vue.html`, `svelte.html` and `angular.html` are the output of real builds of 2026-12-31, not edited
afterwards. `plain.html` is written by hand. All five hold the same three mistakes: a placeholder used as the label, a
button that says "Submit", and a focus outline taken away in the style of the component.

The sources and the build script are in `source/`. No test runs them and nothing here installs a package. To make the
pages again, copy `source/` to an empty folder **outside this repository** and run there:

```bash
echo '{ "private": true, "type": "module" }' > package.json
npm install --ignore-scripts --save-exact --registry=https://registry.npmjs.org \
  esbuild@0.28.2 react@19.3.1 react-dom@19.3.1 vue@3.5.48 svelte@5.64.0 typescript@6.0.3 rxjs@7.8.2 \
  @angular/core@22.3.4 @angular/common@22.3.4 @angular/forms@22.3.4 @angular/platform-browser@22.3.4 \
  @angular/platform-server@22.3.4 @angular/compiler@22.3.4 @angular/compiler-cli@22.3.4
node build.mjs
```

`static/` then holds these four pages, rendered ahead of time by the server renderer of each framework. `client/` holds
the same page drawn by the framework in the browser. The client builds are not kept here, because they contain the code
of the frameworks. They were checked on the same day in Chrome with no window, at 390 and 1280 px, by
`check-controls.mjs client/<name>/index.html --root client/<name>`: the same three findings for each, and no other.

- The builds use esbuild and the compiler of each framework, not Next.js, Nuxt, SvelteKit or the Angular command line,
  which may change the markup further.
- Angular was compiled ahead of time by its own compiler and ran in development mode.
- The pages hold our own markup and the attributes and comments that the frameworks add. The packages are under the MIT
  licence, and rxjs and TypeScript under Apache-2.0, as their entries on the npm registry said on that day.

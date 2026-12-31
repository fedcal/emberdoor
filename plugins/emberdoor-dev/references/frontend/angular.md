# Angular only

Read this page when `lib/frontend-stack.mjs` prints `angular`. Nothing here holds for another stack.

## Accessibility

- **Route change.** Title: the `title` of a route with a custom `TitleStrategy` (SC 2.4.2). Focus: the new view's `<h1>`
  (SC 2.4.3). Announcement: `LiveAnnouncer` from `@angular/cdk/a11y` (SC 4.1.3).
- **Dialogs.** `cdkTrapFocus` or the CDK `FocusTrap`, with the focus given back on close.
- **`@if` and `*ngIf`** remove the element from the page. When it had the focus, place the focus in the same handler.
- **`@defer`** must not leave content out of reach of the keyboard. Check that its placeholder is announced.
- **Angular Material and the CDK** are not conformance: the contrast of a custom theme and the names you give are yours.
- `location.component` in a finding is the `.component.ts` or `.html` file.

- **Icons and images.** `<mat-icon>` inside a button needs an `aria-label` on the button. `NgOptimizedImage` needs `alt` like
  any image. `matTooltip` must stay while the pointer moves onto it and close with `Escape` (SC 1.4.13).
- **CDK drag and drop** needs move-up and move-down controls beside it (SC 2.5.7).
- CDK helpers: `FocusMonitor` tells keyboard from mouse focus (SC 2.4.7), `cdkMonitorSubtreeFocus` follows focus in a part,
  `InteractivityChecker` tells whether an element can take focus.

## Performance

- Read the version from the project: `node -p "require('./node_modules/@angular/core/package.json').version"`. Detect the
  builder in `angular.json` first: the application builder and the webpack one have different flags. Confirm a flag with
  `npx ng build --help` before you use it.
- **Bundle budgets** are in `angular.json`, at `architect.build.configurations.production.budgets`. Types: `initial`, `all`,
  `allScript`, `anyScript`, `bundle` with a `name`, `anyComponentStyle`, each with `maximumWarning` and `maximumError`. They
  weigh **uncompressed** output, so gate the compressed size as well. Read the project's own values first. For a new app:

  ```json
  "budgets": [
    { "type": "initial",           "maximumWarning": "450kB", "maximumError": "600kB" },
    { "type": "allScript",         "maximumWarning": "1mb",   "maximumError": "1.5mb" },
    { "type": "anyComponentStyle", "maximumWarning": "4kB",   "maximumError": "8kB"   }
  ]
  ```

- `ng build --configuration production` prints raw and estimated transfer sizes for each chunk, and exits non-zero over a
  `maximumError`: that table is evidence. The built files are in `dist/<project>/browser`.
- Images: `NgOptimizedImage`, with `priority` on the LCP image. Loading later: `@defer`. Fonts: see whether
  `optimization.fonts.inline` is on before you assume it.
- Hydration mismatches show as `NG05xx` errors in the console. `ngSkipHydration` is a permanent tax on that part of the tree.
  Prefer the HTTP transfer cache, incremental hydration and event replay where the version of the project has them.
- `@placeholder { minimum }` on a `@defer` block reserves its space. Exactly one image has `priority`.
- Zoneless: check that a click handler does not start a change detection of the whole tree. The fix belongs to
  `angular-engineer`.

## Where to look

- Handlers in a template: `(click)` on something that is no control. `static-scan.mjs` of `audit-accessibility` finds them,
  also in a host listener.
- `@angular/cdk` has its own version. Read it from the `package.json` of the project.

# Gulp static site template

A starter for static sites with Gulp 5, Handlebars layouts and partials, SCSS, and JavaScript.

## Getting started

```sh
nvm use
npm ci
npm run dev
```

The template uses Node.js 22. BrowserSync prints the local URL and rebuilds the affected output as you edit files in `src/`.

- Add a page as an HTML file in `src/` and give it `layout: default` in the YAML front matter.
- Put shared Handlebars markup in `src/layouts/` and `src/partials/`. Layouts use `{{> body }}` for the page content.
- Add CommonJS helpers in `src/helpers/` and shared YAML, JSON, or CommonJS data in `src/data/`.
- Start styles in `src/assets/scss/style.scss` and import JavaScript modules from `src/assets/js/app.js`.
- Put images and fonts in `src/assets/images/` and `src/assets/fonts/`.

## Build and checks

```sh
npm audit
npm run lint
npm run format:check
npm run build
npm test
```

The build writes the site to `dist/`. The smoke test checks the generated HTML and its CSS and JavaScript under a project subpath. GitHub Actions runs the same commands on Node.js 22 for pull requests and pushes to `main`. Use `npm run format` to apply Prettier locally.

## Publish to GitHub Pages

In the repository's **Settings → Pages**, select **Deploy from a branch**, then choose `gh-pages` and `/ (root)`. Run `npm run deploy` to build and publish to that branch. For a new repository, the first deploy creates the branch so you can select it in Settings.

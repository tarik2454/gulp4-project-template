import assert from 'node:assert/strict';
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { createPageRenderer } from '../render-html.mjs';

test('renders existing template conventions with isolated page bodies, helpers, and data', async (t) => {
  const source = await mkdtemp(join(tmpdir(), 'gulp-html-'));
  t.after(() => rm(source, { recursive: true, force: true }));

  await Promise.all(
    ['layouts', 'partials', 'helpers', 'data'].map((dir) =>
      mkdir(join(source, dir)),
    ),
  );
  const fixtures = {
    'layouts/default.html': '<head>{{> head }}</head><main>{{> body }}</main>',
    'layouts/wide.hbs': '<article>{{> body }}</article>',
    'partials/head.html': '<title>{{title}} &middot; {{site.name}}</title>',
    'helpers/upper.js': 'module.exports = (value) => value.toUpperCase();\n',
    'data/site.yml': 'name: Starter\n',
  };
  await Promise.all(
    Object.entries(fixtures).map(([file, text]) =>
      writeFile(join(source, file), text),
    ),
  );
  const render = await createPageRenderer(source);

  const homepage = render(
    join(source, 'index.html'),
    '---\ntitle: "<Home>"\n---\n<p>{{upper page}}</p>',
  );
  assert.match(homepage, /<title>&lt;Home&gt; &middot; Starter<\/title>/);
  assert.match(homepage, /<main><p>INDEX<\/p>\s*<\/main>/);

  const about = render(
    join(source, 'about.html'),
    '---\r\nlayout: wide\r\n---\r\n<p>{{page}}</p>',
  );
  assert.match(about, /^<article><p>about<\/p>\s*<\/article>$/);
  assert.doesNotMatch(about, /INDEX/);

  await writeFile(
    join(source, 'helpers/upper.js'),
    'module.exports = () => "UPDATED";\n',
  );
  const renderAfterEdit = await createPageRenderer(source);
  assert.match(
    renderAfterEdit(join(source, 'index.html'), '<p>{{upper page}}</p>'),
    /<p>UPDATED<\/p>/,
  );

  assert.throws(
    () => render(join(source, 'broken.html'), '---\nlayout: missing\n---\n'),
    /broken\.html: Unknown layout "missing"/,
  );
  assert.throws(
    () => render(join(source, 'broken.html'), '---\ntitle: Broken\n'),
    /broken\.html: Unclosed YAML front matter/,
  );
});

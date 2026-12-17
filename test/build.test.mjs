import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { test } from 'node:test';
import { parse } from 'parse5';

function findElement(node, tagName, attribute, value) {
  if (
    node.tagName === tagName &&
    node.attrs.some((attr) => attr.name === attribute && attr.value === value)
  ) {
    return node;
  }

  for (const child of node.childNodes ?? []) {
    const match = findElement(child, tagName, attribute, value);
    if (match) return match;
  }
}

test('the built page loads its CSS and JavaScript from a GitHub Pages project subpath', async (t) => {
  const prefix = '/example-project/';
  const publishedFiles = [
    ['', 'index.html', 'text/html'],
    ['assets/css/style.min.css', 'assets/css/style.min.css', 'text/css'],
    ['assets/js/app.js', 'assets/js/app.js', 'text/javascript'],
  ];
  const routes = new Map(
    await Promise.all(
      publishedFiles.map(async ([path, file, contentType]) => [
        `${prefix}${path}`,
        { body: await readFile(`dist/${file}`), contentType },
      ]),
    ),
  );
  const server = createServer((request, response) => {
    const file = routes.get(request.url);
    if (file) {
      response.writeHead(200, { 'content-type': file.contentType });
      response.end(file.body);
      return;
    }
    response.writeHead(404).end();
  });
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');

  const pageUrl = new URL(prefix, `http://127.0.0.1:${server.address().port}`);
  const response = await fetch(pageUrl);
  assert.equal(response.status, 200);
  const page = await response.text();
  assert.match(page, /^<!doctype html>/i);
  assert.doesNotMatch(page, /{{>\s*\w+/);
  const document = parse(page);

  for (const [tag, attribute, path] of [
    ['link', 'href', 'assets/css/style.min.css'],
    ['script', 'src', 'assets/js/app.js'],
  ]) {
    assert.ok(
      findElement(document, tag, attribute, path),
      `Expected a relative URL for ${path}`,
    );
    const asset = await fetch(new URL(path, pageUrl));
    assert.equal(asset.status, 200);
    assert.ok((await asset.arrayBuffer()).byteLength > 0);
  }
});

import { readFile, readdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
import {
  basename,
  dirname,
  extname,
  join,
  relative,
  resolve,
  sep,
} from 'node:path';
import Handlebars from 'handlebars';
import { parse } from 'yaml';

const require = createRequire(import.meta.url);
const templateExtensions = ['.html', '.hbs', '.handlebars'];

async function listFiles(directory, extensions) {
  try {
    const entries = await readdir(directory, {
      recursive: true,
      withFileTypes: true,
    });
    return entries
      .filter(
        (entry) => entry.isFile() && extensions.includes(extname(entry.name)),
      )
      .map((entry) => join(entry.parentPath, entry.name))
      .sort();
  } catch (error) {
    if (error.code === 'ENOENT') return [];
    throw error;
  }
}

function templateName(file) {
  return basename(file, extname(file));
}

async function loadData(file) {
  const extension = extname(file);
  if (extension === '.js') return require(file);
  const content = await readFile(file, 'utf8');
  return extension === '.json' ? JSON.parse(content) : parse(content);
}

function readPage(source) {
  const opening = /^---[ \t]*\r?\n/.exec(source);
  if (!opening) return { metadata: {}, body: source };

  const content = source.slice(opening[0].length);
  const closing = /^(?:---|\.\.\.)[ \t]*(?:\r?\n|$)/m.exec(content);
  if (!closing) throw new Error('Unclosed YAML front matter');

  const metadata = parse(content.slice(0, closing.index)) ?? {};
  if (typeof metadata !== 'object' || Array.isArray(metadata)) {
    throw new Error('YAML front matter must contain a mapping');
  }
  return { metadata, body: content.slice(closing.index + closing[0].length) };
}

export async function createPageRenderer(sourceDirectory) {
  const source = resolve(sourceDirectory);
  const handlebars = Handlebars.create();
  const [layoutFiles, partialFiles, helperFiles, dataFiles] = await Promise.all(
    [
      listFiles(join(source, 'layouts'), templateExtensions),
      listFiles(join(source, 'partials'), templateExtensions),
      listFiles(join(source, 'helpers'), ['.js']),
      listFiles(join(source, 'data'), ['.js', '.json', '.yml', '.yaml']),
    ],
  );

  for (const file of [
    ...helperFiles,
    ...dataFiles.filter((file) => extname(file) === '.js'),
  ]) {
    delete require.cache[require.resolve(file)];
  }
  for (const file of helperFiles) {
    handlebars.registerHelper(templateName(file), require(file));
  }
  for (const file of partialFiles) {
    handlebars.registerPartial(
      templateName(file),
      await readFile(file, 'utf8'),
    );
  }

  const layouts = new Map();
  for (const file of layoutFiles) {
    layouts.set(
      templateName(file),
      handlebars.compile(await readFile(file, 'utf8')),
    );
  }
  const data = Object.fromEntries(
    await Promise.all(
      dataFiles.map(async (file) => [templateName(file), await loadData(file)]),
    ),
  );

  return function renderPage(file, pageSource) {
    try {
      const { metadata, body } = readPage(pageSource);
      const layout = metadata.layout || 'default';
      const renderLayout = layouts.get(layout);
      if (!renderLayout) throw new Error(`Unknown layout "${layout}"`);

      const rootPath = relative(dirname(file), source).split(sep).join('/');
      return renderLayout(
        {
          ...data,
          ...metadata,
          page: templateName(file),
          layout,
          root: rootPath ? `${rootPath}/` : '',
        },
        { partials: { body: handlebars.compile(`${body}\n`) } },
      );
    } catch (error) {
      throw new Error(`${file}: ${error.message}`, { cause: error });
    }
  };
}

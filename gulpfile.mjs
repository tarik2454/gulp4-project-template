import { mkdir, rm, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';
import { Transform } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import autoprefixer from 'autoprefixer';
import browserSync from 'browser-sync';
import cssnano from 'cssnano';
import gulp from 'gulp';
import postcss from 'postcss';
import { compileAsync } from 'sass';
import sharp from 'sharp';
import { optimize } from 'svgo';
import webpack from 'webpack';
import { createPageRenderer } from './render-html.mjs';

const { src, dest, parallel, series, watch } = gulp;
const source = 'src';
const output = 'dist';
const styles = `${source}/assets/scss/style.scss`;
const scripts = `${source}/assets/js/app.js`;
const imageFiles = `${source}/assets/images/**/*`;
const fontFiles = `${source}/assets/fonts/**/*`;
const server = browserSync.create();

export function clean() {
  return rm(output, { recursive: true, force: true });
}

export async function html() {
  const renderPage = await createPageRenderer(source);

  return pipeline(
    src(`${source}/*.html`, { base: source }),
    new Transform({
      objectMode: true,
      transform(file, _encoding, done) {
        try {
          file.contents = Buffer.from(
            renderPage(file.path, file.contents.toString('utf8')),
          );
        } catch (error) {
          done(error);
          return;
        }
        done(null, file);
      },
    }),
    dest(output),
  );
}

async function compileStyles(development = false) {
  const { css, sourceMap } = await compileAsync(styles, {
    loadPaths: ['node_modules'],
    sourceMap: development,
    sourceMapIncludeSources: development,
  });
  const plugins = [autoprefixer()];
  if (!development) plugins.push(cssnano());

  const cssPath = join(output, 'assets/css/style.min.css');
  const result = await postcss(plugins).process(css, {
    from: styles,
    to: cssPath,
    map: development ? { prev: sourceMap, inline: true } : false,
  });

  await mkdir(join(output, 'assets/css'), { recursive: true });
  await writeFile(cssPath, result.css);
}

export function css() {
  return compileStyles();
}

function bundleScripts(development = false) {
  const compiler = webpack({
    mode: development ? 'development' : 'production',
    devtool: development ? 'source-map' : false,
    entry: resolve(scripts),
    output: {
      path: resolve(output, 'assets/js'),
      filename: 'app.js',
    },
    module: {
      rules: [
        {
          test: /\.js$/,
          include: resolve(source, 'assets/js'),
          use: {
            loader: 'babel-loader',
            options: { presets: ['@babel/preset-env'] },
          },
        },
      ],
    },
  });

  return new Promise((resolveBuild, rejectBuild) => {
    compiler.run((error, stats) => {
      compiler.close((closeError) => {
        if (error || closeError) {
          rejectBuild(error ?? closeError);
        } else if (stats.hasErrors()) {
          rejectBuild(
            new Error(
              stats.toString({ all: false, errors: true, errorDetails: true }),
            ),
          );
        } else {
          if (stats.hasWarnings())
            console.warn(stats.toString({ all: false, warnings: true }));
          resolveBuild();
        }
      });
    });
  });
}

export function js() {
  return bundleScripts();
}

const jpegOptions = { quality: 80, mozjpeg: true, progressive: true };
const rasterFormats = new Map([
  ['.jpg', { format: 'jpeg', options: jpegOptions }],
  ['.jpeg', { format: 'jpeg', options: jpegOptions }],
  ['.png', { format: 'png', options: { compressionLevel: 9 } }],
  ['.gif', { format: 'gif' }],
]);

async function optimizeImage(file) {
  if (file.isNull()) return;

  const extension = extname(file.path).toLowerCase();
  const raster = rasterFormats.get(extension);
  if (raster) {
    const optimized = await sharp(file.contents, { animated: true })
      .autoOrient()
      .toFormat(raster.format, raster.options)
      .toBuffer();
    if (optimized.length < file.contents.length) file.contents = optimized;
  } else if (extension === '.svg') {
    const { data } = optimize(file.contents.toString('utf8'), {
      path: file.path,
      plugins: [
        {
          name: 'preset-default',
          params: { overrides: { cleanupIds: false } },
        },
      ],
    });
    file.contents = Buffer.from(data);
  }
}

export function images() {
  return pipeline(
    src(imageFiles, { encoding: false }),
    new Transform({
      objectMode: true,
      transform(file, _encoding, done) {
        optimizeImage(file).then(() => done(null, file), done);
      },
    }),
    dest(`${output}/assets/images`),
  );
}

export function fonts() {
  return pipeline(
    src(fontFiles, { encoding: false }),
    dest(`${output}/assets/fonts`),
  );
}

function serve(done) {
  server.init(
    {
      server: output,
      open: false,
      notify: false,
      ui: false,
      listen: '127.0.0.1',
    },
    done,
  );
}

function reloadAfter(task) {
  return async function rebuild() {
    try {
      await task();
      server.reload();
    } catch (error) {
      console.error(error.message);
    }
  };
}

const devCss = () => compileStyles(true);
const devJs = () => bundleScripts(true);

function watchFiles(done) {
  watch(
    [`${source}/**/*.{html,hbs,handlebars}`, `${source}/{helpers,data}/**/*`],
    reloadAfter(html),
  );
  watch(`${source}/assets/scss/**/*.scss`, reloadAfter(devCss));
  watch(`${source}/assets/js/**/*.js`, reloadAfter(devJs));
  watch(imageFiles, reloadAfter(images));
  watch(fontFiles, reloadAfter(fonts));
  done();
}

export const build = series(clean, parallel(html, css, js, images, fonts));
export const dev = series(
  clean,
  parallel(html, devCss, devJs, images, fonts),
  serve,
  watchFiles,
);
export { dev as watch };
export default dev;

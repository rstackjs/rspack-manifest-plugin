const { dirname, join } = require('path');

const test = require('ava');
const DependencyExtractionWebpackPlugin = require('@wordpress/dependency-extraction-webpack-plugin');
const del = require('del');

const { compile, hashLiteral } = require('../helpers/unit');

const outputPath = join(__dirname, '../output/filter-map-sort');

test.after(() => del(outputPath));

test('keeps all files from initial chunks when filtering by isInitial', async (t) => {
  const config = {
    context: __dirname,
    entry: {
      nameless: '../fixtures/nameless.js',
    },
    output: {
      filename: `[name].${hashLiteral}.js`,
      path: join(outputPath, 'filter-chunks'),
    },
    plugins: [new DependencyExtractionWebpackPlugin({ outputFormat: 'json' })],
  };

  const { manifest, stats } = await compile(config, t, {
    filter(file) {
      return file.isInitial;
    },
  });

  t.deepEqual(manifest, {
    'nameless.js': `nameless.${stats.hash}.js`,
    'nameless.json': `nameless.${stats.hash}.asset.json`,
  });
});

test('map receives the prefixed file name and path after key hash removal', async (t) => {
  const config = {
    context: __dirname,
    entry: { 'main.0123456789abcdef': '../fixtures/file.js' },
    output: {
      filename: '[name].js',
      path: join(outputPath, 'map-files'),
    },
  };
  const { manifest } = await compile(config, t, {
    basePath: 'scripts',
    publicPath: '/assets',
    map(file, i) {
      t.is(file.name, 'scripts/main.js');
      t.is(file.path, '/assets/main.0123456789abcdef.js');
      file.name = i.toString();
      return file;
    },
  });

  t.deepEqual(manifest, {
    0: '/assets/main.0123456789abcdef.js',
  });
});

test('normalizes paths without mutating the mapped file', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: { path: join(outputPath, 'frozen-file') },
  };
  const { manifest } = await compile(config, t, {
    map(file) {
      return Object.freeze({
        ...file,
        name: 'scripts\\main.js',
        path: 'dist\\scripts\\main.js',
      });
    },
  });

  t.deepEqual(manifest, { 'scripts/main.js': 'dist/scripts/main.js' });
});

test('map subfolders', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: {
      filename: 'javascripts/main.js',
      path: join(outputPath, 'map-subfolders'),
    },
  };

  const { manifest } = await compile(config, t, {
    map(file) {
      file.name = join(dirname(file.path), file.name);
      return file;
    },
  });

  t.deepEqual(manifest, {
    'javascripts/main.js': 'javascripts/main.js',
  });
});

test('sort', async (t) => {
  const config = {
    context: __dirname,
    entry: {
      one: '../fixtures/file.js',
      two: '../fixtures/file-two.js',
    },
    output: {
      filename: '[name].js',
      path: join(outputPath, 'sort'),
    },
  };
  const { manifest } = await compile(config, t, {
    generate(seed, files) {
      return files.map((file) => file.name);
    },
    seed: [],
    sort(a) {
      // make sure one is the latest
      return a.name === 'one.js' ? 1 : -1;
    },
  });

  t.deepEqual(manifest, ['two.js', 'one.js']);
});

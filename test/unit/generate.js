const { join } = require('path');
const { promisify } = require('util');

const { rspack } = require('@rspack/core');
const test = require('ava');
const del = require('del');

const { RspackManifestPlugin } = require('../..');
const { compile } = require('../helpers/unit');
const { MockCopyPlugin } = require('../helpers/MockCopyPlugin');

const outputPath = join(__dirname, '../output/generate');

test.after(() => del(outputPath));

test('should generate custom manifest', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: {
      filename: '[name].js',
      path: join(outputPath, 'custom'),
    },
  };

  const { manifest, stats } = await compile(config, t, {
    generate(seed, files) {
      return files.reduce((man, file) => {
        man[file.name] = {
          file: file.path,
          hash: file.chunk.hash,
        };
        return man;
      }, seed);
    },
  });

  t.deepEqual(manifest, {
    'main.js': {
      file: 'main.js',
      hash: Array.from(stats.compilation.chunks)[0].hash,
    },
  });
});

test('should default to `seed`', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: {
      filename: '[name].js',
      path: join(outputPath, 'default-seed'),
    },
  };

  const { manifest } = await compile(config, t, {
    generate(seed) {
      t.deepEqual(seed, { key: 'value' });
      return seed;
    },
    seed: {
      key: 'value',
    },
  });

  t.deepEqual(manifest, {
    key: 'value',
  });
});

test('should output an array', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: {
      filename: '[name].js',
      path: join(outputPath, 'array'),
    },
  };

  const { manifest } = await compile(config, t, {
    generate(seed, files) {
      return seed.concat(
        files.map((file) => {
          return {
            file: file.path,
            name: file.name,
          };
        }),
      );
    },
    seed: [],
  });

  t.deepEqual(manifest, [
    {
      file: 'main.js',
      name: 'main.js',
    },
  ]);
});

test('passes chunk files, assets and source maps to generate in order', async (t) => {
  const config = {
    context: __dirname,
    entry: {
      one: '../fixtures/file.js',
      two: '../fixtures/file-two.js',
    },
    devtool: 'source-map',
    plugins: [new MockCopyPlugin()],
    output: { path: join(outputPath, 'file-order') },
  };
  const { manifest } = await compile(config, t, {
    generate: (_, files) => files.map((file) => file.path),
  });

  t.deepEqual(manifest, [
    'one.js',
    'two.js',
    'third.party.js',
    'one.js.map',
    'two.js.map',
  ]);
});

test('omits integrity for a source map named "constructor"', async (t) => {
  let sourceMap;
  const stats = await promisify(rspack)({
    mode: 'development',
    entry: require.resolve('../fixtures/file.js'),
    devtool: 'source-map',
    output: {
      path: join(outputPath, 'integrity'),
      sourceMapFilename: 'constructor',
    },
    plugins: [
      new RspackManifestPlugin({
        generate(seed, files) {
          sourceMap = files.find((file) => file.path === 'constructor');
          return seed;
        },
      }),
    ],
  });

  t.false(stats.hasErrors());
  t.is(sourceMap.integrity, undefined);
});

test('passes an asset shared by two chunks to generate only once', async (t) => {
  const config = {
    context: __dirname,
    entry: {
      one: '../fixtures/import_image.js',
      two: '../fixtures/import_image.js',
    },
    module: { rules: [{ test: /\.svg$/, type: 'asset/resource' }] },
    output: {
      assetModuleFilename: '[name][ext]',
      path: join(outputPath, 'shared-asset'),
    },
  };
  const { manifest } = await compile(config, t, {
    generate: (_, files) => files.map((file) => file.path),
  });

  t.is(manifest.filter((path) => path === 'manifest.svg').length, 1);
});

test('should generate manifest with "entrypoints" key', async (t) => {
  const config = {
    context: __dirname,
    entry: {
      one: '../fixtures/file.js',
      two: '../fixtures/file-two.js',
    },
    output: { path: join(outputPath, 'entrypoints-key') },
  };

  const { manifest } = await compile(config, t, {
    generate: (seed, files, entrypoints) => {
      const manifestFiles = files.reduce(
        (man, { name, path }) => Object.assign(man, { [name]: path }),
        seed,
      );
      return {
        entrypoints,
        files: manifestFiles,
      };
    },
  });

  t.deepEqual(manifest, {
    entrypoints: {
      one: ['one.js'],
      two: ['two.js'],
    },
    files: {
      'one.js': 'one.js',
      'two.js': 'two.js',
    },
  });
});

test('lists the shared runtime first for each entrypoint', async (t) => {
  const config = {
    context: __dirname,
    entry: {
      one: '../fixtures/file.js',
      two: '../fixtures/file-two.js',
    },
    optimization: { runtimeChunk: 'single' },
    output: { path: join(outputPath, 'shared-runtime') },
  };
  const { manifest } = await compile(config, t, {
    generate: (_, files, entrypoints) => entrypoints,
  });

  t.deepEqual(manifest, {
    one: ['runtime.js', 'one.js'],
    two: ['runtime.js', 'two.js'],
  });
});

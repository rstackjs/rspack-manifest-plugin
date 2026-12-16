const { join } = require('path');

const test = require('ava');
const del = require('del');

const { compile } = require('../helpers/unit');

const outputPath = join(__dirname, '../output/manifest-location');

test.after(() => del(outputPath));

test.serial(
  'keeps files with the same basename in other directories',
  async (t) => {
    const config = {
      context: __dirname,
      entry: {
        main: '../fixtures/file.js',
        'nested/main': '../fixtures/file-two.js',
        other: '../fixtures/file.js',
      },
      output: { path: join(outputPath, 'nested') },
    };
    const { manifest } = await compile(config, t, {
      fileName: 'main',
      useEntryKeys: true,
    });

    t.deepEqual(manifest, {
      'nested/main': 'nested/main.js',
      other: 'other.js',
    });
  },
);

test('relative path', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: { path: join(outputPath, 'relative') },
  };

  const { manifest } = await compile(config, t, {
    fileName: 'webpack.manifest.json',
  });

  t.deepEqual(manifest, { 'main.js': 'main.js' });
});

test('absolute path', async (t) => {
  const config = {
    context: __dirname,
    entry: '../fixtures/file.js',
    output: { path: join(outputPath, 'absolute') },
  };

  const { manifest } = await compile(config, t, {
    fileName: join(outputPath, 'absolute/webpack.manifest.json'),
  });

  t.deepEqual(manifest, { 'main.js': 'main.js' });
});

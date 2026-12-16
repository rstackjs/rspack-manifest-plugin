import { dirname, join, basename } from 'node:path';
import type {
  AssetInfo,
  Chunk,
  Asset,
  Compilation,
  StatsAsset,
} from '@rspack/core';
import type { InternalOptions, Manifest } from './index.ts';

export interface FileDescriptor {
  chunk?: Chunk;
  isAsset: boolean;
  isChunk: boolean;
  isInitial: boolean;
  isModuleAsset: boolean;
  name: string;
  path: string;
  /**
   * Subresource Integrity (SRI) hash.
   * This field is available only when the `SubresourceIntegrityPlugin` is used.
   */
  integrity?: string;
}

export interface CompilationAssetInfo extends AssetInfo {
  sourceFilename: string;
}

export interface CompilationAsset extends Asset {
  chunks: any[];
}

const generateManifest = (
  compilation: Compilation,
  files: FileDescriptor[],
  { generate, seed = {} }: InternalOptions,
): Manifest => {
  if (generate) {
    const entrypointsArray = Array.from(compilation.entrypoints.entries());
    const entrypoints = entrypointsArray.reduce(
      (e, [name, entrypoint]) =>
        Object.assign(e, { [name]: entrypoint.getFiles() }),
      {} as Record<string, any>,
    );
    return generate(seed, files, entrypoints, { compilation });
  }

  for (const { name, path } of files) {
    seed[name] = path;
  }
  return seed;
};

const getFileType = (
  fileName: string,
  { transformExtensions }: InternalOptions,
) => {
  const clean = fileName.includes('?')
    ? fileName.replace(/\?.*/, '')
    : fileName;
  const extension = clean.slice(clean.lastIndexOf('.') + 1);
  if (!transformExtensions.test(extension)) {
    return extension;
  }
  return `${clean.split('.').at(-2)}.${extension}`;
};

const reduceAssets = (
  files: FileDescriptor[],
  asset: Pick<StatsAsset, 'name' | 'info' | 'chunks'>,
  moduleAssets: Record<string, string>,
) => {
  let name;
  if (moduleAssets[asset.name]) {
    name = moduleAssets[asset.name];
  } else if (asset.info.sourceFilename) {
    name = join(dirname(asset.name), basename(asset.info.sourceFilename));
  }

  if (name) {
    files.push({
      isAsset: true,
      isChunk: false,
      isInitial: false,
      isModuleAsset: true,
      name,
      path: asset.name,
    });
    return files;
  }

  const isEntryAsset = asset.chunks && asset.chunks.length > 0;
  if (isEntryAsset) {
    return files;
  }

  files.push({
    isAsset: true,
    isChunk: false,
    isInitial: false,
    isModuleAsset: false,
    name: asset.name,
    path: asset.name,
  });
  return files;
};

const reduceChunk = (
  files: FileDescriptor[],
  chunk: Chunk,
  options: InternalOptions,
  auxiliaryFiles: Record<string, FileDescriptor>,
) => {
  // auxiliary files contain things like images, fonts AND, most
  // importantly, other files like .map sourcemap files
  // we modify the auxiliaryFiles so that we can add any of these
  // to the manifest that was not added by another method
  // (sourcemaps files are not added via any other method)
  for (const auxiliaryFile of chunk.auxiliaryFiles || []) {
    auxiliaryFiles[auxiliaryFile] = {
      isAsset: true,
      isChunk: false,
      isInitial: false,
      isModuleAsset: true,
      name: basename(auxiliaryFile),
      path: auxiliaryFile,
    };
  }

  const chunkFiles = chunk.files;
  if (chunkFiles.size === 0) {
    return files;
  }

  const chunkName = chunk.name;
  const isInitial = chunk.isOnlyInitial();
  for (const path of chunkFiles) {
    let name = path;
    if (chunkName) {
      name =
        options.useEntryKeys && !path.endsWith('.map')
          ? chunkName
          : `${chunkName}.${getFileType(path, options)}`;
    }

    files.push({
      chunk,
      isAsset: false,
      isChunk: true,
      isInitial,
      isModuleAsset: false,
      name,
      path,
    });
  }
  return files;
};

const forwardSlashes = (value: string) =>
  value.includes('\\') ? value.replace(/\\/g, '/') : value;

const standardizeFilePaths = (file: FileDescriptor): FileDescriptor => ({
  ...file,
  name: forwardSlashes(file.name),
  path: forwardSlashes(file.path),
});

const transformFiles = (files: FileDescriptor[], options: InternalOptions) =>
  ['filter', 'map', 'sort']
    .filter((fname: string) => !!options[fname])
    // TODO: deprecate these
    .reduce(
      // Note: We want to access the filter, map, and sort functions on an array. TS sucks at this
      // so we cast to something it can't complain about
      (prev, fname: string) =>
        (
          prev as unknown as Record<
            string,
            (callback: unknown) => FileDescriptor[]
          >
        )[fname](options[fname]),
      files,
    )
    .map(standardizeFilePaths);

export { generateManifest, reduceAssets, reduceChunk, transformFiles };

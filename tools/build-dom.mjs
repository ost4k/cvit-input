import { copyFile } from 'node:fs/promises';
import { build } from 'esbuild';

await build({
  entryPoints: ['src/dom.ts'], outfile: 'dist/dom.js', bundle: true, format: 'esm',
  platform: 'browser', target: 'es2022', minify: true, legalComments: 'inline',
});
await copyFile('node_modules/@standarx/nav/LICENSE', 'dist/STANDARNAV-LICENSE.txt');

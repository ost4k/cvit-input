import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { copyFile, mkdir, mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { gzipSync } from 'node:zlib';
import { build } from 'esbuild';

const repo = process.cwd();
const sourceManifest = JSON.parse(await readFile('package.json', 'utf8'));
await mkdir('.local/tmp', { recursive: true });
const consumer = await mkdtemp(resolve('.local/tmp/input-package-'));
const logDir = resolve('.local/logs');
await mkdir(logDir, { recursive: true });
const npm = (...args) => execFileSync(process.execPath, [process.env.npm_execpath,
  `--logs-dir=${logDir}`, ...args], { cwd: consumer, encoding: 'utf8' });
const packResult = JSON.parse(npm('pack', repo, '--json'));
const [packed] = Array.isArray(packResult) ? packResult : Object.values(packResult);
assert.equal(packed.id, `${sourceManifest.name}@${sourceManifest.version}`);
const files = packed.files.map(file => file.path);
const publicDocs = ['index', 'quickstart', 'api', 'adapters', 'workbench', 'compatibility', 'troubleshooting']
  .map(name => `docs/${name}.md`);
const allowed = /^(?:dist\/(?:core\/|adapters\/)?[\w.-]+\.(?:js|ts|txt)|(?:README|CHANGELOG|CONTRIBUTING|SECURITY|THIRD_PARTY_NOTICES)\.md|LICENSE|package\.json)$/u;
assert.deepEqual(files.filter(file => !allowed.test(file) && !publicDocs.includes(file)), [], 'unexpected tarball contents');
for (const name of ['README.md', 'LICENSE', 'dist/STANDARNAV-LICENSE.txt', 'THIRD_PARTY_NOTICES.md',
  'CHANGELOG.md', 'CONTRIBUTING.md', 'SECURITY.md', ...publicDocs]) {
  assert.ok(files.includes(name), `missing ${name}`);
}

await writeFile(join(consumer, 'package.json'), '{"private":true,"type":"module"}');
npm('install', '--offline', '--ignore-scripts', '--no-audit', '--no-fund', `./${packed.filename}`);
const manifest = JSON.parse(await readFile(join(consumer, 'node_modules/@cvit/input/package.json'), 'utf8'));
assert.equal(manifest.private, sourceManifest.private);
assert.deepEqual(manifest.dependencies ?? {}, {});
assert.deepEqual(manifest.peerDependencies ?? {}, {});
execFileSync(process.execPath, ['--input-type=module', '-e', `
  const [core, browser, dom] = await Promise.all([
    import('@cvit/input'), import('@cvit/input/browser'), import('@cvit/input/dom')
  ]);
  core.createInput().dispose();
  browser.createBrowserInput().dispose();
  if (typeof dom.createDomNavigation !== 'function') process.exitCode = 1;
`], { cwd: consumer, stdio: 'inherit' });

await copyFile('tests/type-consumer.ts', join(consumer, 'consumer.ts'));
execFileSync(process.execPath, [resolve('node_modules/typescript/bin/tsc'), '--strict', '--noEmit',
  '--lib', 'ES2022', '--target', 'ES2022', '--module', 'NodeNext', 'consumer.ts'],
{ cwd: consumer, stdio: 'inherit' });

async function bundle(contents) {
  const { metafile, outputFiles: [output] } = await build({
    stdin: { contents, resolveDir: consumer }, bundle: true, write: false,
    format: 'esm', platform: 'browser', target: 'es2022', minify: true, metafile: true,
  });
  return { inputs: Object.keys(metafile.inputs), size: output.contents.length, gzip: gzipSync(output.contents).length };
}

for (const [entry, budget] of [['@cvit/input', 4096], ['@cvit/input/browser', 8192], ['@cvit/input/dom', 9216]]) {
  const result = await bundle(`export * from '${entry}'`);
  console.log(`${entry}: ${result.size} minified bytes, ${result.gzip} gzip bytes (limit ${budget})`);
  assert.ok(result.gzip <= budget, `${entry} exceeds its gzip budget`);
  if (entry !== '@cvit/input/dom') assert.ok(!result.inputs.some(input => /\/dom\.js$/u.test(input)));
  if (entry === '@cvit/input') assert.ok(!result.inputs.some(input => /\/adapters\//u.test(input)));
}
const unused = await bundle(`import { createInput } from '@cvit/input';
  import { createBrowserInput } from '@cvit/input/browser';
  import { createDomNavigation } from '@cvit/input/dom';`);
assert.equal(unused.size, 0, 'Unused entry points must be removable');
console.log(`Independent consumer installed ${packed.filename} offline and compiled core types without DOM.`);
if (process.argv.includes('--artifact')) {
  await mkdir('.local/artifacts', { recursive: true });
  await copyFile(join(consumer, packed.filename), join('.local/artifacts', packed.filename));
}

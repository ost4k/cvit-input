import { execFile } from 'node:child_process';
import { createServer } from 'node:http';
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { promisify } from 'node:util';
import { gzipSync } from 'node:zlib';

const browser = process.argv[2];
if (!browser) throw new Error('Pass the path to a Chromium executable.');
const sandbox = resolve('.local/tmp/input-poc');
const { build } = createRequire(resolve(sandbox, 'package.json'))('esbuild');
const fixture = new URL('./spatial-poc-browser.mjs', import.meta.url);
const variants = {
  standar: `export { createIntentBus } from '@standarx/nav';
    export { spatialPlugin } from '@standarx/nav/spatial';`,
  norigin: `export { SpatialNavigationService, ROOT_FOCUS_KEY } from '@noriginmedia/norigin-spatial-navigation-core';`,
  gameinput: `export { GamePadManager } from '@repcomm/gameinput-ts';`,
};

const assets = new Map();
for (const [name, contents] of Object.entries(variants)) {
  const result = await build({ stdin: { contents, resolveDir: sandbox }, bundle: true,
    minify: true, format: 'esm', platform: 'browser', write: false });
  const code = result.outputFiles[0].contents;
  assets.set(`/${name}.mjs`, code);
  console.log(`${name}: ${code.length} minified bytes, ${gzipSync(code).length} gzip bytes`);
}

const { readFile } = await import('node:fs/promises');
assets.set('/fixture.mjs', await readFile(fixture));
const server = createServer((request, response) => {
  const script = assets.get(request.url);
  if (script) {
    response.writeHead(200, { 'Content-Type': 'text/javascript' }).end(script);
  } else if (request.url === '/') {
    response.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
    response.end('<!doctype html><title>Spatial candidate comparison</title><body>' +
      '<pre id="result">pending</pre><script type="module" src="/fixture.mjs"></script>');
  } else response.writeHead(404).end();
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
try {
  const { stdout } = await promisify(execFile)(browser, ['--headless', '--disable-gpu',
    '--no-first-run', `--user-data-dir=${resolve(sandbox, 'chromium')}`, '--dump-dom',
    '--virtual-time-budget=4000', `http://127.0.0.1:${server.address().port}/`], { timeout: 25000 });
  const result = stdout.match(/<pre id="result">([^<]+)<\/pre>/u)?.[1];
  if (!result || result === 'pending') throw new Error('The browser did not finish the comparison.');
  console.log(JSON.stringify(JSON.parse(result), null, 2));
} finally {
  server.close();
}

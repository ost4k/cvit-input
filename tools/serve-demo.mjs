import { readFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { extname } from 'node:path';

const mime = { '.html': 'text/html', '.css': 'text/css', '.js': 'text/javascript', '.mjs': 'text/javascript', '.md': 'text/plain; charset=utf-8' };
const workbenchDoc = /^\/docs\/(?:index|quickstart|api|adapters|workbench|compatibility|troubleshooting)\.md$/u;

export async function serveDemo() {
  const server = createServer(async (request, response) => {
    if (request.method !== 'GET') return response.writeHead(405).end();
    const path = new URL(request.url, 'http://localhost').pathname;
    if (path === '/') return response.writeHead(302, { Location: '/examples/index.html' }).end();
    if (!workbenchDoc.test(path) && !/^\/(?:dist|examples)\/(?:[a-z]+\/)*[\w.-]+\.(?:html|css|m?js)$/u.test(path)) return response.writeHead(404).end();
    try {
      const contents = await readFile(new URL(`..${path}`, import.meta.url));
      response.writeHead(200, { 'Content-Type': mime[extname(path)], 'X-Content-Type-Options': 'nosniff' }).end(contents);
    } catch { response.writeHead(404).end(); }
  });
  await new Promise((resolve, reject) => { server.once('error', reject); server.listen(0, '127.0.0.1', resolve); });
  return { origin: `http://127.0.0.1:${server.address().port}`, close: () => new Promise(resolve => server.close(resolve)) };
}

if (process.argv[1] && import.meta.filename === process.argv[1]) {
  const { origin } = await serveDemo();
  console.log(`${origin}/examples/index.html`);
}

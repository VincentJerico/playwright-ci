// Tiny static server for the example app (no dependencies).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';

const PORT = Number(process.env.PORT ?? 4173);
const page = new URL('./public/index.html', import.meta.url);

createServer(async (req, res) => {
  if (req.url === '/' || req.url === '/index.html') {
    res.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
    res.end(await readFile(page));
  } else {
    res.writeHead(404).end('not found');
  }
}).listen(PORT, () => console.log(`example app on http://localhost:${PORT}`));

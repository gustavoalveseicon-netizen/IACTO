import { createServer } from 'node:http';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { criarApp } from './app.js';

const port = Number(process.env.PORT || 3101);
if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('PORT inválida.');

const dist = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const tipos = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' };
const api = criarApp();
const server = createServer(async (req, res) => {
  let hostname;
  try {
    hostname = new URL(`http://${req.headers.host}`).hostname;
  } catch {
    res.writeHead(400).end('Host inválido.');
    return;
  }
  if (hostname !== 'localhost' && hostname !== '127.0.0.1') {
    res.writeHead(403).end('Host não permitido.');
    return;
  }
  const url = new URL(req.url, 'http://localhost');
  if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return api(req, res);
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405).end('Método não permitido.');
    return;
  }
  let nome;
  try {
    nome = decodeURIComponent(url.pathname);
  } catch {
    res.writeHead(400).end('Endereço inválido.');
    return;
  }
  let arquivo = path.resolve(dist, `.${nome === '/' ? '/index.html' : nome}`);
  if (!arquivo.startsWith(`${dist}${path.sep}`)) {
    res.writeHead(403).end('Acesso negado.');
    return;
  }
  try {
    let info;
    try {
      info = await stat(arquivo);
    } catch (error) {
      if (error.code !== 'ENOENT' || path.extname(nome)) throw error;
      arquivo = path.join(dist, 'index.html');
      info = await stat(arquivo);
    }
    if (!info.isFile()) throw new Error('Arquivo não encontrado.');
    res.writeHead(200, { 'Content-Type': tipos[path.extname(arquivo).toLowerCase()] || 'application/octet-stream', 'X-Content-Type-Options': 'nosniff' });
    if (req.method === 'HEAD') res.end();
    else createReadStream(arquivo).on('error', (error) => { console.error('Erro ao ler arquivo:', error); res.destroy(error); }).pipe(res);
  } catch (error) {
    if (error.code !== 'ENOENT') console.error('Erro ao localizar arquivo:', error);
    res.writeHead(404).end('Arquivo não encontrado. Execute npm run build.');
  }
});
server.once('close', api.fechar);
server.listen(port, '127.0.0.1', () => console.log(`Servidor ACTO React disponível em 127.0.0.1:${port}`));

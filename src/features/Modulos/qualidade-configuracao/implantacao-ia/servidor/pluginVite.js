// Serve a tela portada da Implantação IA em /implantacao-ia/app/ (desenvolvimento) e a copia
// para dist/implantacao-ia/app/ no build. São arquivos estáticos, sem transformação do Vite.
import { createReadStream } from 'node:fs';
import { cp, stat } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ORIGEM = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'original');
const ROTA = '/implantacao-ia/app/';
const TIPOS = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml', '.webp': 'image/webp', '.png': 'image/png',
};

export function implantacaoIaEstaticos() {
  let saida = 'dist';
  return {
    name: 'implantacao-ia-estaticos',
    configResolved(config) { saida = path.resolve(config.root, config.build.outDir); },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const url = new URL(req.url, 'http://localhost');
        const inicio = url.pathname.indexOf(ROTA);
        if (inicio < 0 || !['GET', 'HEAD'].includes(req.method)) return next();
        let relativo;
        try { relativo = decodeURIComponent(url.pathname.slice(inicio + ROTA.length)) || 'index.html'; } catch { return next(); }
        const arquivo = path.resolve(ORIGEM, relativo);
        if (!arquivo.startsWith(ORIGEM + path.sep)) { res.statusCode = 403; return res.end('Acesso negado.'); }
        try {
          if (!(await stat(arquivo)).isFile()) return next();
        } catch { res.statusCode = 404; return res.end('Arquivo não encontrado.'); }
        res.setHeader('Content-Type', TIPOS[path.extname(arquivo).toLowerCase()] || 'application/octet-stream');
        res.setHeader('X-Content-Type-Options', 'nosniff');
        res.setHeader('Cache-Control', 'no-cache');
        if (req.method === 'HEAD') return res.end();
        return createReadStream(arquivo).pipe(res);
      });
    },
    async writeBundle() {
      await cp(ORIGEM, path.join(saida, ROTA), { recursive: true });
    },
  };
}

import { Readable } from 'node:stream';
import { criarApp } from '../server/app.js';
import { criarAutenticacaoIsis } from '../server/qaFluxo/isis/autenticacao.js';
import { criarBiblioteca } from '../server/bibliotecaIsis/index.js';
import { criarArmazem } from '../server/bibliotecaIsis/armazem.js';

function criarAppTemporario() {
  let credenciais = [];
  const cofre = {
    ler: () => structuredClone(credenciais),
    gravar: valor => { credenciais = structuredClone(valor); },
  };
  const armazenamento = { configurado: false };
  return criarApp({
    qaFluxo: { autenticacao: criarAutenticacaoIsis({ cofre }) },
    implantacaoIa: { cofre },
    acoesLote: { armazenamento },
    painel: { armazenamento },
    // Sem disco persistente na Vercel: a biblioteca vale só enquanto a instância existir.
    biblioteca: criarBiblioteca({ armazem: criarArmazem({ memoria: true }) }),
  });
}

export function criarFuncaoVercel(app = criarAppTemporario()) {
  return async function tratar(req, res) {
    const url = new URL(req.url, 'http://localhost');
    const caminho = url.searchParams.get('__iacto_path');
    if (caminho !== null) {
      if (url.searchParams.getAll('__iacto_path').length !== 1 || !caminho || caminho.startsWith('/') || caminho.includes('..')) {
        res.writeHead(400, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Rota inválida.' }));
        return;
      }
      url.searchParams.delete('__iacto_path');
      url.pathname = `/api/${caminho}`;
    }
    if (!url.pathname.startsWith('/api/')) {
      res.writeHead(404, { 'Content-Type': 'application/json' }).end(JSON.stringify({ error: 'Rota não encontrada.' }));
      return;
    }
    if (url.pathname.startsWith('/api/aviso-previo/') || url.pathname.startsWith('/api/reportar-problema/')) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({
        error: 'Indisponível na Vercel: os dados temporários não são compartilhados entre instâncias.',
      }));
      return;
    }
    if (url.pathname.startsWith('/api/acoes-lote/') &&
        !['/api/acoes-lote/servicos', '/api/acoes-lote/consultar'].includes(url.pathname) ||
        url.pathname.startsWith('/api/painel/alertas') ||
        url.pathname.startsWith('/api/inteligencia/relatos')) {
      res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end(JSON.stringify({
        error: 'Indisponível nesta versão temporária da Vercel: filas, agendamentos e relatos não podem ser mantidos com segurança sem armazenamento persistente.',
      }));
      return;
    }
    let entrada = req;
    if (req.body !== undefined) {
      const corpo = Buffer.isBuffer(req.body) ? req.body : typeof req.body === 'string' ? req.body : JSON.stringify(req.body);
      entrada = Readable.from([corpo]);
      entrada.method = req.method;
      entrada.headers = req.headers;
      entrada.socket = req.socket;
      entrada.res = res;
    }
    entrada.url = `${url.pathname}${url.search}`;
    await app(entrada, res);
  };
}

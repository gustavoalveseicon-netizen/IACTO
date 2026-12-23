// Portado do servidor do IACTO: busca de leis com proteção contra SSRF.
'use strict';
// Busca o texto de uma lei municipal a partir do link informado no
// planejamento da Ísis. É uma requisição do servidor para um endereço que o
// usuário digita, então as salvaguardas contra SSRF moram aqui:
// - só http/https nas portas padrão, sem usuário/senha na URL;
// - o IP é conferido NA RESOLUÇÃO (opção `lookup`), o mesmo usado na conexão,
//   o que fecha o DNS rebinding; rede interna, loopback, link-local (metadados
//   de nuvem), CGNAT e multicast são recusados;
// - redirecionamento é seguido à mão (até 3) e cada salto passa pela mesma
//   checagem;
// - tempo total e tamanho do corpo têm teto; nada do corpo volta cru ao
//   navegador, só o texto extraído.
const http = require('http');
const https = require('https');
const dns = require('dns');
const net = require('net');

const TIMEOUT_MS = 15000;
const MAX_BYTES = 4 * 1024 * 1024;
const MAX_SALTOS = 3;
const MAX_TEXTO = 30000;

function ipv4Bloqueado(ip) {
  const p = ip.split('.').map(Number);
  if (p.length !== 4 || p.some(n => !Number.isInteger(n) || n < 0 || n > 255)) return true;
  const [a, b] = p;
  return a === 0 || a === 10 || a === 127 || a >= 224
    || (a === 100 && b >= 64 && b <= 127)
    || (a === 169 && b === 254)
    || (a === 172 && b >= 16 && b <= 31)
    || (a === 192 && b === 168)
    || (a === 192 && b === 0 && p[2] === 0)
    || (a === 198 && (b === 18 || b === 19));
}
function ipBloqueado(ip) {
  if (net.isIPv4(ip)) return ipv4Bloqueado(ip);
  if (!net.isIPv6(ip)) return true;
  const s = ip.toLowerCase();
  const mapeado = s.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (mapeado) return ipv4Bloqueado(mapeado[1]);
  if (s === '::' || s === '::1') return true;
  // fc00::/7 (ULA), fe80::/10 (link-local), ff00::/8 (multicast), ::ffff:hex, 64:ff9b (NAT64)
  return /^f[cd]/.test(s) || /^fe[89ab]/.test(s) || /^ff/.test(s) || s.startsWith('::ffff:') || s.startsWith('64:ff9b');
}

function lookupSeguro(host, opts, cb) {
  dns.lookup(host, { all: true, verbatim: true }, (err, lista) => {
    if (err) return cb(err);
    const ok = (lista || []).filter(x => !ipBloqueado(x.address));
    if (!lista || !lista.length || ok.length !== lista.length) {
      const e = new Error('endereço não permitido (rede interna)');
      e.code = 'ENDERECO_BLOQUEADO';
      return cb(e);
    }
    if (opts && opts.all) return cb(null, ok);
    cb(null, ok[0].address, ok[0].family);
  });
}

function validarUrl(bruta) {
  let u;
  try { u = new URL(String(bruta || '').trim()); } catch { throw Object.assign(new Error('link inválido'), { status: 400 }); }
  if (!/^https?:$/.test(u.protocol)) throw Object.assign(new Error('o link precisa começar com http:// ou https://'), { status: 400 });
  if (u.username || u.password) throw Object.assign(new Error('link com usuário/senha não é aceito'), { status: 400 });
  if (u.port && !['80', '443'].includes(u.port)) throw Object.assign(new Error('porta não permitida'), { status: 400 });
  const host = u.hostname.replace(/^\[|\]$/g, '');
  if (net.isIP(host) && ipBloqueado(host)) throw Object.assign(new Error('endereço não permitido (rede interna)'), { status: 400 });
  if (/^(localhost|.*\.local|.*\.internal)$/i.test(host)) throw Object.assign(new Error('endereço não permitido (rede interna)'), { status: 400 });
  return u;
}

function pedir(u, prazo, maxBytes = MAX_BYTES) {
  return new Promise((resolve, reject) => {
    const mod = u.protocol === 'https:' ? https : http;
    const resta = prazo - Date.now();
    if (resta <= 0) return reject(Object.assign(new Error('o site da lei não respondeu a tempo'), { status: 504 }));
    const req = mod.request(u, {
      method: 'GET',
      lookup: lookupSeguro,
      timeout: resta,
      headers: {
        'User-Agent': 'Mozilla/5.0 (SIGA Isis; leitura de legislacao)',
        'Accept': 'text/html,application/xhtml+xml,application/pdf,text/plain;q=0.9,*/*;q=0.5',
        'Accept-Language': 'pt-BR,pt;q=0.9',
      },
    }, res => {
      const loc = res.headers.location;
      if (res.statusCode >= 300 && res.statusCode < 400 && loc) {
        res.resume();
        return resolve({ redireciona: loc });
      }
      if (res.statusCode !== 200) {
        res.resume();
        const msg = [401, 403, 429].includes(res.statusCode)
          ? `o site recusou a leitura automática (HTTP ${res.statusCode}). Anexe o PDF da lei nos documentos`
          : `o site da lei respondeu HTTP ${res.statusCode}`;
        return reject(Object.assign(new Error(msg), { status: 502 }));
      }
      const partes = []; let total = 0;
      res.on('data', c => {
        total += c.length;
        if (total > maxBytes) { req.destroy(Object.assign(new Error(`a página passa de ${maxBytes / 1024 / 1024} MB`), { status: 413 })); return; }
        partes.push(c);
      });
      res.on('end', () => resolve({ tipo: String(res.headers['content-type'] || ''), corpo: Buffer.concat(partes) }));
      res.on('error', reject);
    });
    const relogio = setTimeout(() => req.destroy(Object.assign(new Error('o site da lei não respondeu a tempo'), { status: 504 })), resta);
    req.on('close', () => clearTimeout(relogio));
    req.on('timeout', () => req.destroy(Object.assign(new Error('o site da lei não respondeu a tempo'), { status: 504 })));
    req.on('error', e => reject(e.code === 'ENDERECO_BLOQUEADO'
      ? Object.assign(new Error('endereço não permitido (rede interna)'), { status: 400 })
      : Object.assign(new Error(e.status ? e.message : 'não consegui acessar o site da lei'), { status: e.status || 502 })));
    req.end();
  });
}

async function buscarHtmlSeguro(urlBruta) {
  let u = validarUrl(urlBruta);
  const prazo = Date.now() + TIMEOUT_MS;
  for (let salto = 0; ; salto++) {
    const r = await pedir(u, prazo, 2 * 1024 * 1024);
    if (r.redireciona) {
      if (salto >= MAX_SALTOS) throw Object.assign(new Error('redirecionamentos demais no link'), { status: 502 });
      u = validarUrl(new URL(r.redireciona, u).toString());
      continue;
    }
    if (r.tipo && !/html|xml|text\/plain/i.test(r.tipo)) {
      throw Object.assign(new Error('o link não aponta para uma página HTML legível'), { status: 422 });
    }
    return { tipo: r.tipo, corpo: r.corpo };
  }
}

const ENTIDADES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ordm: 'º', ordf: 'ª', sect: '§', ndash: '–', mdash: '—' };
function htmlParaTexto(html) {
  let t = String(html)
    .replace(/<(script|style|noscript|svg|head|nav|footer|iframe)\b[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<!--[\s\S]*?-->/g, ' ')
    .replace(/<(br|\/p|\/div|\/li|\/tr|\/h[1-6]|\/section|\/article)\b[^>]*>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&#(\d+);/g, (_, n) => { const c = Number(n); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
    .replace(/&#x([0-9a-f]+);/gi, (_, n) => { const c = parseInt(n, 16); return c > 0 && c < 0x110000 ? String.fromCodePoint(c) : ' '; })
    .replace(/&([a-z]+);/gi, (m, n) => ENTIDADES[n.toLowerCase()] ?? ' ');
  t = t.replace(/[ \t\f\v\u00a0]+/g, ' ').replace(/ *\n */g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  return t;
}
function tituloHtml(html) {
  const m = String(html).match(/<title[^>]*>([\s\S]*?)<\/title>/i);
  return m ? htmlParaTexto(m[1]).slice(0, 200) : '';
}
function decodificar(buf, tipo) {
  const cs = (String(tipo).match(/charset=([\w-]+)/i) || [])[1]
    || (buf.subarray(0, 2048).toString('latin1').match(/<meta[^>]+charset=["']?([\w-]+)/i) || [])[1] || 'utf-8';
  try { return new TextDecoder(cs.toLowerCase()).decode(buf); } catch { return buf.toString('utf8'); }
}

// `extratores` injeta extrairPdf/extrairDocx do server.js (evita dependência circular).
async function buscarLei(urlBruta, extratores = {}) {
  let u = validarUrl(urlBruta);
  const prazo = Date.now() + TIMEOUT_MS;
  for (let salto = 0; ; salto++) {
    const r = await pedir(u, prazo);
    if (r.redireciona) {
      if (salto >= MAX_SALTOS) throw Object.assign(new Error('redirecionamentos demais no link da lei'), { status: 502 });
      u = validarUrl(new URL(r.redireciona, u).toString());
      continue;
    }
    const { tipo, corpo } = r;
    let texto = ''; let titulo = '';
    const ehPdf = /application\/pdf/i.test(tipo) || corpo.subarray(0, 5).toString('latin1') === '%PDF-';
    const ehZip = corpo.length > 4 && corpo.readUInt32BE(0) === 0x504b0304;
    if (ehPdf) {
      if (!extratores.extrairPdf) throw Object.assign(new Error('leitura de PDF indisponível'), { status: 422 });
      texto = extratores.extrairPdf(corpo);
    } else if (ehZip) {
      if (!extratores.extrairDocx) throw Object.assign(new Error('leitura de Word indisponível'), { status: 422 });
      texto = extratores.extrairDocx(corpo);
    } else if (/text\/plain/i.test(tipo)) {
      texto = decodificar(corpo, tipo);
    } else if (/html|xml/i.test(tipo) || !tipo) {
      const html = decodificar(corpo, tipo);
      titulo = tituloHtml(html);
      texto = htmlParaTexto(html);
    } else {
      throw Object.assign(new Error('o link não aponta para uma página ou PDF legível'), { status: 422 });
    }
    texto = String(texto || '').replace(/\s+\n/g, '\n').trim();
    if (texto.length < 200) {
      throw Object.assign(new Error('não encontrei o texto da lei nessa página (pode exigir login ou ser montada por script). Anexe o PDF da lei nos documentos.'), { status: 422 });
    }
    return { url: u.toString(), titulo, texto: texto.slice(0, MAX_TEXTO), truncado: texto.length > MAX_TEXTO };
  }
}

module.exports = { buscarLei, buscarHtmlSeguro, ipBloqueado, validarUrl, htmlParaTexto };

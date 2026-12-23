'use strict';
// Extrai texto de anexos DOCX, PDF e texto (/api/extrair-doc).
// Trecho portado do servidor do IACTO (Monitoração de API). As dependências chegam por parâmetro.
module.exports = function montar(deps) {
  const { app, auth, addLog } = deps;

const zlib = require('zlib');

// lê uma entrada de um ZIP (DOCX) pela central directory
function zipLerEntrada(buf, nomeAlvo) {
  // End Of Central Directory: assinatura 0x06054b50 perto do fim
  let eocd = -1;
  for (let i = buf.length - 22; i >= 0 && i > buf.length - 22 - 65536; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error('ZIP inválido (sem EOCD).');
  const total = buf.readUInt16LE(eocd + 10);
  let off = buf.readUInt32LE(eocd + 16);
  for (let n = 0; n < total; n++) {
    if (buf.readUInt32LE(off) !== 0x02014b50) break;           // Central Dir header
    const metodo = buf.readUInt16LE(off + 10);
    const compSize = buf.readUInt32LE(off + 20);
    const nameLen = buf.readUInt16LE(off + 28);
    const extraLen = buf.readUInt16LE(off + 30);
    const commLen = buf.readUInt16LE(off + 32);
    const localOff = buf.readUInt32LE(off + 42);
    const nome = buf.toString('utf8', off + 46, off + 46 + nameLen);
    if (nome === nomeAlvo) {
      // Local File Header no localOff — o tamanho do "extra" pode diferir
      const lnameLen = buf.readUInt16LE(localOff + 26);
      const lextraLen = buf.readUInt16LE(localOff + 28);
      const dataIni = localOff + 30 + lnameLen + lextraLen;
      const comp = buf.subarray(dataIni, dataIni + compSize);
      return metodo === 8 ? zlib.inflateRawSync(comp) : Buffer.from(comp);
    }
    off += 46 + nameLen + extraLen + commLen;
  }
  throw new Error('Entrada "' + nomeAlvo + '" não encontrada no DOCX.');
}

function extrairDocx(buf) {
  const xml = zipLerEntrada(buf, 'word/document.xml').toString('utf8');
  return xml
    .replace(/<w:tab\b[^>]*\/>/g, ' ')
    .replace(/<\/w:p>/g, '\n')
    .replace(/<w:br\b[^>]*\/>/g, '\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'")
    .replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

// PDF melhor-esforço: infla streams FlateDecode e extrai o texto dos operadores
// Tj / TJ entre BT..ET. Não cobre object streams (PDF 1.5+) nem fontes exóticas.
function extrairPdf(buf) {
  const partes = [];
  const decodeStr = s => s
    .replace(/\\(\d{1,3})/g, (_, o) => String.fromCharCode(parseInt(o, 8) & 0xff))
    .replace(/\\([nrtbf()\\])/g, (_, c) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f' }[c] || c));
  const textoDeConteudo = txt => {
    const out = [];
    // (string) Tj   e   [(a) -10 (b)] TJ
    const re = /\(((?:\\.|[^\\()])*)\)\s*Tj|\[((?:\\.|[^\]])*)\]\s*TJ/g;
    let m;
    while ((m = re.exec(txt)) !== null) {
      if (m[1] !== undefined) out.push(decodeStr(m[1]));
      else out.push((m[2].match(/\(((?:\\.|[^\\()])*)\)/g) || []).map(s => decodeStr(s.slice(1, -1))).join(''));
    }
    return out.join(' ');
  };
  // percorre todos os streams
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(buf.toString('latin1'))) !== null) {
    const ini = m.index + m[0].length;
    const fim = buf.indexOf('endstream', ini, 'latin1');
    if (fim < 0) continue;
    let dados = buf.subarray(ini, fim);
    // tenta inflar (a maioria é FlateDecode); se falhar, usa cru
    let texto = '';
    try { texto = zlib.inflateSync(dados).toString('latin1'); }
    catch { texto = dados.toString('latin1'); }
    if (/\bBT\b/.test(texto) && /\bTj\b|\bTJ\b/.test(texto)) partes.push(textoDeConteudo(texto));
    re.lastIndex = fim;
  }
  return partes.join('\n').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

app.post('/api/extrair-doc', auth, (req, res) => {
  const { nome = '', base64 = '' } = req.body || {};
  if (!base64) return res.status(400).json({ error: 'Arquivo não recebido.' });
  let buf;
  try { buf = Buffer.from(base64, 'base64'); } catch { return res.status(400).json({ error: 'Conteúdo inválido.' }); }
  if (buf.length > 8 * 1024 * 1024) return res.status(413).json({ error: 'Arquivo muito grande (máx. 8 MB).' });
  try {
    let texto = '';
    const ext = (nome.split('.').pop() || '').toLowerCase();
    const ehZip = buf.length > 4 && buf.readUInt32BE(0) === 0x504b0304;   // PK\x03\x04
    const ehPdf = buf.subarray(0, 5).toString('latin1') === '%PDF-';
    if (ext === 'docx' || ehZip) texto = extrairDocx(buf);
    else if (ext === 'pdf' || ehPdf) texto = extrairPdf(buf);
    else texto = buf.toString('utf8');
    texto = (texto || '').slice(0, 12000);
    if (!texto || texto.length < 20) {
      return res.status(422).json({ error: 'Não foi possível extrair texto legível do arquivo (pode ser um PDF digitalizado ou protegido). Cole o conteúdo na descrição.' });
    }
    res.json({ nome, texto, tamanho: texto.length });
  } catch (e) {
    addLog('error', `extrair-doc erro: ${e.message}`);
    res.status(422).json({ error: 'Falha ao ler o arquivo: ' + e.message });
  }
});


  return { extrairPdf, extrairDocx };
};

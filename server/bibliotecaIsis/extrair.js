// Texto dos documentos enviados à biblioteca da Ísis (PDF, Word .docx e texto).
import JSZip from 'jszip';
import { ErroActo } from '../acto.js';

export const MAX_ARQUIVO = 30 * 1024 * 1024;
const MAX_TEXTO = 1_000_000;

async function textoPdf(bytes) {
  const { getDocument } = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const tarefa = getDocument({ data: new Uint8Array(bytes), useSystemFonts: true, isEvalSupported: false, verbosity: 0 });
  try {
    const pdf = await tarefa.promise;
    let texto = '';
    for (let n = 1; n <= pdf.numPages && texto.length < MAX_TEXTO; n++) {
      const { items } = await (await pdf.getPage(n)).getTextContent();
      texto += items.map(i => `${i.str || ''}${i.hasEOL ? '\n' : ''}`).join('') + '\n';
    }
    return texto;
  } finally { await tarefa.destroy(); }
}

async function textoDocx(bytes) {
  const xml = await (await JSZip.loadAsync(bytes)).file('word/document.xml')?.async('string');
  if (!xml) throw new Error('documento sem texto');
  return xml.replace(/<w:tab\b[^>]*\/>/g, ' ').replace(/<\/w:p>|<w:br\b[^>]*\/>/g, '\n').replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;|&#39;/g, "'").replace(/&amp;/g, '&');
}

export async function extrairTexto(nome, bytes) {
  if (!bytes?.length) throw new ErroActo('Arquivo vazio.', 400);
  if (bytes.length > MAX_ARQUIVO) throw new ErroActo('Arquivo muito grande (máximo 30 MB).', 413);
  const ext = String(nome).toLowerCase().split('.').pop();
  if (ext === 'doc') throw new ErroActo('Formato .doc antigo: abra no Word e salve como .docx.', 415);
  if (!['pdf', 'docx', 'txt', 'md'].includes(ext)) throw new ErroActo('Envie um arquivo PDF, DOCX, TXT ou MD.', 415);
  let texto;
  try {
    texto = ext === 'pdf' ? await textoPdf(bytes) : ext === 'docx' ? await textoDocx(bytes) : Buffer.from(bytes).toString('utf8');
  } catch {
    throw new ErroActo('Não foi possível ler o arquivo. Ele pode estar corrompido ou protegido.', 422);
  }
  texto = texto.replace(/\r/g, '').replace(/[ \t]+/g, ' ').replace(/ ?\n ?/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
  if (texto.length < 20) throw new ErroActo('O arquivo não tem texto legível (pode ser digitalizado, só com imagens).', 422);
  return texto.slice(0, MAX_TEXTO);
}

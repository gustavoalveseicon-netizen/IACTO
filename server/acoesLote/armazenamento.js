import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import path from 'node:path';
import { ErroActo } from '../acto.js';

export function criarArmazenamento({ diretorio = path.join(process.env.IACTO_DADOS_DIR || 'data', 'acoes-lote'),
  chave = process.env.IACTO_LOTE_CHAVE, nomeArquivo = 'rotinas.enc', rotulo = 'rotinas', variavelChave = 'IACTO_LOTE_CHAVE',
  validarRegistro = r => r && typeof r.id === 'string' && r.filtros && r.credenciais } = {}) {
  const configurado = typeof chave === 'string' && /^[a-f0-9]{64}$/i.test(chave);
  const arquivo = path.resolve(diretorio, nomeArquivo);
  const chaveBytes = configurado ? Buffer.from(chave, 'hex') : null;
  function exigir() {
    if (!configurado) throw new ErroActo(`Configure ${variavelChave} com 64 dígitos hexadecimais no servidor para habilitar ${rotulo}.`, 503);
  }
  function ler() {
    exigir();
    let conteudo;
    try { conteudo = readFileSync(arquivo, 'utf8'); }
    catch (erro) {
      if (erro.code === 'ENOENT') return [];
      throw new ErroActo(`Não foi possível ler o arquivo de ${rotulo}.`, 503);
    }
    try {
      const dados = JSON.parse(conteudo);
      const decifrador = createDecipheriv('aes-256-gcm', chaveBytes, Buffer.from(dados.iv, 'hex'));
      decifrador.setAuthTag(Buffer.from(dados.tag, 'hex'));
      const texto = Buffer.concat([decifrador.update(Buffer.from(dados.conteudo, 'hex')), decifrador.final()]).toString('utf8');
      const rotinas = JSON.parse(texto);
      if (!Array.isArray(rotinas) || rotinas.some(r => !validarRegistro(r))) throw new Error('Formato inválido');
      return rotinas;
    } catch {
      throw new ErroActo(`Não foi possível decifrar ${rotulo}. Confira a chave original; o arquivo não será sobrescrito.`, 503);
    }
  }
  function gravar(rotinas) {
    exigir();
    const iv = randomBytes(12);
    const cifrador = createCipheriv('aes-256-gcm', chaveBytes, iv);
    const conteudo = Buffer.concat([cifrador.update(JSON.stringify(rotinas), 'utf8'), cifrador.final()]);
    try {
      mkdirSync(path.dirname(arquivo), { recursive: true });
      writeFileSync(`${arquivo}.tmp`, JSON.stringify({ versao: 1, iv: iv.toString('hex'), tag: cifrador.getAuthTag().toString('hex'), conteudo: conteudo.toString('hex') }), { mode: 0o600 });
      renameSync(`${arquivo}.tmp`, arquivo);
    } catch {
      throw new ErroActo(`Não foi possível persistir ${rotulo}. A alteração não foi concluída.`, 503);
    }
  }
  return { configurado, ler, gravar };
}

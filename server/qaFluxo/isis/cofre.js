import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';
import { criarArmazenamento } from '../../acoesLote/armazenamento.js';
import { ErroActo } from '../../acto.js';

export function criarCofreIsis({ chave = process.env.IACTO_ISIS_CHAVE,
  arquivoChave = path.join(homedir(), '.iacto-react', 'isis-qa', 'chave'),
  diretorio = path.join(process.env.IACTO_DADOS_DIR || 'data', 'qa-fluxo', 'isis') } = {}) {
  let armazenamento;
  function obter() {
    if (armazenamento) return armazenamento;
    let segredo = chave;
    if (segredo === undefined) {
      try { segredo = readFileSync(arquivoChave, 'utf8').trim(); }
      catch (e) {
        if (e.code !== 'ENOENT') throw new ErroActo('Não foi possível ler a chave local da Ísis.', 503);
        try {
          mkdirSync(path.dirname(arquivoChave), { recursive: true });
          writeFileSync(arquivoChave, randomBytes(32).toString('hex'), { flag: 'wx', mode: 0o600 });
        } catch (erro) {
          if (erro.code !== 'EEXIST') throw new ErroActo('Não foi possível criar a chave local da Ísis.', 503);
        }
        segredo = readFileSync(arquivoChave, 'utf8').trim();
      }
    }
    if (!/^[a-f0-9]{64}$/i.test(segredo || '')) throw new ErroActo('Chave da Ísis inválida; o cofre não será sobrescrito.', 503);
    armazenamento = criarArmazenamento({ chave: segredo, diretorio, nomeArquivo: 'tokens.enc', rotulo: 'conexões da Ísis',
      variavelChave: 'IACTO_ISIS_CHAVE', validarRegistro: r => r && typeof r.id === 'string' &&
        typeof r.token === 'string' && typeof r.login === 'string' });
    return armazenamento;
  }
  return { ler: () => obter().ler(), gravar: dados => obter().gravar(dados) };
}

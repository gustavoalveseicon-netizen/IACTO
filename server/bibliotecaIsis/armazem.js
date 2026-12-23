// Guarda a biblioteca da Ísis em um arquivo local (fora do Git). Em memória quando não há disco persistente.
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { ErroActo } from '../acto.js';

const vazia = () => ({ versao: 1, documentos: [], aprendizados: [], correcoes: [] });

export function criarArmazem({ diretorio = path.join(process.env.IACTO_DADOS_DIR || 'data', 'biblioteca-isis'),
  memoria = false } = {}) {
  const arquivo = path.resolve(diretorio, 'biblioteca.json');
  let dados;
  return {
    persistente: !memoria,
    ler() {
      if (dados) return dados;
      if (memoria) return dados = vazia();
      try { dados = { ...vazia(), ...JSON.parse(readFileSync(arquivo, 'utf8')) }; }
      catch (e) {
        if (e.code !== 'ENOENT') throw new ErroActo('Não foi possível ler a biblioteca da Ísis; o arquivo não será sobrescrito.', 503);
        dados = vazia();
      }
      return dados;
    },
    gravar() {
      if (memoria) return;
      try {
        mkdirSync(path.dirname(arquivo), { recursive: true });
        writeFileSync(`${arquivo}.tmp`, JSON.stringify(dados), { mode: 0o600 });
        renameSync(`${arquivo}.tmp`, arquivo);
      } catch {
        dados = undefined;
        throw new ErroActo('Não foi possível salvar a biblioteca da Ísis.', 503);
      }
    },
  };
}

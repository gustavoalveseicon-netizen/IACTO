// ARMAZENAMENTO · guarda os quadros neste navegador (localStorage). É uma base de TESTE, sem servidor e sem login.
// Para trocar por um banco de dados no futuro, basta reescrever este arquivo mantendo as 3 funções:
//   carregar() → estado | salvar(estado) → { ok, erro? } | assinar(aoMudar) → função que cancela a assinatura.
import { VERSAO_DADOS, estadoInicial } from '../lib/modelo.js';

const CHAVE = 'iacto.organizacao-tarefas';

// Aceita apenas o formato esperado; qualquer outra coisa volta ao estado vazio (nunca quebra a tela).
export function validar(bruto) {
  if (!bruto || typeof bruto !== 'object' || bruto.versao !== VERSAO_DADOS || !Array.isArray(bruto.quadros)) return estadoInicial();
  const quadros = bruto.quadros.filter((q) => q && typeof q.id === 'string' && Array.isArray(q.participantes) && Array.isArray(q.etapas) && q.etapas.length >= 2
    && Array.isArray(q.tarefas) && Array.isArray(q.historico));
  return { versao: VERSAO_DADOS, quadros, lidasEm: bruto.lidasEm && typeof bruto.lidasEm === 'object' ? bruto.lidasEm : {} };
}

export function carregar(armazenamento = globalThis.localStorage) {
  try {
    const texto = armazenamento?.getItem(CHAVE);
    return texto ? validar(JSON.parse(texto)) : estadoInicial();
  } catch {
    return estadoInicial();
  }
}

export function salvar(estado, armazenamento = globalThis.localStorage) {
  try {
    armazenamento.setItem(CHAVE, JSON.stringify(estado));
    return { ok: true };
  } catch (erro) {
    const cheio = erro && (erro.name === 'QuotaExceededError' || erro.code === 22);
    return { ok: false, erro: cheio ? 'O armazenamento do navegador está cheio. Remova anexos ou tarefas antigas.' : 'Não foi possível salvar os dados neste navegador.' };
  }
}

// Avisa quando OUTRA aba do navegador altera os dados (atualização das informações compartilhadas).
export function assinar(aoMudar, janela = globalThis.window) {
  if (!janela?.addEventListener) return () => {};
  const tratar = (evento) => { if (evento.key === CHAVE || evento.key === null) aoMudar(carregar()); };
  janela.addEventListener('storage', tratar);
  return () => janela.removeEventListener('storage', tratar);
}

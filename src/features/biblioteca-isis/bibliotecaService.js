// Avisa o painel da biblioteca quando o QA ou uma correção a alteram.
export const EVENTO_BIBLIOTECA = 'iacto:biblioteca-isis';
export const avisarMudanca = () => window.dispatchEvent(new Event(EVENTO_BIBLIOTECA));

export async function requisitarBiblioteca(sessao, caminho = '', { corpo, signal } = {}) {
  const resposta = await fetch(`/api/biblioteca-isis${caminho}`, { method: corpo === undefined ? 'GET' : 'POST', signal,
    headers: { Authorization: `Bearer ${sessao.token}`, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}) });
  const dados = await resposta.json().catch(() => ({}));
  if (!resposta.ok) throw new Error(dados.error || `Falha na biblioteca (HTTP ${resposta.status}).`);
  return dados;
}

export async function requisitarQa(sessao, caminho, { metodo = 'GET', corpo, signal } = {}) {
  const resposta = await fetch(`/api/qa-fluxo${caminho}`, { method: metodo, signal,
    headers: { Authorization: `Bearer ${sessao.token}`, ...(corpo !== undefined ? { 'Content-Type': 'application/json' } : {}) },
    ...(corpo !== undefined ? { body: JSON.stringify(corpo) } : {}) });
  const dados = await resposta.json();
  if (!resposta.ok) {
    const erro = new Error(dados.error || dados.message || `Falha no QA (HTTP ${resposta.status}).`);
    erro.status = resposta.status;
    throw erro;
  }
  return dados;
}

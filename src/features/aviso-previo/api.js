export async function requisitarAviso(rota, { dados, token, signal } = {}) {
  const resposta = await fetch(`/api/aviso-previo/${rota}`, {
    method: dados === undefined ? 'GET' : 'POST',
    headers: { ...(dados !== undefined ? { 'Content-Type': 'application/json' } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    ...(dados !== undefined ? { body: JSON.stringify(dados) } : {}),
    cache: 'no-store', signal,
  });
  let corpo;
  try { corpo = await resposta.json(); }
  catch { throw new Error('O servidor do aviso retornou uma resposta inválida.'); }
  if (!resposta.ok) {
    const erro = new Error(corpo.error || `Falha ao consultar o aviso (HTTP ${resposta.status}).`);
    erro.status = resposta.status;
    throw erro;
  }
  return corpo;
}

export function registrarRecebimento(estado) {
  return { ...estado, recebidoEm: Date.now() };
}

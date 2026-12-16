// Resultado do login automático em cada ambiente, feito assim que o operador entra.
// `acessos[ambiente]` = { estado: 'ok' | 'acesso_necessario' | 'indisponivel' | 'verificando', motivo, clientes: [{ id, nome }] }.

// Ambientes cujo acesso já foi recusado: a consulta não repete a tentativa; pede outra credencial.
export function bloqueadosDe(acessos = {}) {
  return Object.fromEntries(Object.entries(acessos)
    .filter(([, acesso]) => acesso?.estado === 'acesso_necessario')
    .map(([ambiente, acesso]) => [ambiente, acesso.motivo]));
}

export function resumirAcessos(chaves, acessos = {}) {
  const resumo = { ok: 0, recusados: 0, indisponiveis: 0, verificando: 0, clientes: 0 };
  for (const chave of chaves) {
    const acesso = acessos[chave];
    if (!acesso || acesso.estado === 'verificando') resumo.verificando++;
    else if (acesso.estado === 'ok') { resumo.ok++; resumo.clientes += acesso.clientes.length; }
    else if (acesso.estado === 'acesso_necessario') resumo.recusados++;
    else resumo.indisponiveis++;
  }
  return resumo;
}

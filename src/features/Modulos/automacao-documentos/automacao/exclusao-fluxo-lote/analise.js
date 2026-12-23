// Regras puras da Exclusão de Fluxo em lote (sem DOM e sem rede), usadas pela tela e pelo servidor.
//
// Como o ACTO exclui um fluxo (conferido no frontend oficial):
//   DELETE /api/Fluxo/Excluir  com o corpo { id: codFluxo, motivo }
// A tela oficial chama isso de "anular", exige o motivo e lista fluxos inativos junto dos ativos.
// Quem decide o que acontece é o servidor do ACTO; por isso há uma PREVISÃO antes e uma CONFERÊNCIA depois.

export const LIMITE_LOTE = 20;
export const MOTIVO_MINIMO = 10;
export const MOTIVO_MAXIMO = 500;

/** `ativo` do ACTO: 1 é ativo; 0 ou 2 são inativos; ausente é desconhecido (nunca vira "ativo"). */
export function fluxoAtivo(valor) {
  if (valor === undefined || valor === null || valor === '') return null;
  if (valor === true) return true;
  if (valor === false) return false;
  return Number(valor) === 1;
}

/** Padroniza um fluxo vindo de PesquisarFluxo, PesquisarFluxoPrimeiros ou Fluxo/Pesquisar. */
export function normalizarFluxo(bruto) {
  const texto = (valor) => (typeof valor === 'string' ? valor.trim() : '');
  const data = bruto?.alteradoEm?.$date ?? bruto?.alteradoEm ?? bruto?.criadoEm?.$date ?? bruto?.criadoEm;
  return {
    codFluxo: Number(bruto?.codFluxo) || 0,
    nome: texto(bruto?.nome) || texto(bruto?.descricao) || `Fluxo ${bruto?.codFluxo}`,
    descricao: texto(bruto?.descricao),
    servico: texto(bruto?.servico),
    ativo: fluxoAtivo(bruto?.ativo),
    descAtivo: texto(bruto?.descAtivo),
    alteradoEm: typeof data === 'string' ? data : '',
  };
}

export const normalizarBusca = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim();

/** Filtro instantâneo sobre a lista já carregada: nome, descrição, serviço ou código. */
export function filtrarFluxos(fluxos, busca) {
  const termo = normalizarBusca(busca);
  if (!termo) return fluxos;
  return fluxos.filter((fluxo) => [fluxo.nome, fluxo.descricao, fluxo.servico, String(fluxo.codFluxo)]
    .some((campo) => normalizarBusca(campo).includes(termo)));
}

export function totalOsAbertas(servicos) {
  return servicos.reduce((soma, servico) => soma + (servico.osAbertas || 0), 0);
}

/** Nível de risco da exclusão. Informação que não pôde ser lida nunca é tratada como "nada". */
export function avaliarImpacto(analise) {
  const motivos = [];
  const os = totalOsAbertas(analise.servicos);
  const ativos = analise.servicos.filter((servico) => servico.ativo !== false).length;
  const incompleto = !analise.servicosVerificados || analise.servicosOmitidos > 0 ||
    analise.servicos.some((servico) => servico.osAbertas === null);

  if (os > 0) motivos.push(`${os} OS(s) aberta(s) nos serviços deste fluxo.`);
  if (ativos > 0) motivos.push(`${ativos} serviço(s) ativo(s) vinculado(s).`);
  if (analise.alertas > 0) motivos.push(`${analise.alertas} alerta(s) ativo(s) configurado(s) no fluxo.`);
  if (analise.copias > 0) motivos.push(`${analise.copias} cópia(s) de campo configurada(s).`);
  if (!analise.servicosVerificados) motivos.push('Não foi possível confirmar quais serviços usam o fluxo.');
  else if (incompleto) motivos.push('Parte dos serviços ou das OSs não pôde ser consultada.');
  if (analise.alertas === null) motivos.push('Os alertas não puderam ser consultados.');
  if (analise.copias === null) motivos.push('As cópias de campo não puderam ser consultadas.');

  if (os > 0 || ativos > 0) return { nivel: 'alto', rotulo: 'Impacto alto', motivos };
  if (incompleto) return { nivel: 'desconhecido', rotulo: 'Impacto não confirmado', motivos };
  if (analise.servicos.length || analise.alertas !== 0 || analise.copias !== 0) return { nivel: 'medio', rotulo: 'Atenção', motivos };
  return { nivel: 'baixo', rotulo: 'Impacto baixo', motivos: ['Nenhum serviço, OS aberta, alerta ou cópia de campo encontrado.'] };
}

/**
 * O que deve acontecer ao excluir. Cada "porquê" diz de onde veio: regra observada no ACTO,
 * dado do cliente atual ou inferência (o ACTO não informa o motivo técnico).
 */
export function preverResultado(analise) {
  const porques = [
    { origem: 'ACTO', texto: 'O ACTO trata a exclusão como anulação: exige um motivo e o envia junto com o código do fluxo.' },
    analise.inativosNaLista > 0
      ? { origem: 'Este cliente', texto: `A lista deste cliente mantém ${analise.inativosNaLista} fluxo(s) inativo(s): o ACTO continua mostrando fluxos fora de uso.` }
      : { origem: 'Este cliente', texto: 'Não há outros fluxos inativos carregados para comparar; o resultado será conferido após excluir.' },
    { origem: 'Inferência', texto: 'O motivo provável do arquivamento é preservar o histórico das OSs que já passaram pelo fluxo.' },
  ];

  const efeitos = [];
  const os = totalOsAbertas(analise.servicos);
  if (os > 0) efeitos.push(`Há ${os} OS(s) aberta(s). Confirme com o responsável se elas continuam andando depois da exclusão.`);
  if (analise.servicos.length) efeitos.push('Os serviços vinculados podem ficar sem fluxo ativo para abrir novas solicitações.');
  if (analise.alertas > 0) efeitos.push('Os alertas configurados no fluxo podem deixar de ser disparados.');
  efeitos.push('Os formulários usados pelas etapas não são excluídos junto.');

  return analise.fluxo.ativo === false
    ? { tipo: 'ja-inativo', titulo: 'Este fluxo já está inativo', resumo: 'O ACTO pode recusar ou apenas registrar o novo motivo.', porques, efeitos }
    : { tipo: 'arquivar', titulo: 'Previsão: será ARQUIVADO (inativado), não apagado', resumo: 'O fluxo deve sair de uso, mas continuar na consulta como inativo, com o motivo registrado.', porques, efeitos };
}

/**
 * Compara o fluxo antes e depois da chamada. `depois`: fluxo encontrado, `null` se não existe mais
 * ou `undefined` se a conferência falhou.
 */
export function classificarResultado({ antes, depois, erro = '' }) {
  if (depois === undefined || (depois && depois.ativo === null)) {
    return { resultado: 'incerto', texto: 'Não foi possível confirmar o resultado no ACTO. Confira o fluxo manualmente antes de tentar de novo.' };
  }
  if (depois === null) return { resultado: 'removido', texto: 'Excluído: o fluxo não aparece mais na consulta do ACTO.' };
  if (depois.ativo === false) {
    if (antes.ativo !== false) {
      const status = depois.descAtivo ? ` (status: ${depois.descAtivo})` : '';
      return { resultado: 'arquivado', texto: `Arquivado: o fluxo continua na consulta como inativo${status}.` };
    }
    return erro
      ? { resultado: 'recusado', texto: `O ACTO recusou: ${erro}` }
      : { resultado: 'ja-inativo', texto: 'O ACTO aceitou o pedido; o fluxo já estava inativo e continua assim.' };
  }
  return { resultado: 'recusado', texto: erro ? `O ACTO recusou: ${erro}` : 'O ACTO respondeu sem erro, mas o fluxo continua ativo.' };
}

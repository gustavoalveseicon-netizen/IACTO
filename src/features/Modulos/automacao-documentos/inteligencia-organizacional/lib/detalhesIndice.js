// Textos de situação do índice de vínculos (Ferramentas adicionais da Tela 2). Puros, sem DOM.

const ROTULOS_CONTAGEM = { integrantes: 'Integrantes', servicos: 'Serviços', entidades: 'Entidades', locais: 'Locais' };

export function textoStatusIndice({ erro, retrato, indexando, indice }, { comPercentual = false } = {}) {
  if (erro) return `Não foi possível montar o índice: ${erro}. Use “Atualizar índice” para tentar novamente.`;
  if (!retrato) return !indice && indexando ? 'Consultando as estruturas do cliente…' : '';
  if (!retrato.concluido) {
    const pct = comPercentual ? ` (${retrato.total ? Math.floor(retrato.feitas / retrato.total * 100) : 100}%)` : '';
    return `Indexando vínculos: ${retrato.feitas.toLocaleString('pt-BR')} de ${retrato.total.toLocaleString('pt-BR')} estruturas${pct}. Os resultados são parciais até a conclusão.`;
  }
  return `Índice completo: ${retrato.total.toLocaleString('pt-BR')} estruturas consultadas.`;
}

// Avisos de dado incompleto: nunca parecem um resultado completo.
export function textoAvisoIndice({ retrato, indice, desatualizado }, tipoPesquisado) {
  const partes = [];
  if (desatualizado) partes.push('Houve alterações nesta tela depois que o índice foi montado. Use “Atualizar índice” para refletir as mudanças.');
  if (retrato) {
    const indisponiveis = Object.entries(retrato.situacao).filter(([, s]) => s.indisponivel).map(([tipo]) => ROTULOS_CONTAGEM[tipo]);
    if (indisponiveis.length) partes.push(`A consulta de ${indisponiveis.join(', ')} não está disponível neste ambiente.`);
    const falhas = Object.entries(retrato.situacao).filter(([, s]) => !s.indisponivel && s.falhas > 0);
    if (falhas.length) partes.push('Algumas estruturas não responderam em: ' + falhas.map(([tipo, s]) => `${ROTULOS_CONTAGEM[tipo]} (${s.falhas.toLocaleString('pt-BR')})`).join(', ') + '.');
    if (retrato.semNome > 0) partes.push(`${retrato.semNome.toLocaleString('pt-BR')} registro(s) sem nome informado pelo ACTO não podem ser pesquisados.`);
  }
  if (indice && retrato?.concluido) {
    if (!indice.caminhos.hierarquiaInformada && indice.estruturas.length > 1) {
      partes.push('O ACTO não informou a estrutura superior; os caminhos mostram só o nome de cada estrutura.');
    }
    if (tipoPesquisado === 'Etapa' && !indice.temEtapas) {
      partes.push('A consulta de serviços do ACTO não informou etapas; nenhuma etapa pôde ser pesquisada.');
    }
  }
  return partes.join(' ');
}

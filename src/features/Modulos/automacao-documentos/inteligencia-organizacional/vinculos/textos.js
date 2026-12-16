const ROTULOS_TIPO = { integrantes: 'Integrantes', servicos: 'Serviços', entidades: 'Entidades', locais: 'Locais' };
const numero = n => n.toLocaleString('pt-BR');

export function textoStatus({ erro, retrato, indexando }) {
  if (erro) return 'Não foi possível montar o índice: ' + erro + '. Use “Atualizar índice” para tentar novamente.';
  if (!retrato) return indexando ? 'Consultando as estruturas do cliente…' : '';
  if (!retrato.concluido) {
    const pct = retrato.total ? Math.floor(retrato.feitas / retrato.total * 100) : 100;
    return `Indexando vínculos: ${numero(retrato.feitas)} de ${numero(retrato.total)} estruturas (${pct}%). Os resultados são parciais até a conclusão.`;
  }
  return `Índice completo: ${numero(retrato.total)} estruturas consultadas.`;
}

// Avisos de dado incompleto: nunca parecem um resultado completo.
export function textoAviso(retrato, tipo) {
  if (!retrato) return '';
  const partes = [];
  const indisponiveis = Object.entries(retrato.situacao).filter(([, s]) => s.indisponivel).map(([t]) => ROTULOS_TIPO[t]);
  if (indisponiveis.length) partes.push(`A consulta de ${indisponiveis.join(', ')} não está disponível neste ambiente.`);
  const falhas = Object.entries(retrato.situacao).filter(([, s]) => !s.indisponivel && s.falhas > 0);
  if (falhas.length) partes.push('Algumas estruturas não responderam em: ' + falhas.map(([t, s]) => `${ROTULOS_TIPO[t]} (${numero(s.falhas)})`).join(', ') + '.');
  if (retrato.semNome > 0) partes.push(`${numero(retrato.semNome)} registro(s) sem nome informado pelo ACTO não podem ser pesquisados.`);
  if (retrato.concluido) {
    const { indice } = retrato;
    if (!indice.caminhos.hierarquiaInformada && indice.estruturas.length > 1) {
      partes.push('O ACTO não informou a estrutura superior; os caminhos mostram só o nome de cada estrutura.');
    }
    if (tipo === 'Etapa' && !indice.temEtapas) {
      partes.push('A consulta de serviços do ACTO não informou etapas; nenhuma etapa pôde ser pesquisada.');
    }
  }
  return partes.join(' ');
}

export function notasCaminhos(retrato) {
  const notas = [];
  if (retrato && !retrato.concluido) notas.push('A indexação ainda está em andamento; esta lista pode estar incompleta.');
  if (retrato && !retrato.indice.caminhos.hierarquiaInformada && retrato.indice.estruturas.length > 1) {
    notas.push('O ACTO não informou a estrutura superior; cada caminho mostra só o nome da estrutura.');
  }
  return notas.join(' ');
}

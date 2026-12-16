const NOMES = {
  integrantes: 'integrantes únicos',
  agentesPublicos: 'agentes públicos únicos com e-mail no domínio sp.gov.br ou em seus subdomínios',
  servicos: 'serviços únicos',
  entidades: 'entidades únicas',
};

export const ORDEM_INDICADORES = [
  { id: 'estruturas', rotulo: 'Estruturas', cor: 'azul' },
  { id: 'integrantes', rotulo: 'Integrantes', cor: 'verde' },
  { id: 'agentesPublicos', rotulo: 'Agentes públicos', cor: 'ciano' },
  { id: 'servicos', rotulo: 'Serviços', cor: 'laranja' },
  { id: 'entidades', rotulo: 'Entidades', cor: 'roxo' },
];

// Estado de cada card a partir do retrato de `calcularTotais`.
// valor null = sem número ("—"); falha nunca vira zero.
export function descreverIndicadores(totais) {
  const vazio = { valor: null, dica: 'Calculando…', extra: '', carregando: true };
  if (!totais) return Object.fromEntries(ORDEM_INDICADORES.map(({ id }) => [id, vazio]));

  if (totais.erro) {
    const dica = 'Não foi possível carregar todas as estruturas do cliente: ' + totais.erro;
    return Object.fromEntries(ORDEM_INDICADORES.map(({ id }) => [id, { valor: null, dica, extra: 'erro', carregando: false }]));
  }

  const pct = totais.total ? Math.floor(totais.feitas / totais.total * 100) : 100;
  const saida = {
    estruturas: {
      valor: totais.estruturas,
      dica: 'Todas as estruturas do cliente, de todos os níveis (pai, filhas, netas…).',
      extra: '',
      carregando: false,
    },
  };
  for (const tipo of Object.keys(NOMES)) {
    const t = totais.totais[tipo];
    if (t.indisponivel) {
      saida[tipo] = {
        valor: null,
        dica: t.emailIndisponivel
          ? 'A consulta de integrantes não informou o campo de e-mail.'
          : `Consulta de ${NOMES[tipo].split(' ')[0]} indisponível neste ambiente.`,
        extra: 'indisponível',
        carregando: false,
      };
      continue;
    }
    saida[tipo] = {
      valor: t.valor,
      dica: `Total de ${NOMES[tipo]} (sem repetir por ID) em todas as estruturas do cliente, de todos os níveis.`
        + (t.parcial && !totais.calculando ? ' Algumas estruturas não responderam ou não informaram os dados necessários.' : ''),
      extra: totais.calculando ? `calculando… ${pct}%` : (t.parcial ? 'parcial' : ''),
      carregando: false,
    };
  }
  return saida;
}

// Avisos de dado parcial sobre os totais do topo e as contagens da tabela.
export function textoAvisoParcial(totais, parcialContagem) {
  const partes = [];
  if (totais?.erro) {
    partes.push('Os totais do topo não puderam ser calculados.');
  } else if (totais?.calculando) {
    partes.push(`Calculando os totais do cliente: ${totais.feitas.toLocaleString('pt-BR')} de ${totais.total.toLocaleString('pt-BR')} estruturas…`);
  } else if (totais && Object.values(totais.totais).some(t => t.parcial || t.indisponivel)) {
    partes.push('Alguns totais do topo estão incompletos: parte das estruturas não respondeu, não informou os dados necessários ou a consulta não está disponível neste ambiente.');
  }
  if (parcialContagem) partes.push('Algumas contagens da tabela não puderam ser obtidas e aparecem como “—”.');
  return partes.join(' ');
}

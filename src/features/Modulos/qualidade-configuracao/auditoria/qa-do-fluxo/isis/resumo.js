export const SEVERIDADES = {
  critica: { nome: 'Crítica', desconto: 30 },
  alta: { nome: 'Alta', desconto: 15 },
  media: { nome: 'Média', desconto: 5 },
  baixa: { nome: 'Baixa', desconto: 2 },
  informativa: { nome: 'Informativa', desconto: 0 },
};

const CATEGORIAS = [
  ['etapas', 'Etapas'], ['acoes', 'Ações e direcionamentos'], ['condicoes', 'Condições e regras'],
  ['estruturas', 'Estruturas'], ['alertas', 'Alertas'], ['eventos', 'Eventos'],
  ['dependencias', 'Dependências e vínculos'], ['integracoes', 'Integrações'],
  ['consultas', 'Consultas'], ['carregamento', 'Carregamento de dados'],
  ['campos', 'Formulários e campos'], ['copias', 'Cópias de campos'], ['unificacao', 'Unificação de campos'],
  ['responsabilidades', 'Responsabilidades'], ['gerais', 'Configurações gerais'],
  ['pdf', 'PDF e anexos'], ['outros', 'Outros apontamentos'],
];

function categoria(item, evidencia) {
  const [tipo, sub] = item.id.split(':');
  if (tipo === 'verificacao' || tipo === 'fonte') return sub;
  if (tipo === 'etapa') return 'etapas';
  if (tipo === 'acao') return 'acoes';
  if (tipo === 'condicao') return 'condicoes';
  if (tipo === 'campo' || tipo === 'formulario') return 'campos';
  if (tipo === 'integracao') return 'integracoes';
  if (tipo === 'vinculo-copia') return 'copias';
  if (tipo === 'qa') {
    const tipoQa = evidencia?.dados?.tipo;
    return { acoes: 'acoes', direcionamento: 'acoes', condicoes: 'condicoes',
      estruturas: 'estruturas', campos: 'campos', obrigatoriedade: 'campos',
      integracoes: 'integracoes', ambos: 'integracoes', copias: 'copias' }[tipoQa] || 'outros';
  }
  return 'outros';
}

export function organizarDiagnostico(resultado) {
  const evidencias = new Map((resultado.evidencias || []).map(e => [e.id, e]));
  const itens = new Map((resultado.itens || []).map(i => [i.id, i]));
  const etapas = new Map([...evidencias.values()].filter(e => e.tipo === 'etapa')
    .map(e => [String(e.etapa), e.dados]));
  const linhas = resultado.resultados.map(r => {
    const item = itens.get(r.id);
    const principal = item?.evidencias?.map(id => evidencias.get(id)).find(Boolean);
    const codigos = item?.etapas?.length ? item.etapas :
      principal?.dados?.etapas?.map(e => e.codEtapa) || (principal?.etapa != null ? [principal.etapa] : []);
    const locais = [...new Set(codigos.map(c => etapas.get(String(c)))
      .filter(Boolean).map(e => `${e.sequencia != null ? `Etapa ${e.sequencia} · ` : ''}${e.nome}`))];
    return { ...r, titulo: item?.titulo || 'Localização não informada', locais,
      contextoGeral: !!item && !codigos.length && /^(?:fonte:.*:geral|verificacao:gerais:geral)$/.test(item.id),
      categoria: item ? categoria(item, principal) : 'outros' };
  });
  const defeitos = linhas.filter(r => r.classificacao === 'defeito-confirmado');
  const desconhecido = linhas.some(r => !itens.has(r.id)) ||
    defeitos.some(r => !SEVERIDADES[r.severidade] || !['sim', 'nao'].includes(r.impactoCliente));
  const percentual = Math.max(0, 100 - defeitos.reduce((n, r) => n + (SEVERIDADES[r.severidade]?.desconto ?? 0), 0));
  const pendencias = linhas.some(r => ['investigar', 'inconclusivo'].includes(r.classificacao));
  const bloqueioCliente = defeitos.some(r => r.impactoCliente === 'sim');
  const situacao = bloqueioCliente || percentual < 95 ? 'Não aprovado' :
    !linhas.length || resultado.parcial || pendencias || desconhecido ? 'Em investigação' : 'Aprovado na configuração avaliada';
  const categorias = CATEGORIAS.map(([id, nome]) => {
    const encontrados = linhas.filter(r => r.categoria === id);
    const estado = !encontrados.length ? 'Não avaliado' :
      encontrados.some(r => r.classificacao === 'defeito-confirmado') ? 'Com defeito' :
        resultado.parcial || encontrados.some(r => ['investigar', 'inconclusivo'].includes(r.classificacao)) ? 'Em investigação' : 'Aprovado';
    return { id, nome, estado, total: encontrados.length };
  });
  return { linhas, percentual, situacao, categorias, bloqueioCliente, desconhecido };
}

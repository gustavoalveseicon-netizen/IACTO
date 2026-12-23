const CHAVE_HISTORICO = 'iactoNavigation';
const CATEGORIA_AUTOMACAO = 'Automação & Documentos';
const ROTULOS_DE_NAVEGACAO = [
  'Home',
  'Solicitações',
  'Qualidade & Configuração',
  'Monitoração & Saúde do Ambiente',
  CATEGORIA_AUTOMACAO,
  'Organização de Tarefas',
  'Monitoração',
  'Monitoração de API',
  'Saúde do Ambiente',
  'Acompanhamento de OSs',
  'Operação',
  'Painel de Acompanhamento',
  'Ações em Lote',
  'Auditoria',
  'QA do fluxo',
  'Implantação IA',
  'Automação',
  'Coleta de Dados',
  'Inteligência Organizacional',
  'Verificação de Cadastro',
  'Verificação de OS duplicada',
  'Exclusão de Fluxo em lote',
  'Administração',
  'Configuração da conta',
];
const ROTULO_POR_SLUG = new Map(ROTULOS_DE_NAVEGACAO.map((rotulo) => [slugify(rotulo), rotulo]));

function estadoBase(historyState) {
  return historyState && typeof historyState === 'object' && !Array.isArray(historyState)
    ? historyState
    : {};
}

function slugify(rotulo) {
  return rotulo.normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/\s*&\s*/g, '&')
    .replace(/[^a-z0-9&]+/g, '-')
    .replace(/^-|-$/g, '');
}

export function lerNavegacaoDoHistorico(historyState) {
  const navigation = historyState?.[CHAVE_HISTORICO];
  if (!navigation || typeof navigation.current !== 'string') return null;
  if (navigation.parentCategory != null && typeof navigation.parentCategory !== 'string') return null;
  return { current: navigation.current, parentCategory: navigation.parentCategory ?? null };
}

export function lerNavegacaoDaUrl(href) {
  const url = new URL(href, 'http://localhost');
  const telaLegada = url.searchParams.get('tela');
  if (telaLegada) {
    return { current: telaLegada, parentCategory: url.searchParams.get('categoria') || null };
  }

  const segmentos = url.pathname.split('/').filter(Boolean).map((segmento) => {
    try {
      return decodeURIComponent(segmento);
    } catch {
      return null;
    }
  });
  if (segmentos.some((segmento) => segmento === null)) return null;
  if (segmentos.length === 0) return { current: 'Home', parentCategory: null };

  const rotulos = segmentos.map((segmento) => ROTULO_POR_SLUG.get(segmento));
  if (rotulos.some((rotulo) => !rotulo)) return null;
  if (rotulos.length === 1) return { current: rotulos[0], parentCategory: null };
  if (rotulos.length === 2) {
    return { current: rotulos[1], parentCategory: rotulos[0] };
  }
  if (rotulos.length === 3 && rotulos[0] === CATEGORIA_AUTOMACAO && rotulos[1] === 'Automação') {
    return { current: rotulos[2], parentCategory: 'Automação' };
  }
  if (rotulos.length === 3 && rotulos[0] === 'Qualidade & Configuração' && rotulos[1] === 'Auditoria') {
    return { current: rotulos[2], parentCategory: 'Auditoria' };
  }
  return null;
}

export function obterNavegacaoInicial(history, href) {
  return lerNavegacaoDoHistorico(history.state)
    || lerNavegacaoDaUrl(href)
    || { current: 'Home', parentCategory: null };
}

function caminhoDaNavegacao(navigation) {
  if (navigation.current === 'Home' && !navigation.parentCategory) return '/';

  const segmentos = navigation.parentCategory === 'Auditoria'
    ? ['Qualidade & Configuração', 'Auditoria', navigation.current]
    : navigation.parentCategory === 'Automação'
    ? [CATEGORIA_AUTOMACAO, 'Automação', navigation.current]
    : navigation.parentCategory
      ? [navigation.parentCategory, navigation.current]
      : [navigation.current];
  return `/${segmentos.map(slugify).join('/')}`;
}

function urlDaNavegacao(href, navigation) {
  const url = new URL(href, 'http://localhost');
  url.searchParams.delete('tela');
  url.searchParams.delete('categoria');
  url.pathname = caminhoDaNavegacao(navigation);
  url.hash = '';
  return `${url.pathname}${url.search}`;
}

export function inicializarHistorico(history, navigation, href) {
  history.replaceState({
    ...estadoBase(history.state),
    [CHAVE_HISTORICO]: navigation,
  }, '', urlDaNavegacao(href, navigation));
}

export function adicionarNavegacaoAoHistorico(history, navigation, href) {
  const anterior = lerNavegacaoDoHistorico(history.state);
  const url = urlDaNavegacao(href, navigation);
  if (anterior?.current === navigation.current && anterior.parentCategory === navigation.parentCategory) {
    history.replaceState({
      ...estadoBase(history.state),
      [CHAVE_HISTORICO]: navigation,
    }, '', url);
    return;
  }
  history.pushState({
    ...estadoBase(history.state),
    [CHAVE_HISTORICO]: navigation,
  }, '', url);
}

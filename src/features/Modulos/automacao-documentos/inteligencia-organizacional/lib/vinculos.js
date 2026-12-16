import { normalizar } from './texto.js';

// Pesquisa de vínculos em toda a organização.
// Funções puras: montam o índice (estrutura → integrantes, serviços, entidades,
// locais), pesquisam nele e resolvem o caminho hierárquico de cada estrutura.

export const TIPOS_PESQUISA = ['Integrante', 'Estrutura', 'Serviço', 'Etapa', 'Entidade', 'Local'];
export const MIN_TERMO = 2;

// Nomes dos campos das consultas do ACTO. Os primeiros de cada lista foram confirmados nas
// respostas reais da Osasco (HAR): Serviço/Etapa em `catalogo`/`etapa`/`tipoDesc`, Entidade em
// `razaoSocial`/`nomeFantasia`, Integrante em `nome`/`sobrenome`. Os demais são candidatos para
// outros ambientes; Local ainda não foi visto com dados reais. Usa-se o primeiro que existir.
// Registro sem nome não entra no índice (é contado em `semNome` para a tela avisar), nunca
// recebe um nome inventado.
const CAMPOS = {
  integrantes: { nome: ['nome', 'nomeUsuario', 'nomeCompleto', 'nomePessoa', 'nomeIntegrante'], sobrenome: ['sobrenome', 'sobrenomeUsuario'], alternativo: ['usuario', 'login'] },
  servicos: { nome: ['catalogo', 'nomeServico', 'servico', 'nomeFluxo', 'nomeCatalogo', 'descricaoServico', 'nome', 'descricao'], etapa: ['etapa', 'nomeEtapa', 'descricaoEtapa'], tipo: ['tipoDesc', 'tipoEtapa', 'nomeTipo', 'descricaoTipo', 'tipo'] },
  entidades: { nome: ['razaoSocial', 'nomeFantasia', 'nomeEntidade', 'entidade', 'nomeEntidadeNegocio', 'descricaoEntidade', 'nome', 'descricao'] },
  locais: { nome: ['nomeLocal', 'local', 'descricaoLocal', 'nome', 'descricao'] }
};

// O ACTO entrega o tipo da etapa como "ADMINISTRAR / EXECUTAR / ": tira a barra que sobra no fim.
export function limparTipo(texto) {
  return texto.replace(/[\s/]+$/, '').trim();
}

// Primeiro campo textual preenchido, sem diferenciar maiúsculas/minúsculas no nome do campo.
export function lerTexto(item, candidatos) {
  const chaves = new Map(Object.keys(item).map(chave => [chave.toLowerCase(), chave]));
  for (const candidato of candidatos) {
    const chave = chaves.get(candidato.toLowerCase());
    const valor = chave === undefined ? null : item[chave];
    if (typeof valor === 'string' && valor.trim()) return valor.trim();
  }
  return '';
}

function nomeDoIntegrante(item) {
  const { nome, sobrenome, alternativo } = CAMPOS.integrantes;
  const principal = lerTexto(item, nome);
  const familia = lerTexto(item, sobrenome);
  if (principal && familia && !normalizar(principal).includes(normalizar(familia))) return `${principal} ${familia}`;
  return principal || lerTexto(item, alternativo);
}

// Itens brutos de UM tipo numa estrutura → registros enxutos e sem repetição.
// `idDe(item)` é o identificador usado também nos totais do topo.
export function resumirRegistros(tipo, itens, idDe) {
  const vistos = new Set();
  const registros = [];
  let semNome = 0;
  for (const item of itens) {
    if (!item || typeof item !== 'object') continue;
    const id = idDe(item);
    const campos = CAMPOS[tipo];
    const nome = tipo === 'integrantes' ? nomeDoIntegrante(item) : lerTexto(item, campos.nome);
    if (!nome) { semNome++; continue; }
    const registro = { id, nome, nomeN: normalizar(nome) };
    if (tipo === 'integrantes') {
      // Sem nenhum ID conhecido, a mesma pessoa é reconhecida pelo nome.
      registro.chave = id.startsWith('j:') ? 'n:' + registro.nomeN : id;
    }
    if (tipo === 'servicos') {
      registro.etapa = lerTexto(item, campos.etapa);
      registro.etapaN = normalizar(registro.etapa);
      registro.tipo = limparTipo(lerTexto(item, campos.tipo));
    }
    const duplicidade = tipo === 'servicos' ? `${id}|${registro.etapaN}|${registro.tipo}` : (registro.chave || id);
    if (vistos.has(duplicidade)) continue;
    vistos.add(duplicidade);
    registros.push(registro);
  }
  return { registros, semNome };
}

// Caminho "raiz › … › estrutura" a partir do código da estrutura superior.
// Se o ACTO não informar a hierarquia, o caminho é só o nome da estrutura.
export function montarCaminhos(estruturas) {
  const porCodigo = new Map(estruturas.filter(e => e.codigo != null).map(e => [e.codigo, e]));
  const filhos = new Map();
  let hierarquiaInformada = false;
  for (const e of estruturas) {
    if (e.codigoPai != null && porCodigo.has(e.codigoPai)) {
      hierarquiaInformada = true;
      filhos.set(e.codigoPai, (filhos.get(e.codigoPai) || 0) + 1);
    }
  }
  const memoria = new Map();
  const caminho = estrutura => {
    if (memoria.has(estrutura)) return memoria.get(estrutura);
    const nomes = [];
    const vistos = new Set();
    let atual = estrutura;
    while (atual && !vistos.has(atual) && nomes.length < 50) { // vistos/limite: protege contra ciclo
      vistos.add(atual);
      nomes.unshift(atual.nome);
      atual = atual.codigoPai != null ? porCodigo.get(atual.codigoPai) : undefined;
    }
    memoria.set(estrutura, nomes);
    return nomes;
  };
  return { caminho, hierarquiaInformada, subordinadas: codigo => filhos.get(codigo) || 0 };
}

export function criarIndice(estruturas) {
  return {
    estruturas,
    caminhos: montarCaminhos(estruturas),
    dados: new Map(),          // codigo → { integrantes, servicos, entidades, locais }
    temEtapas: false
  };
}

// `registros` null = a consulta dessa estrutura falhou (≠ lista vazia).
export function definirDados(indice, codigo, tipo, registros) {
  let dados = indice.dados.get(codigo);
  if (!dados) {
    dados = { integrantes: undefined, servicos: undefined, entidades: undefined, locais: undefined };
    indice.dados.set(codigo, dados);
  }
  dados[tipo] = registros;
  if (tipo === 'servicos' && registros && registros.some(r => r.etapa)) indice.temEtapas = true;
}

export function termoValido(termo) {
  return normalizar(String(termo || '').trim()).length >= MIN_TERMO;
}

const ROTULOS_CONTAGEM = { integrantes: 'Integrantes', servicos: 'Serviços', entidades: 'Entidades', locais: 'Locais' };

function contagens(dados, tipos) {
  if (!dados) return '';
  return tipos.filter(tipo => Array.isArray(dados[tipo]))
    .map(tipo => `${ROTULOS_CONTAGEM[tipo]}: ${dados[tipo].length.toLocaleString('pt-BR')}`)
    .join(' · ');
}

// Pesquisa no índice atual (pode estar parcial enquanto as consultas terminam).
// Devolve null quando o termo é curto demais.
export function pesquisar(indice, { tipo = 'Todos', termo = '' } = {}) {
  if (!termoValido(termo)) return null;
  const tokens = normalizar(String(termo).trim()).split(/\s+/).filter(Boolean);
  const casa = texto => tokens.every(token => texto.includes(token));
  const quer = nome => tipo === 'Todos' || tipo === nome;
  const linhas = [];

  for (const estrutura of indice.estruturas) {
    const dados = estrutura.codigo == null ? null : indice.dados.get(estrutura.codigo);
    const base = { codigoEstrutura: estrutura.codigo, estrutura: estrutura.nome };

    if (quer('Estrutura') && casa(normalizar(`${estrutura.nome} ${estrutura.descricao || ''}`))) {
      const subordinadas = estrutura.codigo != null && indice.caminhos.hierarquiaInformada
        ? `Subordinadas: ${indice.caminhos.subordinadas(estrutura.codigo).toLocaleString('pt-BR')}` : '';
      linhas.push({ ...base, tipo: 'Estrutura', registro: estrutura.nome,
        relacionados: [subordinadas, contagens(dados, ['integrantes', 'servicos'])].filter(Boolean).join(' · ') });
    }
    if (!dados) continue;

    if (quer('Integrante')) {
      for (const r of dados.integrantes || []) {
        if (casa(r.nomeN)) {
          linhas.push({ ...base, tipo: 'Integrante', registro: r.nome, chave: r.chave,
            relacionados: contagens(dados, ['servicos', 'entidades', 'locais']) });
        }
      }
    }
    for (const r of dados.servicos || []) {
      const detalhe = [r.etapa && `Etapa: ${r.etapa}`, r.tipo && `Tipo: ${r.tipo}`].filter(Boolean).join(' · ');
      if (quer('Serviço') && casa(r.nomeN)) {
        linhas.push({ ...base, tipo: 'Serviço', registro: r.nome, relacionados: detalhe });
      }
      if (quer('Etapa') && r.etapa && casa(r.etapaN)) {
        linhas.push({ ...base, tipo: 'Etapa', registro: r.etapa,
          relacionados: [`Serviço: ${r.nome}`, r.tipo && `Tipo: ${r.tipo}`].filter(Boolean).join(' · ') });
      }
    }
    for (const [chave, rotulo] of [['entidades', 'Entidade'], ['locais', 'Local']]) {
      if (!quer(rotulo)) continue;
      for (const r of dados[chave] || []) {
        if (casa(r.nomeN)) {
          linhas.push({ ...base, tipo: rotulo, registro: r.nome, relacionados: contagens(dados, ['integrantes', 'servicos']) });
        }
      }
    }
  }

  const ordem = new Map(TIPOS_PESQUISA.map((nome, posicao) => [nome, posicao]));
  const comparar = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base', numeric: true });
  linhas.sort((a, b) => ordem.get(a.tipo) - ordem.get(b.tipo) || comparar(a.registro, b.registro) || comparar(a.estrutura, b.estrutura));

  return {
    linhas,
    integrantesUnicos: new Set(linhas.filter(l => l.tipo === 'Integrante').map(l => l.chave)).size,
    estruturas: new Set(linhas.map(l => l.codigoEstrutura ?? l.estrutura)).size
  };
}

// Todas as estruturas (com caminho completo) em que o integrante aparece.
export function estruturasDoIntegrante(indice, chave) {
  const encontradas = [];
  let nome = '';
  for (const estrutura of indice.estruturas) {
    if (estrutura.codigo == null) continue;
    const registro = indice.dados.get(estrutura.codigo)?.integrantes?.find(r => r.chave === chave);
    if (!registro) continue;
    nome = nome || registro.nome;
    encontradas.push({ codigo: estrutura.codigo, nome: estrutura.nome, caminho: indice.caminhos.caminho(estrutura) });
  }
  encontradas.sort((a, b) => a.caminho.join('\u0000').localeCompare(b.caminho.join('\u0000'), 'pt-BR', { sensitivity: 'base', numeric: true }));
  return { nome, estruturas: encontradas };
}

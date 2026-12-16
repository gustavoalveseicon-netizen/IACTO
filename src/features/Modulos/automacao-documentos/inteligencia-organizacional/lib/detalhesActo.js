import { extrairArray } from './estruturas.js';
import { limparTipo, lerTexto } from './vinculos.js';

// Conversão das respostas do ACTO para o que a Tela 2 mostra (funções puras, testáveis no Node).
// Nomes de campos conferidos nas respostas reais da Osasco (HAR). Registro sem nome não é
// exibido (a tela avisa quantos ficaram de fora); nada é inventado nem preenchido por suposição.

const MAX_PROFUNDIDADE = 100;     // protege contra árvore malformada

const texto = valor => (valor == null ? '' : String(valor).trim());
const marcado = valor => valor === true || valor === 1 || valor === '1';

function ordemDeCodigo(a, b) {
  const x = Number(a.id), y = Number(b.id);
  return Number.isFinite(x) && Number.isFinite(y) ? x - y : a.id.localeCompare(b.id, 'pt-BR', { numeric: true });
}

// `CarregarEstruturaTreeView`: árvore aninhada { id, label, description, children, grupoTrabalho,
// habDistribuicao }. Devolve a árvore que contém `codigo` (ou null). Irmãs em ordem crescente de
// código, a mesma ordem da tela do ACTO e da exportação.
export function lerArvore(dados, codigo) {
  const vistos = new Set();
  const converter = (bruto, profundidade) => {
    if (!bruto || typeof bruto !== 'object' || profundidade > MAX_PROFUNDIDADE) return null;
    const id = texto(bruto.id);
    if (!id || vistos.has(id)) return null;
    vistos.add(id);
    const filhos = (Array.isArray(bruto.children) ? bruto.children : [])
      .map(filho => converter(filho, profundidade + 1)).filter(Boolean).sort(ordemDeCodigo);
    return {
      id, paiId: texto(bruto.parentId), nome: texto(bruto.label) || '(sem nome)', descricao: texto(bruto.description),
      grupoTrabalho: marcado(bruto.grupoTrabalho), habDistribuicao: marcado(bruto.habDistribuicao), filhos
    };
  };
  const alvo = texto(codigo);
  const contem = (no, id) => no.id === id || no.filhos.some(filho => contem(filho, id));
  for (const bruto of extrairArray(dados)) {
    const raiz = converter(bruto, 0);
    if (raiz && (!alvo || contem(raiz, alvo))) return raiz;
  }
  return null;
}

// Cada lista devolve { linhas, semNome, recebidos }. `recebidos` = itens que o ACTO mandou.
function resumir(itens, ler) {
  const linhas = [];
  const vistos = new Set();
  let semNome = 0;
  for (const item of itens) {
    if (!item || typeof item !== 'object') continue;
    const linha = ler(item);
    if (!linha) { semNome++; continue; }
    if (linha.id != null) {
      if (vistos.has(linha.id)) continue;
      vistos.add(linha.id);
    }
    linhas.push(linha);
  }
  return { linhas, semNome, recebidos: itens.length };
}

const chave = (item, nomes) => {
  for (const nome of nomes) if (item[nome] != null && item[nome] !== '') return 'k:' + String(item[nome]);
  return null;
};

// Código numérico do ACTO (ou null): só ele permite alterar o registro, nunca um código inventado.
export function codigoNumerico(valor) {
  if (valor == null || valor === '' || typeof valor === 'boolean') return null;
  const numero = Number(valor);
  return Number.isSafeInteger(numero) && numero > 0 ? numero : null;
}

// Parâmetros que a tela original do ACTO envia ao remover um vínculo de local ou entidade: o próprio
// registro lido, menos os campos só de exibição. Valores vazios continuam indo (o ACTO envia ""), nulos não.
const OMITIR_LOCAL = ['nome', 'teste', 'telefone'];
const OMITIR_ENTIDADE = ['razaoSocial', 'cnpj', 'email'];
export function parametrosDeRemocao(item, omitir) {
  const saida = {};
  for (const [campo, valor] of Object.entries(item)) {
    if (omitir.includes(campo) || valor == null || typeof valor === 'object') continue;
    saida[campo] = valor;
  }
  return saida;
}

export function lerIntegrantes(itens) {
  return resumir(itens, item => {
    const nome = lerTexto(item, ['nome', 'nomeUsuario', 'nomeCompleto', 'nomePessoa']);
    const sobrenome = lerTexto(item, ['sobrenome', 'sobrenomeUsuario']);
    if (!nome && !sobrenome) return null;
    const perfil = item.perfilComercial ?? item.flgPerfComercial;
    const codUsuario = codigoNumerico(item.codUsuario);
    return {
      id: chave(item, ['codUsuario', 'idUsuario']) || ('n:' + nome + '|' + sobrenome),
      codUsuario, editavel: codUsuario != null,
      nome, sobrenome, perfilComercial: marcado(perfil), atribuivelGestor: marcado(item.atribuivelGestor)
    };
  });
}

// Uma linha por (serviço, etapa), como no ACTO. O tipo vem como "ADMINISTRAR / EXECUTAR / ".
export function lerServicos(itens) {
  return resumir(itens, item => {
    const servico = lerTexto(item, ['catalogo', 'nomeServico', 'servico', 'nomeCatalogo', 'nome', 'descricao']);
    if (!servico) return null;
    const etapa = lerTexto(item, ['etapa', 'nomeEtapa']);
    const tipo = limparTipo(lerTexto(item, ['tipoDesc', 'tipoEtapa', 'nomeTipo']));
    const codigo = chave(item, ['codCatalogo', 'codFluxo', 'codServico']) || ('n:' + servico);
    return { id: `${codigo}|${chave(item, ['codEtapa']) || etapa}|${tipo}`, codigoServico: codigo, servico, etapa, tipo };
  });
}

export function contarServicos(linhas) {
  return new Set(linhas.map(linha => linha.codigoServico)).size;
}

export function lerEntidades(itens) {
  return resumir(itens, item => {
    const razaoSocial = lerTexto(item, ['razaoSocial', 'nomeEntidade', 'entidade', 'nome']);
    const nomeFantasia = lerTexto(item, ['nomeFantasia']);
    if (!razaoSocial && !nomeFantasia) return null;
    const codContratoEntidade = codigoNumerico(item.codContratoEntidade);
    const remocao = parametrosDeRemocao(item, OMITIR_ENTIDADE);
    return {
      id: chave(item, ['codContratoEntidade', 'codEntidade']) || ('n:' + razaoSocial + '|' + nomeFantasia),
      codContratoEntidade, remocao,
      // Só dá para remover se o ACTO identifica a entidade E a estrutura a que ela pertence.
      editavel: codContratoEntidade != null && codigoNumerico(item.codEstrutura) != null,
      razaoSocial: razaoSocial || nomeFantasia, nomeFantasia: razaoSocial ? nomeFantasia : '',
      cnpj: lerTexto(item, ['cnpj']), email: lerTexto(item, ['email', 'eMail'])
    };
  });
}

// Local: uma resposta real de `PesquisarLocalPorEstrutura` traz codEstruturaLocal, codCliente, codEstrutura,
// codLocal, nome, telefone, ramal, endereco e nomeFantasia (sem número, bairro, cidade nem estado). Os demais
// campos do cadastro de locais (`Local/Pesquisar`) continuam como candidatos. Sem nome reconhecido, o
// registro não é exibido e a tela avisa.
export function lerLocais(itens) {
  return resumir(itens, item => {
    const nome = lerTexto(item, ['nome', 'nomeLocal', 'local', 'descricaoLocal', 'descricao']);
    if (!nome) return null;
    const endereco = [lerTexto(item, ['endereco', 'logradouro']), lerTexto(item, ['numero']), lerTexto(item, ['bairro'])].filter(Boolean).join(', ');
    const cidade = [lerTexto(item, ['cidade']), lerTexto(item, ['estado', 'uf'])].filter(Boolean).join(' / ');
    const codLocal = codigoNumerico(item.codLocal);
    return {
      id: chave(item, ['codLocal', 'idLocal', 'codEstruturaLocal']) || ('n:' + nome + '|' + endereco),
      codLocal, nome, endereco, cidade,
      remocao: parametrosDeRemocao(item, OMITIR_LOCAL),
      // Só dá para remover se o ACTO identifica o local E a estrutura a que ele pertence.
      editavel: codLocal != null && codigoNumerico(item.codEstrutura) != null
    };
  });
}

// Catálogos para escolher o que vincular (`Local/Pesquisar` e `Entidade/PesquisarFiltro`). Sem código
// numérico o item não pode ser vinculado, então é descartado.
export function lerLocaisDisponiveis(itens) {
  const vistos = new Set();
  const linhas = [];
  for (const item of itens) {
    if (!item || typeof item !== 'object') continue;
    const codigo = codigoNumerico(item.codLocal);
    const nome = lerTexto(item, ['nome', 'nomeLocal', 'local']);
    if (!codigo || !nome || vistos.has(codigo)) continue;
    vistos.add(codigo);
    linhas.push({ codigo, titulo: nome, detalhe: lerTexto(item, ['endereco', 'logradouro']), complemento: lerTexto(item, ['nomeFantasia']) });
  }
  return linhas;
}

export function lerEntidadesDisponiveis(itens) {
  const vistos = new Set();
  const linhas = [];
  for (const item of itens) {
    if (!item || typeof item !== 'object') continue;
    const codigo = codigoNumerico(item.codContratoEntidade);
    const razao = lerTexto(item, ['razaoSocial', 'nomeEntidade', 'entidade']);
    const fantasia = lerTexto(item, ['nomeFantasia']);
    if (!codigo || (!razao && !fantasia) || vistos.has(codigo)) continue;
    vistos.add(codigo);
    linhas.push({ codigo, titulo: razao || fantasia, detalhe: lerTexto(item, ['cnpj']), complemento: razao ? fantasia : '' });
  }
  return linhas;
}

export const LEITORES = { integrantes: lerIntegrantes, servicos: lerServicos, entidades: lerEntidades, locais: lerLocais };

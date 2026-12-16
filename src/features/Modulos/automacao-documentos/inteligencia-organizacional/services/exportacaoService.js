import { ErroHttp, actoGet } from './actoEstruturas.js';
import { DEFINICOES, emParalelo, idDoItem, listarTodas } from './estruturasService.js';
import { extrairArray } from '../lib/estruturas.js';
import { resumirRegistros } from '../lib/vinculos.js';
import {
  CONSULTA_DO_TIPO, LIMITE_LINHAS_ARQUIVO, TIPOS_EXPORTACAO,
  cabecalhoExportacao, linhasDoNo
} from '../lib/exportacao.js';

// Tela 1 · Etapa 3 · árvore completa e "Mapeando dados".
// Consulta o ACTO estrutura por estrutura (até 5 por vez, como a pesquisa de vínculos),
// monta o CSV aos poucos na ordem da árvore e devolve o(s) arquivo(s). Nada é inventado:
// consulta que falha vira aviso (planilha parcial), nunca um zero silencioso.

const FALHAS_PARA_DESISTIR = 5;     // mesma regra dos totais e da pesquisa de vínculos
const LINHAS_POR_PEDACO = 2000;
const ROTULO_CONSULTA = { integrantes: 'Integrantes', servicos: 'Serviços e Etapas', entidades: 'Entidades', locais: 'Locais' };

const esperar = milissegundos => new Promise(resolver => setTimeout(resolver, milissegundos));

// ── Árvore completa ──────────────────────────────────────────────────────────
//
// O endpoint de lista usado nos totais (`Estrutura/Pesquisar?estrutura=`) não traz a estrutura
// superior, então não serve para montar a hierarquia. Fontes, nesta ordem:
//   1. `Estrutura/PesquisarEstruturas`: lista plana em formato de árvore (jsTree) com TODAS as
//      estruturas do cliente; cada nó traz `li_attr.codestrutura` e `li_attr.codestruturapai`.
//   2. `Estrutura/CarregarEstruturaTreeView`, uma chamada por estrutura raiz que a fonte 1 não trouxe:
//      árvore aninhada `{ id, parentId, label, description, children }`.
//   3. A lista plana dos totais, sem hierarquia (a tela avisa que só as marcadas serão exportadas).
// Erro 401 sobe para a tela; qualquer outra falha passa para a fonte seguinte.

const texto = valor => (valor == null ? '' : String(valor).trim());
// "0", vazio ou ausente = sem estrutura superior (raiz).
const codigoOuNulo = valor => {
  const t = texto(valor);
  return !t || t === '0' || t === '#' ? null : t;
};

// Irmãs em ordem crescente de código (ordem de criação): é a mesma ordem da tela do ACTO.
function ordenar(estruturas) {
  return [...estruturas].sort((a, b) => {
    const x = Number(a.codigo), y = Number(b.codigo);
    return Number.isFinite(x) && Number.isFinite(y) ? x - y : String(a.codigo).localeCompare(String(b.codigo), 'pt-BR', { numeric: true });
  });
}

function estrutura(codigo, codigoPai, nome, descricao) {
  return { codigo, codigoPai: codigoPai === codigo ? null : codigoPai, nome: nome || '(sem nome)', descricao: descricao || null, criadaEm: null, integrantes: null, servicos: null };
}

// Fonte 1: nós jsTree → estruturas. Nó sem `li_attr.codestrutura` é ignorado.
export function lerJsTree(brutos) {
  const vistos = new Set();
  const saida = [];
  for (const no of brutos) {
    const atributos = no && typeof no === 'object' ? (no.li_attr || {}) : {};
    const chaves = new Map(Object.keys(atributos).map(chave => [chave.toLowerCase(), chave]));
    const ler = nome => atributos[chaves.get(nome)];
    const codigo = texto(ler('codestrutura'));
    if (!codigo || vistos.has(codigo)) continue;
    vistos.add(codigo);
    saida.push(estrutura(codigo, codigoOuNulo(ler('codestruturapai')), texto(no.text), texto(ler('descricao'))));
  }
  return ordenar(saida);
}

// Fonte 2: árvore aninhada → estruturas (a relação pai/filho vem do aninhamento).
export function lerTreeView(raizes) {
  const vistos = new Set();
  const saida = [];
  const visitar = (no, codigoPai, profundidade) => {
    if (!no || typeof no !== 'object' || profundidade > 100) return; // limite: protege contra ciclo
    const codigo = texto(no.id);
    if (!codigo || vistos.has(codigo)) return;
    vistos.add(codigo);
    saida.push(estrutura(codigo, codigoPai, texto(no.label), texto(no.description)));
    for (const filho of Array.isArray(no.children) ? no.children : []) visitar(filho, codigo, profundidade + 1);
  };
  for (const raiz of raizes) visitar(raiz, null, 0);
  return ordenar(saida);
}

function unir(listas) {
  const vistos = new Set();
  const saida = [];
  for (const lista of listas) {
    for (const item of lista) {
      if (vistos.has(item.codigo)) continue;
      vistos.add(item.codigo);
      saida.push(item);
    }
  }
  return ordenar(saida);
}

const q = codigo => '?codEstrutura=' + encodeURIComponent(codigo);

// `raizes` = estruturas pai da Tela 1 ({ codigo, nome }). Devolve { estruturas, origem, avisos }.
// Sem cache entre chamadas: a árvore é lida de novo a cada abertura da janela de exportação.
export async function carregarArvoreExportacao(sessao, cliente, raizes, { signal } = {}) {
  const codigos = raizes.map(raiz => raiz.codigo).filter(Boolean);

  const avisos = [];
  const partes = [];
  const fontes = new Set();
  const tentar = async (rotulo, acao) => {
    try {
      return await acao();
    } catch (erro) {
      if (signal?.aborted || (erro instanceof ErroHttp && erro.status === 401)) throw erro;
      avisos.push(`${rotulo}: ${(erro && erro.message) || 'falhou'}`);
      return null;
    }
  };

  // 1. Lista em formato de árvore, uma chamada para o cliente inteiro.
  if (codigos.length) {
    const nos = await tentar('PesquisarEstruturas', async () =>
      lerJsTree(extrairArray(await actoGet(sessao, '/api/Estrutura/PesquisarEstruturas' + q(codigos[0]), { signal }))));
    if (nos && nos.length) { partes.push(nos); fontes.add('jstree'); }
  }

  // 2. Raízes que a fonte 1 não trouxe: árvore aninhada, uma chamada por raiz.
  const presentes = new Set(partes.flat().map(item => item.codigo));
  const faltando = codigos.filter(codigo => !presentes.has(codigo));
  if (faltando.length) {
    const tarefas = faltando.map(codigo => async () => {
      const arvore = await tentar(`CarregarEstruturaTreeView ${codigo}`, async () =>
        lerTreeView(extrairArray(await actoGet(sessao, '/api/Estrutura/CarregarEstruturaTreeView' + q(codigo), { signal }))));
      if (arvore && arvore.length) { partes.push(arvore); fontes.add('treeview'); }
    });
    await emParalelo(tarefas, () => signal?.aborted);
  }

  let estruturas = unir(partes);
  // 3. Raiz sem hierarquia por nenhuma fonte: completa com a lista plana dos totais.
  const cobertas = new Set(estruturas.map(item => item.codigo));
  if (codigos.length && (!estruturas.length || codigos.some(codigo => !cobertas.has(codigo)))) {
    const plana = await tentar('Pesquisar', () => listarTodas(sessao, cliente));
    if (plana && plana.length) {
      estruturas = unir([estruturas, plana.filter(item => item.codigo != null)]);
      fontes.add('plana');
    }
  }

  const origem = fontes.has('jstree') ? 'jstree' : fontes.has('treeview') ? 'treeview' : 'plana';
  // Nenhuma fonte respondeu: a janela mostra o motivo e oferece "Tentar novamente".
  if (!estruturas.length && codigos.length) throw new Error(avisos.join(' · ') || 'o ACTO não devolveu nenhuma estrutura');
  return { estruturas, origem, avisos };
}

// ── Mapeando dados ───────────────────────────────────────────────────────────

// Falha que vale repetir: rede, tempo esgotado, 429 e erros 5xx. 401 e demais 4xx não.
// Erro sem status (rede/tempo esgotado do cliente HTTP) é transitório.
function transitoria(erro) {
  if (erro instanceof ErroHttp && typeof erro.status === 'number') {
    return erro.status >= 500 || erro.status === 429 || erro.status === 408;
  }
  return true;
}

function mensagemDoErro(erro) {
  const texto = String((erro && erro.message) || erro || 'erro desconhecido').replace(/\s+/g, ' ').trim();
  return texto.length > 140 ? texto.slice(0, 137) + '…' : texto;
}

// Uma consulta de UM tipo em UMA estrutura. Lança o erro real (com a mensagem do ACTO).
async function consultar(sessao, consulta, codigo, { tentativas, esperaBase, signal }) {
  const definicao = DEFINICOES[consulta];
  let ultimo;
  for (let tentativa = 0; tentativa <= tentativas; tentativa++) {
    try {
      const dados = await actoGet(sessao, definicao.caminho(codigo), { signal });
      const itens = extrairArray(dados);
      // Resposta de erro que o hub entregou como 200: não vira "lista vazia".
      if (!itens.length && dados && typeof dados === 'object' && !Array.isArray(dados)
        && (typeof dados.error === 'string' || typeof dados.erro === 'string')) {
        throw new Error(dados.error || dados.erro);
      }
      const { registros, semNome } = resumirRegistros(consulta, itens, item => idDoItem(item, definicao.ids));
      return { registros, semNome, recebidos: itens.length };
    } catch (erro) {
      ultimo = erro;
      if (signal?.aborted || !transitoria(erro) || tentativa === tentativas) break;
      await esperar(esperaBase * 2 ** tentativa);
    }
  }
  throw ultimo;
}

// Acumula as linhas em pedaços (Blob) para não segurar o arquivo inteiro como texto.
// Passou do limite de linhas do Excel, abre uma nova parte com o mesmo cabeçalho.
function criarEscritor(cabecalho, limite) {
  const partes = [];
  let atual = null;
  let buffer = [];
  const descarregar = () => {
    if (buffer.length && atual) { atual.pedacos.push(new Blob([buffer.join('')])); buffer = []; }
  };
  const abrir = () => {
    atual = { pedacos: [new Blob(['\uFEFF' + cabecalho + '\r\n'])], linhas: 0 };
    partes.push(atual);
  };
  return {
    adicionar(linhas) {
      for (const linha of linhas) {
        if (!atual || atual.linhas >= limite) { descarregar(); abrir(); }
        buffer.push(linha + '\r\n');
        atual.linhas++;
        if (buffer.length >= LINHAS_POR_PEDACO) descarregar();
      }
    },
    finalizar() {
      descarregar();
      return partes.map(parte => ({ linhas: parte.linhas, blob: new Blob(parte.pedacos, { type: 'text/csv;charset=utf-8' }) }));
    }
  };
}

// Executa o plano. `aoEvento(evento)` recebe:
//   { tipo: 'inicio', estruturas }  { tipo: 'progresso', feitas, total, linhas, atual }
//   { tipo: 'aviso', mensagem }     { tipo: 'raiz', indice, nome, contagens, avisos }
//   { tipo: 'verificando' }         { tipo: 'gerando' }
// `cancelado()` interrompe (devolve null, sem arquivo). 401 sobe para a tela.
// Resultado: { partes: [{ blob, linhas }], linhas, contagens, avisos, semDados, estruturas }.
export async function mapearExportacao(sessao, plano, {
  aoEvento = () => {}, cancelado = () => false, limiteLinhas = LIMITE_LINHAS_ARQUIVO,
  tentativas = 2, esperaBase = 500, signal
} = {}) {
  const { nos, raizes, niveis } = plano;
  const escritor = criarEscritor(cabecalhoExportacao(niveis), limiteLinhas);
  const contagens = Object.fromEntries(TIPOS_EXPORTACAO.map(tipo => [tipo, 0]));
  const situacao = {};      // consulta → { ok, falhas, desistiu, naoConsultadas }
  const semNome = {};       // consulta → registros sem nome (não exportáveis)
  const recebidos = {};     // consulta → itens que o ACTO devolveu (antes de descartar sem nome)
  const avisosPorRaiz = raizes.map(() => 0);
  const semRespostaPorRaiz = raizes.map(() => new Set());
  const restantes = raizes.map(raiz => raiz.nos);
  const resultados = new Array(nos.length);
  const prontos = new Array(nos.length).fill(false);
  let avisos = 0;
  let linhas = 0;
  let proximo = 0;
  let feitas = 0;
  let atual = '';
  let abortado = false;
  let erroAbortou = null;
  let servicosRecebidos = 0;

  const avisar = (mensagem, raiz = null) => {
    avisos++;
    if (raiz != null) avisosPorRaiz[raiz]++;
    aoEvento({ tipo: 'aviso', mensagem });
  };
  const parar = () => abortado || cancelado() || Boolean(signal?.aborted);

  aoEvento({ tipo: 'inicio', estruturas: nos.length });
  plano.avisos.forEach(mensagem => avisar(mensagem));

  const consultasDoNo = no => [...new Set([...no.tipos].filter(tipo => CONSULTA_DO_TIPO[tipo]).map(tipo => CONSULTA_DO_TIPO[tipo]))];

  // O andamento conta consultas, não estruturas: uma estrutura grande ou com tentativas
  // repetidas não deixa a barra parada até terminar todas as suas consultas.
  const consultasTotal = nos.reduce((soma, no) => soma + consultasDoNo(no).length, 0);
  let consultasFeitas = 0;
  let emAndamento = 0;
  const emitirProgresso = () => aoEvento({
    tipo: 'progresso', feitas, total: nos.length, linhas, atual, consultas: consultasFeitas, consultasTotal, emAndamento
  });

  const concluirRaiz = indice => {
    const resumo = Object.fromEntries(TIPOS_EXPORTACAO.map(tipo => [tipo, 0]));
    for (const no of nos) {
      if (no.raiz !== indice) continue;
      for (const tipo of TIPOS_EXPORTACAO) resumo[tipo] += no.contagem?.[tipo] || 0;
    }
    // Tipos sem resposta não aparecem como "0": a tela mostra que não foram encontrados.
    const semResposta = TIPOS_EXPORTACAO.filter(tipo => semRespostaPorRaiz[indice].has(CONSULTA_DO_TIPO[tipo]));
    aoEvento({ tipo: 'raiz', indice, nome: raizes[indice].nome, contagens: resumo, avisos: avisosPorRaiz[indice], semResposta });
  };

  // Escreve, na ordem da árvore, as estruturas já consultadas.
  const descarregarProntos = () => {
    while (proximo < nos.length && prontos[proximo]) {
      const no = nos[proximo];
      const { linhas: novas, contagens: parcial } = linhasDoNo(no, resultados[proximo], niveis);
      resultados[proximo] = undefined;
      no.contagem = parcial;
      escritor.adicionar(novas);
      linhas += novas.length;
      for (const tipo of TIPOS_EXPORTACAO) contagens[tipo] += parcial[tipo];
      proximo++;
      if (--restantes[no.raiz] === 0) concluirRaiz(no.raiz);
    }
    emitirProgresso();
  };

  const tarefas = nos.map((no, indice) => async () => {
    const dados = {};
    for (const consulta of consultasDoNo(no)) {
      if (parar()) return;
      const s = situacao[consulta] ||= { ok: 0, falhas: 0, desistiu: false, naoConsultadas: 0 };
      if (s.desistiu) { s.naoConsultadas++; semRespostaPorRaiz[no.raiz].add(consulta); consultasFeitas++; continue; }
      atual = `${no.estrutura.nome} · ${ROTULO_CONSULTA[consulta]}`;
      emAndamento++;
      emitirProgresso();
      try {
        const resposta = await consultar(sessao, consulta, no.estrutura.codigo, { tentativas, esperaBase, signal });
        if (parar()) return;
        s.ok++;
        dados[consulta] = resposta;
        recebidos[consulta] = (recebidos[consulta] || 0) + resposta.recebidos;
        semNome[consulta] = (semNome[consulta] || 0) + resposta.semNome;
        if (consulta === 'servicos') servicosRecebidos += resposta.registros.length;
      } catch (erro) {
        if (erro instanceof ErroHttp && erro.status === 401) {
          erroAbortou = erro;
          abortado = true;
          return;
        }
        if (parar()) return;
        s.falhas++;
        semRespostaPorRaiz[no.raiz].add(consulta);
        avisar(`${no.estrutura.nome} · ${ROTULO_CONSULTA[consulta]}: ${mensagemDoErro(erro)}`, no.raiz);
        if (s.ok === 0 && s.falhas >= FALHAS_PARA_DESISTIR) {
          s.desistiu = true;
          avisar(`Consulta de ${ROTULO_CONSULTA[consulta]} sem nenhuma resposta nas ${FALHAS_PARA_DESISTIR} primeiras estruturas: indisponível neste ambiente e ignorada nas demais.`);
        }
      } finally {
        emAndamento--;
        consultasFeitas++;
      }
    }
    resultados[indice] = dados;
    prontos[indice] = true;
    feitas++;
    descarregarProntos();
  });

  await emParalelo(tarefas, parar);
  if (erroAbortou) throw erroAbortou;
  if (cancelado() || signal?.aborted) return null;

  // Avisos de conjunto, só depois de todas as estruturas.
  for (const [consulta, s] of Object.entries(situacao)) {
    if (s.naoConsultadas > 0) {
      avisar(`${ROTULO_CONSULTA[consulta]}: ${s.naoConsultadas.toLocaleString('pt-BR')} estrutura(s) não foram consultadas porque a consulta está indisponível.`);
    }
  }
  for (const [consulta, quantidade] of Object.entries(semNome)) {
    if (quantidade > 0) {
      avisar(`${quantidade.toLocaleString('pt-BR')} registro(s) de ${ROTULO_CONSULTA[consulta]} sem nome informado pelo ACTO não puderam ser exportados.`);
    }
  }
  const querEtapas = nos.some(no => no.tipos.has('Etapa'));
  if (querEtapas && contagens.Etapa === 0 && servicosRecebidos > 0) {
    avisar('A consulta de serviços do ACTO não informou etapas; nenhuma etapa pôde ser exportada.');
  }
  raizes.forEach((raiz, indice) => { if (raiz.nos === 0) concluirRaiz(indice); });

  // Tipo marcado que o ACTO respondeu vazio em TODAS as estruturas (sem falha de consulta).
  // Não é erro: a coluna fica vazia e a tela avisa antes de finalizar. Quando o ACTO devolveu
  // registros que não puderam ser exportados (sem nome, sem etapas), o aviso próprio já cobre.
  aoEvento({ tipo: 'verificando' });
  const pedidos = new Set(nos.flatMap(no => [...no.tipos]));
  const semDados = TIPOS_EXPORTACAO.filter(tipo => {
    const consulta = CONSULTA_DO_TIPO[tipo];
    return consulta && pedidos.has(tipo) && contagens[tipo] === 0
      && (situacao[consulta]?.falhas || 0) === 0 && (recebidos[consulta] || 0) === 0;
  });

  aoEvento({ tipo: 'gerando' });
  const partes = escritor.finalizar();
  return { partes, linhas, contagens, avisos, semDados, estruturas: nos.length };
}

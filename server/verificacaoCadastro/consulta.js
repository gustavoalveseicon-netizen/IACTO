import { ErroActo } from '../acto.js';
import { agregarClientes } from '../../src/features/Modulos/automacao-documentos/verificacao-cadastro/lib/agregacao.js';
import { correspondencia, exibirCpf, exibirEmail, formatarCpf } from '../../src/features/Modulos/automacao-documentos/verificacao-cadastro/lib/validacao.js';
import { extrairArray, normalizarLista } from '../../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/estruturas.js';
import { montarCaminhos } from '../../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/vinculos.js';

// Consulta de cadastro em UM ambiente ACTO, cliente por cliente. Duas fontes confirmadas nas capturas:
//  1) a busca de usuários do cliente (`Estrutura/PesquisarUsuarios`), que acha quem não está em estrutura nenhuma;
//  2) a lista de integrantes de cada estrutura (`PesquisarUsuariosPorEstrutura`), que também dá os vínculos.
// "Não encontrado" só sai quando a varredura do cliente respondeu inteira; qualquer falha vira "não verificado".

const PARALELO_ESTRUTURAS = 5;
const PARALELO_CLIENTES = 2;
const FALHAS_PARA_DESISTIR = 5;
const PRAZO_ESTRUTURA_MS = 20000;
const MAX_ESTRUTURAS_POR_PESSOA = 200;
const LISTA_TODAS = '/api/Estrutura/Pesquisar?estrutura=';
const INTEGRANTES = (codigo) => `/api/Estrutura/PesquisarUsuariosPorEstrutura?codEstrutura=${encodeURIComponent(codigo)}`;
const BUSCA_USUARIOS = (codigo, termo) => `/api/Estrutura/PesquisarUsuarios?codEstrutura=${encodeURIComponent(codigo)}&nome=${encodeURIComponent(termo)}`;

export const GRUPOS_INDISPONIVEIS = {
  estado: 'nao_consultado',
  motivo: 'Nenhuma API autorizada para listar grupos e permissões de uma pessoa foi confirmada neste ambiente.',
};

const idDoCliente = (cliente) => String(cliente?.id ?? cliente?.valor ?? '');
const nomeDoCliente = (cliente) => cliente?.chave || `Cliente ${idDoCliente(cliente)}`;

async function emParalelo(tarefas, limite, deveParar = () => false) {
  let proxima = 0;
  const trabalhador = async () => {
    while (proxima < tarefas.length && !deveParar()) await tarefas[proxima++]();
  };
  await Promise.all(Array.from({ length: Math.min(limite, tarefas.length) }, trabalhador));
}

function sinalComPrazo(signal, timeoutMs) {
  const prazo = AbortSignal.timeout(timeoutMs);
  return signal ? AbortSignal.any([signal, prazo]) : prazo;
}

function clientesDaSessao(sessao) {
  const vistos = new Set();
  return (sessao.clientes || []).filter((cliente) => {
    const id = idDoCliente(cliente);
    if (!id || vistos.has(id)) return false;
    vistos.add(id);
    return true;
  });
}

// Login com a mesma credencial. Devolve { sessao } ou { falha: { estado, motivo } }.
async function entrar({ acto, ambiente, usuario, senha, signal }) {
  try {
    return { sessao: await acto.entrar(usuario, senha, ambiente) };
  } catch (erro) {
    if (signal?.aborted) throw erro;
    if (erro instanceof ErroActo && erro.status === 400) throw erro;
    if (erro instanceof ErroActo && erro.status === 401) {
      return { falha: { estado: 'acesso_necessario', motivo: 'As credenciais informadas não foram aceitas neste ambiente. Isso não indica que a pessoa não tem cadastro.' } };
    }
    return { falha: { estado: 'nao_verificado', motivo: 'O ambiente não respondeu ao acesso. Tente novamente mais tarde.' } };
  }
}

// Tentativa de login em um ambiente, sem consultar ninguém: mostra de imediato onde há acesso e quais clientes existem.
export async function listarAcessos({ acto, ambiente, usuario, senha, signal }) {
  const { sessao, falha } = await entrar({ acto, ambiente, usuario, senha, signal });
  if (falha) return { ambiente, estado: falha.estado === 'acesso_necessario' ? 'acesso_necessario' : 'indisponivel', motivo: falha.motivo, clientes: [] };
  const clientes = clientesDaSessao(sessao).map((cliente) => ({ id: idDoCliente(cliente), nome: nomeDoCliente(cliente) }));
  return { ambiente, estado: 'ok', motivo: clientes.length ? '' : 'A conta não tem clientes disponíveis neste ambiente.', clientes };
}

function registrar(pessoas, usuario, tipo, estrutura, caminhos, incluirEstruturas) {
  const chave = String(usuario.codUsuario ?? usuario.cpf ?? usuario.email ?? `${usuario.nome}|${usuario.sobrenome}`);
  const email = exibirEmail(usuario.email);
  const pessoa = pessoas.get(chave) || {
    nome: [usuario.nome, usuario.sobrenome].filter((valor) => typeof valor === 'string' && valor.trim()).join(' ').replace(/\s+/g, ' ').trim() || 'Nome não informado',
    cpf: exibirCpf(usuario.cpf),
    email: email === '—' ? exibirEmail(usuario.emailConcatenado) : email,
    exata: tipo === 'exata',
    estruturas: [],
  };
  if (tipo === 'exata') pessoa.exata = true;
  if (estrutura && incluirEstruturas && pessoa.estruturas.length < MAX_ESTRUTURAS_POR_PESSOA && !pessoa.estruturas.some((item) => item.codigo === estrutura.codigo)) {
    pessoa.estruturas.push({ codigo: estrutura.codigo, nome: estrutura.nome, caminho: caminhos.caminho(estrutura), gestor: Number(usuario.atribuivelGestor) === 1 });
  }
  pessoas.set(chave, pessoa);
}

function termosDeBusca(criterio) {
  const termos = criterio.tipo === 'cpf' ? [formatarCpf(criterio.valor), criterio.valor]
    : criterio.tipo === 'email' ? [criterio.valor]
      : [criterio.valor, ...criterio.valor.split(' ').filter((termo) => termo.length >= 3).sort((a, b) => b.length - a.length).slice(0, 1)];
  return [...new Set(termos.map((termo) => termo.toLowerCase()))].filter((termo) => termo.length >= 3);
}

// Consulta UM cliente com a sessão já autenticada no ambiente (cada cliente usa uma cópia da sessão).
async function consultarCliente({ acto, sessaoBase, cliente, criterio, incluirEstruturas, signal, aoProgresso, timeoutEstruturaMs }) {
  const id = idDoCliente(cliente);
  const nome = nomeDoCliente(cliente);
  const base = { id, nome };
  const sessao = { ...sessaoBase };
  try {
    if (!sessao.preScoped) await acto.selecionarCliente(sessao, id);
    else sessao.clientId = sessao.clientId || id;
    const lista = normalizarLista(extrairArray(await acto.consultar(sessao, LISTA_TODAS, 'GET', undefined, signal))).filter((estrutura) => estrutura.codigo != null);
    if (!lista.length) return { ...base, estado: 'nao_verificado', motivo: 'O cliente não retornou estruturas para pesquisar.', correspondencias: [], parcial: true };
    const caminhos = montarCaminhos(lista);
    const pessoas = new Map();
    const basta = () => pessoas.size > 0 && !incluirEstruturas && criterio.tipo !== 'nome';

    // Fonte 1: busca de usuários do cliente (falha aqui não impede a varredura das estruturas).
    for (const termo of termosDeBusca(criterio)) {
      if (basta()) break;
      try {
        const achados = extrairArray(await acto.consultar(sessao, BUSCA_USUARIOS(lista[0].codigo, termo), 'GET', undefined, signal));
        for (const usuario of achados) {
          const tipo = correspondencia(criterio, usuario);
          if (tipo) registrar(pessoas, usuario, tipo, null, caminhos, incluirEstruturas);
        }
      } catch (erro) {
        if (signal?.aborted) throw erro;
        if (erro instanceof ErroActo && erro.status === 401) throw erro;
      }
    }

    // Fonte 2: integrantes de cada estrutura.
    let ok = 0;
    let falhas = 0;
    let feitas = 0;
    let parar = basta();
    let sessaoInvalida = null;
    aoProgresso({ clienteId: id, feitas: 0, total: lista.length });
    const tarefas = lista.map((estrutura) => async () => {
      if (parar) return;
      try {
        const signalEstrutura = sinalComPrazo(signal, timeoutEstruturaMs);
        const integrantes = extrairArray(await acto.consultar(sessao, INTEGRANTES(estrutura.codigo), 'GET', undefined, signalEstrutura));
        ok++;
        for (const usuario of integrantes) {
          const tipo = correspondencia(criterio, usuario);
          if (!tipo) continue;
          registrar(pessoas, usuario, tipo, estrutura, caminhos, incluirEstruturas);
          if (basta()) parar = true;
        }
      } catch (erro) {
        if (signal?.aborted) throw erro;
        if (erro instanceof ErroActo && erro.status === 401) { sessaoInvalida = erro; parar = true; return; }
        falhas++;
        if (ok === 0 && falhas >= FALHAS_PARA_DESISTIR) parar = true;
      } finally {
        feitas++;
        aoProgresso({ clienteId: id, feitas, total: lista.length });
      }
    });
    await emParalelo(tarefas, PARALELO_ESTRUTURAS, () => parar);
    if (sessaoInvalida) throw sessaoInvalida;

    const completo = falhas === 0 && (feitas === lista.length || basta());
    const correspondencias = [...pessoas.values()];
    if (correspondencias.length) {
      return { ...base, estado: 'encontrado', motivo: completo ? 'Cadastro localizado neste cliente.' : 'Cadastro localizado, mas algumas estruturas não responderam.', correspondencias, parcial: !completo };
    }
    if (completo) return { ...base, estado: 'nao_encontrado', motivo: 'Consulta concluída neste cliente, sem correspondência.', correspondencias: [], parcial: false };
    return { ...base, estado: 'nao_verificado', motivo: `${falhas} consulta(s) de estrutura não responderam; nenhuma conclusão sobre este cliente.`, correspondencias: [], parcial: true };
  } catch (erro) {
    if (signal?.aborted) throw erro;
    return { ...base, estado: 'nao_verificado', motivo: 'Não foi possível consultar este cliente agora.', correspondencias: [], parcial: true };
  }
}

// Resultado final de um ambiente (nunca lança por falha do ACTO). `clienteId` limita a nova tentativa a um cliente.
// Eventos: aoClientes(lista de clientes), aoProgresso({clienteId, feitas, total}), aoCliente(resultado do cliente).
export async function consultarAmbiente({
  acto, ambiente, usuario, senha, criterio, incluirEstruturas = false, incluirGrupos = false, clienteId = null,
  signal, aoClientes = () => {}, aoProgresso = () => {}, aoCliente = () => {}, timeoutEstruturaMs = PRAZO_ESTRUTURA_MS,
}) {
  const base = { ambiente, grupos: incluirGrupos ? GRUPOS_INDISPONIVEIS : undefined };
  aoProgresso({ fase: 'login' });
  const { sessao, falha } = await entrar({ acto, ambiente, usuario, senha, signal });
  if (falha) return { ...base, ...falha };

  let clientes = clientesDaSessao(sessao);
  if (clienteId != null) clientes = clientes.filter((cliente) => idDoCliente(cliente) === String(clienteId));
  if (!clientes.length) return { ...base, estado: 'nao_verificado', motivo: 'A conta não tem este cliente disponível no ambiente.', clientes: [] };
  aoClientes(clientes.map((cliente) => ({ id: idDoCliente(cliente), nome: nomeDoCliente(cliente) })));

  const resultados = [];
  const tarefas = clientes.map((cliente) => async () => {
    if (signal?.aborted) throw new ErroActo('Consulta cancelada.', 499);
    const resultado = await consultarCliente({ acto, sessaoBase: sessao, cliente, criterio, incluirEstruturas, signal, aoProgresso, timeoutEstruturaMs });
    resultados.push(resultado);
    aoCliente(resultado);
  });
  await emParalelo(tarefas, PARALELO_CLIENTES);
  const ordem = new Map(clientes.map((cliente, indice) => [idDoCliente(cliente), indice]));
  resultados.sort((a, b) => ordem.get(a.id) - ordem.get(b.id));
  return { ...base, ...agregarClientes(resultados, criterio.tipo), clientes: resultados };
}

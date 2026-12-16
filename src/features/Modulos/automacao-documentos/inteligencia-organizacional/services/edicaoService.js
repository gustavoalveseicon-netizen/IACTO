import { ErroHttp, actoEnviar, actoGet } from './actoEstruturas.js';
import { extrairArray } from '../lib/estruturas.js';
import { codigoNumerico } from '../lib/detalhesActo.js';

// Tela 2 · gravações no ACTO, pela sessão do próprio usuário. Cada função segue o contrato observado nas capturas do
// ACTO ou, quando indicado, o código da tela original dele. NENHUMA gravação é repetida automaticamente: repetir poderia
// duplicar ou reaplicar uma alteração. Depois de qualquer tentativa a tela relê o estado no ACTO, que é quem diz o que
// de fato aconteceu.

// `incerto` = não dá para afirmar se o ACTO aplicou a alteração (falha de rede, tempo esgotado, erro 5xx ou
// resposta fora do formato). Recusa explícita do ACTO (4xx, inclusive 422/result:false) não é incerta.
export class ErroGravacao extends Error {
  constructor(mensagem, { incerto = false } = {}) {
    super(mensagem);
    this.incerto = incerto;
  }
}

function exigirCodigo(valor, rotulo) {
  const codigo = codigoNumerico(valor);
  if (!codigo) throw new ErroGravacao(`Código inválido (${rotulo}); nada foi enviado ao ACTO.`);
  return codigo;
}

async function enviar(sessao, metodo, caminho, { consulta, corpo } = {}) {
  let dados;
  try {
    dados = await actoEnviar(sessao, metodo, caminho, { consulta, corpo });
  } catch (erro) {
    // 401 sobe como está: a tela volta ao login.
    if (erro instanceof ErroHttp) {
      if (erro.status === 401) throw erro;
      if (erro.status != null) throw new ErroGravacao(erro.message, { incerto: erro.status >= 500 });
    }
    throw new ErroGravacao('Sem resposta do ACTO (rede ou tempo esgotado). Não dá para afirmar se a alteração foi aplicada.', { incerto: true });
  }
  if (!dados || typeof dados !== 'object') throw new ErroGravacao('O ACTO devolveu uma resposta vazia.', { incerto: true });
  if (dados.result === false) throw new ErroGravacao(dados.message || dados.error || 'O ACTO recusou a alteração.');
  if (dados.result !== true) throw new ErroGravacao('O ACTO devolveu uma resposta fora do formato esperado.', { incerto: true });
  return dados;
}

const parametros = valores => new URLSearchParams(Object.entries(valores).filter(([, valor]) => valor != null).map(([campo, valor]) => [campo, String(valor)])).toString();

// ── Estrutura ──

// POST Estrutura/Validar. `data: true` = nome livre; `data: false` = o ACTO recusa o nome ("Nome já existe").
// Para estrutura nova o código é 0.
export async function validarNome(sessao, { codEstrutura, nome, descricao }) {
  const corpo = { codEstrutura: codEstrutura === 0 ? 0 : exigirCodigo(codEstrutura, 'estrutura'), nome };
  if (descricao !== undefined) corpo.descricao = descricao;
  const dados = await enviar(sessao, 'POST', '/api/Estrutura/Validar', { corpo });
  if (typeof dados.data !== 'boolean') throw new ErroGravacao('O ACTO não informou se o nome é válido.', { incerto: true });
  return dados.data;
}

// POST Estrutura/Renomear (nome e descrição).
export async function renomearEstrutura(sessao, { codEstrutura, nome, descricao }) {
  const dados = await enviar(sessao, 'POST', '/api/Estrutura/Renomear', {
    corpo: { codEstrutura: exigirCodigo(codEstrutura, 'estrutura'), nome, descricao }
  });
  return dados.data || null;
}

// PUT Estrutura/Atualizar com a estrutura pai: cria uma estrutura filha. Devolve o código novo (ou null).
export async function criarEstrutura(sessao, { codEstruturaPai, nome, descricao }) {
  const dados = await enviar(sessao, 'PUT', '/api/Estrutura/Atualizar', {
    corpo: { estruturaDetalhes: { codEstruturaPai: exigirCodigo(codEstruturaPai, 'estrutura pai') }, estruturaServico: { nome, descricao, ativo: 1 } }
  });
  return codigoNumerico(dados.data && dados.data.estruturaDetalhes && dados.data.estruturaDetalhes.codEstrutura);
}

// DELETE Estrutura/Excluir com o motivo (obrigatório no ACTO).
export async function excluirEstrutura(sessao, { codEstrutura, motivo }) {
  await enviar(sessao, 'DELETE', '/api/Estrutura/Excluir', { corpo: { id: exigirCodigo(codEstrutura, 'estrutura'), motivo } });
}

// POST Estrutura/AtualizarGrupoTrabalho. Contrato lido no código do ACTO (não houve gravação nas capturas).
export async function definirGrupoTrabalho(sessao, { codEstrutura, grupoTrabalho }) {
  await enviar(sessao, 'POST', '/api/Estrutura/AtualizarGrupoTrabalho', {
    corpo: { codEstrutura: exigirCodigo(codEstrutura, 'estrutura'), grupoTrabalho: grupoTrabalho ? 1 : 0 }
  });
}

// POST Estrutura/AlterarHabDistrib ("Considerar operadores na distribuição"). Contrato lido no código do ACTO.
export async function definirOperadoresDistribuicao(sessao, { codEstrutura, habDistribuicao }) {
  await enviar(sessao, 'POST', '/api/Estrutura/AlterarHabDistrib', {
    corpo: { habDistribuicao: habDistribuicao ? 1 : 0, codEstrutura: exigirCodigo(codEstrutura, 'estrutura') }
  });
}

// ── Integrantes ──

// GET Estrutura/PesquisarUsuarios (o ACTO só pesquisa a partir de 3 letras e em minúsculas).
export async function pesquisarUsuarios(sessao, { codEstrutura, termo }) {
  const consulta = parametros({ codEstrutura: exigirCodigo(codEstrutura, 'estrutura'), nome: String(termo || '').trim().toLowerCase() });
  const itens = extrairArray(await actoGet(sessao, '/api/Estrutura/PesquisarUsuarios?' + consulta));
  return itens.filter(item => item && typeof item === 'object');
}

// POST Estrutura/InserirUsuarioEstrutura com as duas opções: altera as opções de um integrante já vinculado.
export async function definirOpcoesIntegrante(sessao, { codUsuario, codEstrutura, atribuivelGestor, perfilComercial }) {
  await enviar(sessao, 'POST', '/api/Estrutura/InserirUsuarioEstrutura', {
    corpo: {
      codUsuario: exigirCodigo(codUsuario, 'integrante'), codestrutura: exigirCodigo(codEstrutura, 'estrutura'),
      atribuivelGestor: atribuivelGestor ? 1 : 0, perfilComercial: perfilComercial ? 1 : 0
    }
  });
}

// POST Estrutura/InserirUsuarioEstrutura só com integrante e estrutura. A tela original envia o código do
// integrante como texto nesta chamada e a grafia "codestrutura".
export async function adicionarIntegrante(sessao, { codUsuario, codEstrutura }) {
  await enviar(sessao, 'POST', '/api/Estrutura/InserirUsuarioEstrutura', {
    corpo: { codUsuario: String(exigirCodigo(codUsuario, 'integrante')), codestrutura: exigirCodigo(codEstrutura, 'estrutura') }
  });
}

// DELETE Estrutura/RemoverUsuarioEstrutura.
export async function removerIntegrante(sessao, { codUsuario, codEstrutura }) {
  await enviar(sessao, 'DELETE', '/api/Estrutura/RemoverUsuarioEstrutura', {
    corpo: { codUsuario: exigirCodigo(codUsuario, 'integrante'), codEstrutura: exigirCodigo(codEstrutura, 'estrutura') }
  });
}

// ── Locais e entidades ──

// Catálogo completo de locais e de entidades ativas (a lista que a tela original oferece para vincular).
export async function listarLocais(sessao) {
  return extrairArray(await actoGet(sessao, '/api/Local/Pesquisar?' + parametros({ codContratoEntidade: '', local: '' })));
}

export async function listarEntidades(sessao) {
  return extrairArray(await actoGet(sessao, '/api/Entidade/PesquisarFiltro?' + parametros({ filtro: '', status: 'true' })));
}

function exigirCodigos(codigos, rotulo) {
  if (!Array.isArray(codigos) || !codigos.length) throw new ErroGravacao('Selecione ao menos um item.');
  return [...new Set(codigos.map(codigo => exigirCodigo(codigo, rotulo)))];
}

// POST EstruturaLocal/Inserir?codEstrutura=… com a lista de códigos de local.
export async function incluirLocais(sessao, { codEstrutura, codigos }) {
  await enviar(sessao, 'POST', '/api/EstruturaLocal/Inserir', {
    consulta: { codEstrutura: exigirCodigo(codEstrutura, 'estrutura') }, corpo: exigirCodigos(codigos, 'local')
  });
}

// POST EstruturaContratoEntidade/Inserir?codEstrutura=… com a lista de códigos de contrato de entidade.
export async function incluirEntidades(sessao, { codEstrutura, codigos }) {
  await enviar(sessao, 'POST', '/api/EstruturaContratoEntidade/Inserir', {
    consulta: { codEstrutura: exigirCodigo(codEstrutura, 'estrutura') }, corpo: exigirCodigos(codigos, 'entidade')
  });
}

// Remoções: o registro lido vai nos parâmetros da URL (o proxy aceita só escalares) e o corpo é {}, como a tela original
// faz. Só remove se o registro diz, ele mesmo, que pertence à estrutura aberta: sem `codEstrutura` (ou com outro) nada é
// enviado, para nunca desvincular algo de outra estrutura por engano.
function exigirDaEstrutura(registro, codEstrutura, campoCodigo, rotulo) {
  const estrutura = exigirCodigo(codEstrutura, 'estrutura');
  if (!registro || typeof registro !== 'object') throw new ErroGravacao(`Registro de ${rotulo} inválido; nada foi enviado ao ACTO.`);
  exigirCodigo(registro[campoCodigo], rotulo);
  if (codigoNumerico(registro.codEstrutura) !== estrutura) {
    throw new ErroGravacao(`O ${rotulo} não é confirmado como vinculado a esta estrutura; nada foi enviado ao ACTO.`);
  }
  return estrutura;
}

export async function removerLocal(sessao, { codEstrutura, registro }) {
  exigirDaEstrutura(registro, codEstrutura, 'codLocal', 'local');
  await enviar(sessao, 'POST', '/api/EstruturaLocal/RemoverLocalEstrutura', { consulta: registro, corpo: {} });
}

export async function removerEntidade(sessao, { codEstrutura, registro }) {
  exigirDaEstrutura(registro, codEstrutura, 'codContratoEntidade', 'entidade');
  await enviar(sessao, 'POST', '/api/EstruturaContratoEntidade/RemoverEntidade', { consulta: registro, corpo: {} });
}

import { ErroActo } from '../acto.js';
import { lerAnexos } from '../inteligencia/relatos.js';
import { usuarioPorId } from '../../src/app/autenticacao/usuariosTeste.js';
import { LIMITES, PRIORIDADES_RELATO, TIPOS_RELATO, limparTexto, ocultarSensiveis, validarFormulario } from '../../src/features/Modulos/automacao-documentos/inteligencia-organizacional/lib/relatos.js';

const MAX_RELATOS = 50;
const MAX_MEMORIA = 30 * 1024 * 1024;
const MAX_PRINT = 2 * 1024 * 1024;

function usuarioDe(id, admin = false) {
  const usuario = usuarioPorId(id);
  if (!usuario || (admin && !usuario.admin)) throw new ErroActo('Usuário de teste não autorizado.', 403);
  return usuario;
}

function capturaValida(valor) {
  if (!valor) return null;
  const match = typeof valor === 'string' && /^data:image\/jpeg;base64,([A-Za-z0-9+/]+={0,2})$/.exec(valor);
  if (!match) throw new ErroActo('Captura de tela inválida.', 400);
  const imagem = Buffer.from(match[1], 'base64');
  if (imagem.length > MAX_PRINT || imagem.length < 3 || imagem[0] !== 0xff || imagem[1] !== 0xd8 || imagem[2] !== 0xff) {
    throw new ErroActo('A captura deve ser JPEG e ter até 2 MB.', 400);
  }
  return `data:image/jpeg;base64,${imagem.toString('base64')}`;
}

export function criarServicoRelatos() {
  const relatos = [];
  let sequencia = 0;
  let bytes = 0;

  function criar(dados) {
    const usuario = usuarioDe(dados.usuarioId);
    const tipo = dados.tipo === undefined ? 'problema' : dados.tipo;
    if (!TIPOS_RELATO.includes(tipo)) throw new ErroActo('Tipo de relato inválido.', 400);
    const prioridade = dados.prioridade === undefined ? null : dados.prioridade;
    if (dados.prioridade !== undefined && !PRIORIDADES_RELATO.some(([valor]) => valor === prioridade)) throw new ErroActo('Prioridade inválida.', 400);
    if (typeof dados.descricao !== 'string' || (dados.titulo != null && typeof dados.titulo !== 'string')) throw new ErroActo('Dados do relato inválidos.', 400);
    const erro = validarFormulario({ ...dados, tipo });
    if (erro) throw new ErroActo(erro, 400);
    const descricao = ocultarSensiveis(limparTexto(dados.descricao, { multilinha: true })).texto;
    if (!descricao) throw new ErroActo(tipo === 'melhoria' ? 'Descreva a melhoria.' : 'Descreva o problema.', 400);
    const titulo = ocultarSensiveis(limparTexto(dados.titulo || '')).texto;
    const modulo = ocultarSensiveis(limparTexto(dados.modulo || 'IACTO').slice(0, LIMITES.tela)).texto;
    const captura = capturaValida(dados.captura);
    const anexos = lerAnexos(dados.anexos).map(a => ({
      nome: a.nome, tamanho: a.buf.length, dados: `data:application/octet-stream;base64,${a.buf.toString('base64')}`,
    }));
    const tamanho = Buffer.byteLength(JSON.stringify({ captura, anexos, titulo, descricao, modulo }));
    if (relatos.length >= MAX_RELATOS || bytes + tamanho > MAX_MEMORIA) {
      throw new ErroActo('Limite de relatos em memória atingido. Reinicie o servidor de teste para limpar os dados.', 507);
    }
    const relato = {
      id: `REP-${String(++sequencia).padStart(4, '0')}`, tipo, prioridade, titulo, descricao, modulo,
      usuario: usuario.nome, usuarioId: usuario.id, criadoEm: new Date().toISOString(),
      estado: 'aberto', tratativa: '', captura, anexos,
    };
    relatos.unshift(relato);
    bytes += tamanho;
    return { id: relato.id };
  }

  function listar(usuarioId) {
    usuarioDe(usuarioId, true);
    return relatos.map(({ captura, anexos, ...relato }) => ({ ...relato, temCaptura: Boolean(captura), quantidadeAnexos: anexos.length }));
  }

  function detalhes(usuarioId, id) {
    usuarioDe(usuarioId, true);
    const relato = relatos.find(item => item.id === id);
    if (!relato) throw new ErroActo('Relato não encontrado.', 404);
    return relato;
  }

  function alterar(dados) {
    const relato = detalhes(dados.usuarioId, dados.id);
    if (!['aberto', 'arquivado'].includes(dados.estado)) throw new ErroActo('Estado inválido.', 400);
    if (dados.estado === 'arquivado') {
      if (typeof dados.tratativa !== 'string' || !dados.tratativa.trim() || dados.tratativa.length > 2000) {
        throw new ErroActo('Informe a tratativa com até 2.000 caracteres para arquivar.', 400);
      }
      relato.tratativa = ocultarSensiveis(limparTexto(dados.tratativa, { multilinha: true })).texto;
    }
    relato.estado = dados.estado;
    return { ok: true };
  }

  return { criar, listar, detalhes, alterar };
}

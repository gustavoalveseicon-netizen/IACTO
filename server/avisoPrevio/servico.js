import { randomBytes, randomUUID } from 'node:crypto';
import { usuarioPorId, senhaConfere } from '../../src/app/autenticacao/usuariosTeste.js';
import { ErroActo } from '../acto.js';

const INICIAL_MS = 10 * 60 * 1000;
const SESSAO_MS = 60 * 60 * 1000;

export function criarServicoAviso({ agora = Date.now } = {}) {
  // Estado e autorizações pertencem a este processo: reiniciar apaga tudo.
  const instancia = randomUUID();
  const sessoes = new Map();
  const tentativas = new Map();
  let contato = null, aviso = null, manutencao = null, revisao = 0;

  function atualizarExpiracao(tempo) {
    // O prazo encerra somente o aviso; não inicia a atualização nem altera a tela de login.
    if (aviso?.status === 'ativa' && aviso.prazo <= tempo) {
      aviso = { ...aviso, status: 'encerrada' };
      revisao++;
    }
  }

  function consultar(admin = false) {
    const tempo = agora();
    atualizarExpiracao(tempo);
    return { instancia, revisao, servidorEm: tempo, aviso: aviso ? { ...aviso } : null, manutencao: manutencao ? { ...manutencao } : null,
      contato: admin || ['ativa', 'pausada'].includes(aviso?.status) ? contato : null };
  }

  function autenticar(id, senha, origem) {
    const tempo = agora();
    const limite = tentativas.get(origem);
    if (limite && limite.ate > tempo && limite.quantidade >= 10) throw new ErroActo('Muitas tentativas. Aguarde 15 minutos.', 429);
    const atual = limite && limite.ate > tempo ? limite : { quantidade: 0, ate: tempo + 15 * 60 * 1000 };
    atual.quantidade++;
    tentativas.set(origem, atual);
    const usuario = typeof id === 'string' ? usuarioPorId(id) : null;
    if (!usuario?.admin || typeof senha !== 'string' || !senhaConfere(usuario.id, senha)) {
      throw new ErroActo('Administrador de teste ou senha inválida.', 401);
    }
    tentativas.delete(origem);
    for (const [chave, expira] of sessoes) if (expira <= tempo) sessoes.delete(chave);
    const token = randomBytes(32).toString('hex');
    sessoes.set(token, tempo + SESSAO_MS);
    return token;
  }

  function exigirAdmin(token) {
    if (!token || !sessoes.has(token) || sessoes.get(token) <= agora()) {
      sessoes.delete(token);
      throw new ErroActo('Autorização de teste expirada. Autorize novamente.', 401);
    }
  }

  function alterar(acao, dados) {
    const tempo = agora();
    atualizarExpiracao(tempo);
    // Instância e revisão impedem que uma tela antiga sobrescreva outra ação ou um reinício.
    if (dados.instancia !== instancia || !Number.isSafeInteger(dados.revisao) || dados.revisao !== revisao) {
      throw new ErroActo('O aviso foi alterado. Atualize os dados antes de tentar novamente.', 409);
    }
    // O aviso visual no login é ativado manualmente e nunca bloqueia a autenticação.
    if (acao === 'ativar-manutencao') {
      if (manutencao) throw new ErroActo('O aviso visual de atualização já está ativo.', 409);
      manutencao = { id: randomUUID() };
    } else if (acao === 'encerrar-manutencao') {
      if (!manutencao || manutencao.id !== dados.idManutencao) {
        throw new ErroActo('O aviso visual de atualização não está mais ativo.', 409);
      }
      manutencao = null;
    } else if (acao === 'contato') {
      const texto = typeof dados.texto === 'string' ? dados.texto.trim() : '';
      const endereco = typeof dados.url === 'string' ? dados.url.trim() : '';
      let url;
      try { url = new URL(endereco); } catch { throw new ErroActo('Informe um link HTTPS válido.', 400); }
      if (!texto || texto.length > 80 || endereco.length > 2048 || url.protocol !== 'https:' || url.username || url.password) {
        throw new ErroActo('Informe um texto de até 80 caracteres e um link HTTPS sem credenciais.', 400);
      }
      contato = { texto, url: url.href };
    } else if (acao === 'iniciar') {
      if (!contato) throw new ErroActo('Configure o contato antes de iniciar.', 400);
      if (['ativa', 'pausada'].includes(aviso?.status)) throw new ErroActo('Já existe um aviso em andamento.', 409);
      aviso = { id: randomUUID(), status: 'ativa', inicio: tempo, prazo: tempo + INICIAL_MS, restanteMs: null };
    } else {
      if (!aviso || dados.id !== aviso.id || !['ativa', 'pausada'].includes(aviso.status)) {
        throw new ErroActo('O aviso não está mais ativo. Atualize a tela.', 409);
      }
      if (acao === 'estender') {
        if (!Number.isSafeInteger(dados.minutos) || dados.minutos < 1 || dados.minutos > 1440) {
          throw new ErroActo('Informe de 1 a 1.440 minutos.', 400);
        }
        if (aviso.status === 'pausada') aviso.restanteMs += dados.minutos * 60000;
        else aviso.prazo += dados.minutos * 60000;
      } else if (acao === 'pausar') {
        if (aviso.status !== 'ativa') throw new ErroActo('A contagem já está pausada.', 409);
        // Guardar a duração restante evita que o tempo avance enquanto estiver pausado.
        aviso = { ...aviso, status: 'pausada', restanteMs: aviso.prazo - tempo, prazo: null };
      } else if (acao === 'retomar') {
        if (aviso.status !== 'pausada') throw new ErroActo('A contagem não está pausada.', 409);
        aviso = { ...aviso, status: 'ativa', prazo: tempo + aviso.restanteMs, restanteMs: null };
      } else if (acao === 'cancelar') {
        aviso = { ...aviso, status: 'cancelada', prazo: null, restanteMs: null };
        manutencao = null;
      } else throw new ErroActo('Ação de aviso desconhecida.', 404);
    }
    revisao++;
    return consultar(true);
  }

  return { consultar, autenticar, exigirAdmin, alterar };
}

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { reduzir } from '../lib/reducer.js';
import { participanteDe, permissoes } from '../lib/permissoes.js';
import { notificacoes } from '../lib/consultas.js';
import { assinar, carregar, salvar } from '../services/armazenamento.js';

// Estado do módulo: carrega, aplica ações (reduzir), salva e acompanha mudanças feitas em outras abas.
//
// `usuario` é quem entrou pela tela de login ({ id, nome, email, usuario }); toda ação é registrada em nome dele.
// O seletor "Atuar como (teste)" do quadro continua permitindo simular outro participante nesse quadro.
export default function useOrganizacaoTarefas(usuario) {
  const [estado, setEstado] = useState(carregar);
  const [erroSalvar, setErroSalvar] = useState('');
  const [atores, setAtores] = useState({}); // quadroId → id do participante que está agindo (só nesta sessão)
  const ultimo = useRef(estado);

  const aplicar = useCallback((proximo) => {
    ultimo.current = proximo;
    setEstado(proximo);
    const resultado = salvar(proximo);
    setErroSalvar(resultado.ok ? '' : resultado.erro);
  }, []);

  // Outra aba mudou os dados: recarrega (a última gravação vence).
  useEffect(() => assinar((novo) => { ultimo.current = novo; setEstado(novo); }), []);

  const despachar = useCallback((acao) => {
    const completa = {
      autor: usuario.id, autorNome: usuario.nome, autorEmail: usuario.email, autorUsuario: usuario.usuario,
      agora: new Date().toISOString(), ...acao,
    };
    const proximo = reduzir(ultimo.current, completa);
    const mudou = proximo !== ultimo.current;
    if (mudou) aplicar(proximo);
    return mudou;
  }, [aplicar, usuario]);

  // Contexto de um quadro para a tela: quem age, o que pode fazer e uma função que já inclui o autor.
  // Devolve null se o quadro não existe ou se o usuário logado não participa dele.
  const contextoDoQuadro = useCallback((quadroId) => {
    const quadro = estado.quadros.find((q) => q.id === quadroId);
    if (!quadro) return null;
    const proprio = participanteDe(quadro, usuario.id);
    if (!proprio || proprio.convite === 'pendente') return null;
    const ator = participanteDe(quadro, atores[quadroId]) || proprio;
    return {
      quadro, ator, atorId: ator.id,
      perfil: ator.perfil,
      pode: permissoes(quadro, ator.id),
      lidasEm: estado.lidasEm?.[ator.id] || null,
      despachar: (acao) => despachar({ ...acao, quadroId, autor: ator.id, autorNome: ator.nome }),
    };
  }, [estado, atores, despachar, usuario]);

  const atuarComo = useCallback((quadroId, participanteId) => setAtores((atual) => ({ ...atual, [quadroId]: participanteId })), []);

  const minhasNotificacoes = useMemo(() => notificacoes(estado, usuario.id), [estado, usuario]);

  return { estado, despachar, contextoDoQuadro, atuarComo, usuario, erroSalvar, notificacoesGerais: minhasNotificacoes };
}

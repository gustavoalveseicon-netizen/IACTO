import { useCallback, useEffect, useRef, useState } from 'react';
import { ErroApi } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import { resultadoDoAmbiente } from '../lib/agregacao.js';
import { consultarAmbiente } from '../services/verificacaoService.js';

const CANCELADO = 'Consulta cancelada antes de terminar. Nenhuma conclusão sobre o cadastro.';

// Executa as consultas por ambiente de forma independente: cada ambiente (e cada cliente dele) aparece quando responde.
// O critério e as credenciais ficam só na memória desta tela (refs); nada vai a armazenamento ou URL.
// `estado[ambiente]` = { fase, progresso, resultado, clientes: { [id]: { id, nome, fase, progresso, resultado } } }.
// `resultado` do ambiente só guarda o que é do ambiente (acesso recusado, grupos); o dos clientes vem de `clientes`.
export default function useConsultas({ session, credenciais, onExpirou }) {
  const [estado, setEstado] = useState({});
  const controladores = useRef(new Map());
  const execucao = useRef({ criterio: null, opcoes: {} });
  const callbacks = useRef({ onExpirou });
  callbacks.current = { onExpirou };

  const cancelarTudo = useCallback(() => {
    controladores.current.forEach((controlador) => controlador.abort());
    controladores.current.clear();
  }, []);

  useEffect(() => cancelarTudo, [cancelarTudo]);

  const mudar = (ambiente, funcao) => setEstado((atual) => ({ ...atual, [ambiente]: funcao(atual[ambiente] || { clientes: {} }) }));

  const rodar = useCallback(async (ambiente, credencial, clienteId = null) => {
    controladores.current.get(ambiente)?.abort();
    const controlador = new AbortController();
    controladores.current.set(ambiente, controlador);
    const ativo = () => controladores.current.get(ambiente) === controlador && !controlador.signal.aborted;
    mudar(ambiente, (dados) => {
      const clientes = clienteId == null ? {} : { ...dados.clientes, [clienteId]: { ...dados.clientes?.[clienteId], fase: 'consultando', progresso: null, resultado: null } };
      return { fase: 'consultando', progresso: { fase: 'login' }, resultado: null, clientes };
    });
    const { criterio, opcoes } = execucao.current;
    const usada = credencial || credenciais.current;

    const aoEvento = (evento) => {
      if (!ativo()) return;
      if (evento.tipo === 'progresso') {
        if (evento.clienteId == null) mudar(ambiente, (dados) => ({ ...dados, progresso: { fase: evento.fase } }));
        else mudar(ambiente, (dados) => (dados.clientes?.[evento.clienteId]
          ? { ...dados, clientes: { ...dados.clientes, [evento.clienteId]: { ...dados.clientes[evento.clienteId], progresso: { feitas: evento.feitas, total: evento.total } } } }
          : dados));
      } else if (evento.tipo === 'clientes') {
        mudar(ambiente, (dados) => ({
          ...dados,
          progresso: null,
          clientes: { ...dados.clientes, ...Object.fromEntries(evento.clientes.map((cliente) => [cliente.id, { id: cliente.id, nome: cliente.nome, fase: 'consultando', progresso: null, resultado: null }])) },
        }));
      } else if (evento.tipo === 'cliente') {
        mudar(ambiente, (dados) => ({ ...dados, clientes: { ...dados.clientes, [evento.cliente.id]: { id: evento.cliente.id, nome: evento.cliente.nome, fase: 'concluido', progresso: null, resultado: evento.cliente } } }));
      }
    };

    try {
      const final = await consultarAmbiente(session, {
        ambiente, usuario: usada?.usuario, senha: usada?.senha, tipo: criterio.tipo, valor: criterio.valor, ...(clienteId == null ? {} : { clienteId }), ...opcoes,
      }, { signal: controlador.signal, aoEvento });
      if (!ativo()) return;
      const doAmbiente = final.estado === 'acesso_necessario' || !final.clientes?.length ? final : { ambiente, grupos: final.grupos };
      mudar(ambiente, (dados) => ({ ...dados, fase: 'concluido', progresso: null, concluidoEm: final.concluidoEm, resultado: doAmbiente }));
    } catch (erro) {
      if (!ativo()) return;
      if (erro instanceof ErroApi && erro.status === 401) {
        callbacks.current.onExpirou();
        return;
      }
      const motivo = erro instanceof ErroApi ? erro.message : 'Não foi possível concluir a consulta deste ambiente.';
      mudar(ambiente, (dados) => ({
        ...dados, fase: 'concluido', progresso: null, concluidoEm: new Date().toISOString(),
        resultado: { ambiente, estado: 'nao_verificado', motivo },
        clientes: Object.fromEntries(Object.entries(dados.clientes || {}).map(([id, cliente]) => [id, cliente.fase === 'consultando'
          ? { ...cliente, fase: 'concluido', progresso: null, resultado: { id, nome: cliente.nome, estado: 'nao_verificado', motivo, correspondencias: [], parcial: true } }
          : cliente])),
      }));
    } finally {
      if (controladores.current.get(ambiente) === controlador) controladores.current.delete(ambiente);
    }
  }, [session, credenciais]);

  // `bloqueados`: { ambiente: motivo } para ambientes cujo acesso já foi recusado no login; não repete a tentativa.
  const iniciar = useCallback((ambientes, criterio, opcoes = {}, bloqueados = {}) => {
    cancelarTudo();
    execucao.current = { criterio, opcoes };
    setEstado(Object.fromEntries(ambientes.map((ambiente) => [ambiente, bloqueados[ambiente]
      ? { fase: 'concluido', progresso: null, clientes: {}, concluidoEm: new Date().toISOString(), resultado: { ambiente, estado: 'acesso_necessario', motivo: bloqueados[ambiente] } }
      : { fase: 'consultando', progresso: { fase: 'login' }, resultado: null, clientes: {} }])));
    ambientes.filter((ambiente) => !bloqueados[ambiente]).forEach((ambiente) => rodar(ambiente));
  }, [cancelarTudo, rodar]);

  const repetir = useCallback((ambientes, clienteId = null) => {
    if (!execucao.current.criterio) return;
    ambientes.forEach((ambiente) => rodar(ambiente, undefined, clienteId));
  }, [rodar]);

  const comCredencial = useCallback((ambiente, credencial) => rodar(ambiente, credencial), [rodar]);

  const pular = useCallback((ambiente) => {
    controladores.current.get(ambiente)?.abort();
    controladores.current.delete(ambiente);
    mudar(ambiente, (dados) => ({ ...dados, fase: 'concluido', progresso: null, concluidoEm: new Date().toISOString(), resultado: { ambiente, estado: 'nao_verificado', motivo: 'Ambiente ignorado por você; nenhuma conclusão sobre o cadastro.' } }));
  }, []);

  // Cancela o que ainda está pendente; o que já respondeu é preservado.
  const cancelarPendentes = useCallback(() => {
    cancelarTudo();
    setEstado((atual) => Object.fromEntries(Object.entries(atual).map(([ambiente, dados]) => {
      if (dados.fase !== 'consultando') return [ambiente, dados];
      const clientes = Object.fromEntries(Object.entries(dados.clientes || {}).map(([id, cliente]) => [id, cliente.fase === 'consultando'
        ? { ...cliente, fase: 'concluido', progresso: null, resultado: { id, nome: cliente.nome, estado: 'nao_verificado', motivo: CANCELADO, correspondencias: [], parcial: true } }
        : cliente]));
      return [ambiente, {
        ...dados, fase: 'concluido', progresso: null, clientes, concluidoEm: new Date().toISOString(),
        resultado: Object.keys(clientes).length ? { ambiente } : { ambiente, estado: 'nao_verificado', motivo: CANCELADO },
      }];
    })));
  }, [cancelarTudo]);

  const limpar = useCallback(() => {
    cancelarTudo();
    execucao.current = { criterio: null, opcoes: {} };
    setEstado({});
  }, [cancelarTudo]);

  const resultadoDe = (ambiente) => resultadoDoAmbiente(estado[ambiente], execucao.current.criterio?.tipo);
  const tipo = execucao.current.criterio?.tipo;

  return { estado, tipo, resultadoDe, iniciar, repetir, comCredencial, pular, cancelarPendentes, limpar };
}

import { randomUUID } from 'node:crypto';
import { setTimeout as esperar } from 'node:timers/promises';
import { ErroActo } from '../acto.js';

export const encerrado = t => ['concluido', 'falhou', 'cancelado'].includes(t.status);
export function publicarTrabalho(t, detalhe = false) {
  return { id: t.id, tipo: t.tipo, rotulo: t.rotulo, status: t.status, total: t.total, feito: t.feito, parte: t.parte, partes: t.partes,
    criadoEm: t.criadoEm, iniciadoEm: t.iniciadoEm, concluidoEm: t.concluidoEm, erro: t.erro, rotinaId: t.rotinaId || null,
    truncado: Boolean(t.truncado), resumo: { ok: t.resultado.ok.length, erro: t.resultado.erro.length, pendentes: t.resultado.pendentes.filter(p => p.estado !== 'resolvido').length },
    ...(detalhe ? { resultado: t.resultado } : {}) };
}

export function criarFila({ operacoes, delayMs = 1200, log = console } = {}) {
  const trabalhos = [];
  const esperaFim = [];
  let rodando = false;
  let fechada = false;
  function podar() {
    const fechados = trabalhos.filter(encerrado);
    for (const antigo of fechados.slice(0, Math.max(0, fechados.length - 40))) {
      // Pendências não resolvidas não desaparecem ao podar o histórico.
      if (!antigo.resultado.pendentes.some(p => p.estado !== 'resolvido')) trabalhos.splice(trabalhos.indexOf(antigo), 1);
    }
  }
  function buscar(owner, id) {
    const trabalho = trabalhos.find(t => t.owner === owner && t.id === id);
    if (!trabalho) throw new ErroActo('Trabalho não encontrado.', 404);
    return trabalho;
  }
  async function bombear() {
    if (rodando || fechada) return;
    rodando = true;
    try {
      let trabalho;
      while (!fechada && (trabalho = trabalhos.find(t => t.status === 'na-fila'))) {
        trabalho.status = 'rodando';
        trabalho.iniciadoEm = new Date().toISOString();
        try {
          await trabalho.aoIniciar?.(trabalho);
          if (trabalho.preparar) await trabalho.preparar(trabalho);
          for (let i = 0; i < trabalho.itens.length; i++) {
            const item = trabalho.itens[i];
            try {
              const sessao = await trabalho.obterSessao();
              let resultado;
              if (trabalho.tipo === 'resolver') {
                await operacoes.resolver(sessao, trabalho.pendente, trabalho.codAcao);
                trabalho.pendente.estado = 'resolvido';
                resultado = { tipo: 'ok', ...item };
              } else resultado = await operacoes.executar(sessao, item, trabalho.tipo, trabalho.motivo);
              const destino = resultado.tipo === 'pendente' ? trabalho.resultado.pendentes : trabalho.resultado.ok;
              destino.push(resultado);
            } catch (erro) {
              const incerto = !(erro instanceof ErroActo) || erro.status >= 500;
              const motivo = incerto ? `Resultado incerto: confira a OS no ACTO antes de repetir. ${erro.message}` : erro.message;
              trabalho.resultado.erro.push({ ...item, motivo, incerto });
              if (trabalho.pendente) trabalho.pendente.estado = incerto ? 'incerto' : 'pendente';
              log.warn(`Ações em Lote: trabalho ${trabalho.id}, OS ${item.seqFluxo}: ${motivo}`);
              if (erro instanceof ErroActo && [401, 409].includes(erro.status)) {
                trabalho.feito++;
                throw erro;
              }
            }
            trabalho.feito++;
            if (i < trabalho.itens.length - 1) await esperar(delayMs);
          }
          trabalho.status = 'concluido';
        } catch (erro) {
          trabalho.status = 'falhou';
          trabalho.erro = erro.message;
          log.error(`Ações em Lote: trabalho ${trabalho.id} interrompido: ${erro.message}`);
        } finally {
          trabalho.concluidoEm = new Date().toISOString();
          if (trabalho.pendente?.estado === 'resolvendo') trabalho.pendente.estado = 'pendente';
          try { await trabalho.aoTerminar?.(trabalho); }
          catch (erro) {
            trabalho.status = 'falhou';
            trabalho.erro = `A execução terminou, mas o registro falhou: ${erro.message}. Confira o resultado antes de repetir.`;
            log.error(trabalho.erro);
          }
          trabalho.itens = [];
          trabalho.preparar = null;
          trabalho.obterSessao = null;
          podar();
          log.info(`Ações em Lote: trabalho ${trabalho.id}, ${trabalho.status}, ${trabalho.feito}/${trabalho.total}.`);
        }
      }
    } finally {
      rodando = false;
      for (const resolver of esperaFim.splice(0)) resolver();
    }
  }
  function enfileirar(campos) {
    if (fechada) throw new ErroActo('Servidor encerrando: não são aceitos novos trabalhos.', 503);
    const partes = campos.preparar ? 1 : Math.ceil(campos.itens.length / 100);
    const operador = campos.operador || campos.owner;
    const ativos = trabalhos.filter(t => t.operador === operador && !encerrado(t)).length;
    if (ativos + partes > 10) throw new ErroActo('O envio ultrapassa 10 trabalhos ativos. Aguarde a fila ou retire trabalhos que não começaram.', 429);
    const criados = [];
    for (let i = 0; i < partes; i++) {
      const itens = campos.itens.slice(i * 100, (i + 1) * 100);
      const trabalho = { ...campos, operador, id: randomUUID(), itens, total: itens.length, feito: 0, parte: i + 1, partes,
        status: 'na-fila', criadoEm: new Date().toISOString(), iniciadoEm: null, concluidoEm: null, erro: null,
        resultado: { ok: [], erro: [], pendentes: [] } };
      trabalhos.push(trabalho);
      criados.push(trabalho);
    }
    queueMicrotask(() => { bombear().catch(erro => log.error('Falha na fila de Ações em Lote:', erro)); });
    return criados;
  }
  function cancelar(owner, id) {
    const trabalho = buscar(owner, id);
    if (trabalho.status !== 'na-fila') throw new ErroActo('Somente trabalhos que ainda não começaram podem ser retirados da fila.', 409);
    trabalho.status = 'cancelado';
    trabalho.concluidoEm = new Date().toISOString();
    trabalho.itens = [];
    if (trabalho.pendente) trabalho.pendente.estado = 'pendente';
    podar();
    return trabalho;
  }
  return { enfileirar, buscar, cancelar, listar: owner => trabalhos.filter(t => t.owner === owner).slice().reverse(),
    ativos: owner => trabalhos.filter(t => t.owner === owner && !encerrado(t)).length,
    ociosa: () => rodando || trabalhos.some(t => t.status === 'na-fila') ? new Promise(resolve => esperaFim.push(resolve)) : Promise.resolve(),
    fechar: () => { fechada = true; } };
}

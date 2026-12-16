import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FileOutput, X } from 'lucide-react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { listarEstruturas } from '../services/estruturasService.js';
import { carregarArvoreExportacao, mapearExportacao } from '../services/exportacaoService.js';
import {
  ROTULOS_EXPORTACAO, ROTULOS_SINGULAR, TIPOS_EXPORTACAO,
  criarArvore, montarPlano, nomeDeArquivo, subarvore
} from '../lib/exportacao.js';
import { gerarCsv } from '../lib/estruturas.js';
import SelecaoExportacao, { tiposDe, useSelecao } from './SelecaoExportacao.jsx';
import ProgressoExportacao from './ProgressoExportacao.jsx';
import './exportacao.css';

// Tela 1 · Etapa 3 · "Exportar Lista": escolher estruturas e dados, "Mapeando dados"
// (com avisos do que não foi encontrado) e baixar a planilha.

const LIMITE_AVISOS_NA_TELA = 200;
const numero = valor => valor.toLocaleString('pt-BR');
const minusculo = texto => texto.toLocaleLowerCase('pt-BR');
const nomesDosTipos = tipos => tipos.map(tipo => ROTULOS_EXPORTACAO[tipo]).join(', ');

const CARGA_INICIAL = { estado: 'carregando', raizes: [], arvore: null, erro: '' };

function textoFinal(c, final) {
  const arquivos = final.partes.length > 1 ? `${final.partes.length} arquivos` : 'um arquivo';
  const sem = final.semDados.length ? ` Colunas sem dados: ${nomesDosTipos(final.semDados)}.` : '';
  return `${numero(final.linhas)} linhas de ${numero(c.plano.nos.length)} estrutura(s) em ${arquivos}.${sem}`;
}

function entregar(blob, nome) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = nome;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

// Uma parte por arquivo; o intervalo evita que o navegador bloqueie downloads em sequência.
async function baixar(c) {
  const { partes, parcial } = c.resultado;
  const base = c.plano.raizes.length === 1 ? c.plano.raizes[0].nome : 'estruturas-organizacionais';
  for (let i = 0; i < partes.length; i++) {
    entregar(partes[i].blob, nomeDeArquivo(base, { parcial, parte: i + 1, partes: partes.length }));
    if (i < partes.length - 1) await new Promise(resolver => setTimeout(resolver, 400));
  }
}

export default function DialogoExportacao({ sessao, cliente, onFechar, onExpirou }) {
  const dialogoRef = useRef(null);
  const corrida = useRef(null);
  const chamadas = useRef({ onFechar, onExpirou });
  const [carga, setCarga] = useState(CARGA_INICIAL);
  const [tentativa, setTentativa] = useState(0);
  const [exec, setExec] = useState(null);
  const [status, setStatus] = useState('');
  const [voltou, setVoltou] = useState(false);

  useEffect(() => { chamadas.current = { onFechar, onExpirou }; });

  const encerrar = useCallback(() => {
    const c = corrida.current;
    if (!c) return;
    corrida.current = null;
    c.controller.abort();
    clearInterval(c.intervalo);
  }, []);

  useEffect(() => {
    const dialogo = dialogoRef.current;
    const gatilho = document.activeElement;
    if (!dialogo.open) dialogo.showModal();
    return () => {
      encerrar();
      if (dialogo.open) dialogo.close();
      if (gatilho?.isConnected) gatilho.focus();
    };
  }, [encerrar]);

  // As estruturas pai são as linhas da escolha; a árvore completa dá as subordinadas de cada uma.
  // Sem a árvore não há como exportar a hierarquia, então "Exportar" fica bloqueado até carregar.
  useEffect(() => {
    const controller = new AbortController();
    (async () => {
      let raizes = [];
      try {
        const lista = await listarEstruturas(sessao, cliente, { forcar: tentativa > 0 });
        if (controller.signal.aborted) return;
        raizes = lista.itens;
        const carregada = await carregarArvoreExportacao(sessao, cliente,
          raizes.filter(raiz => raiz.codigo != null).map(raiz => ({ codigo: raiz.codigo, nome: raiz.nome })), { signal: controller.signal });
        if (controller.signal.aborted) return;
        setCarga({ estado: 'ok', raizes, arvore: criarArvore(carregada.estruturas), erro: '' });
      } catch (erro) {
        if (controller.signal.aborted) return;
        if (erro instanceof ErroHttp && erro.status === 401) { chamadas.current.onExpirou?.(); return; }
        setCarga({ estado: 'erro', raizes, arvore: null, erro: (erro && erro.message) || 'erro desconhecido' });
      }
    })();
    return () => controller.abort();
  }, [sessao, cliente, tentativa]);

  const raizes = useMemo(() => carga.raizes.map(estrutura => {
    const raiz = { estrutura, codigo: estrutura.codigo, quantidade: null, profundidade: 1 };
    if (carga.estado !== 'ok' || raiz.codigo == null) return raiz;
    const subordinadas = carga.arvore.porCodigo.has(raiz.codigo) ? subarvore(carga.arvore, estrutura) : [estrutura];
    raiz.quantidade = subordinadas.length;
    raiz.profundidade = subordinadas.reduce((maior, item) =>
      Math.max(maior, carga.arvore.porCodigo.has(item.codigo) ? carga.arvore.caminho(item).length : 1), 1);
    return raiz;
  }), [carga]);

  const selecao = useSelecao(raizes);

  const tentarNovamente = () => { setCarga(CARGA_INICIAL); setTentativa(valor => valor + 1); };

  // ── Mapeando dados ─────────────────────────────────────────────────────────

  const publicar = (c, extras = {}) => {
    if (corrida.current !== c) return;
    setExec(anterior => (anterior ? { ...anterior, registro: [...c.registro], ...extras } : anterior));
  };

  const registrar = (c, classe, texto) => {
    const item = { id: ++c.sequencia, classe, texto };
    c.registro.push(item);
    return item;
  };

  const registrarAviso = (c, mensagem) => {
    c.avisosTotais++;
    if (c.avisosMostrados < LIMITE_AVISOS_NA_TELA) {
      c.avisosMostrados++;
      registrar(c, 'aviso', mensagem);
      return;
    }
    c.itemResto ||= registrar(c, 'aviso', '');
    c.itemResto.texto = `…e mais ${numero(c.avisosTotais - LIMITE_AVISOS_NA_TELA)} aviso(s), que também entram na contagem final.`;
  };

  // A barra segue as consultas concluídas e avança devagar sobre as que estão em andamento,
  // sem passar delas, para não parecer travada enquanto o ACTO responde.
  const desenhar = c => {
    const progresso = c.ultimoProgresso;
    if (!progresso) return publicar(c);
    const { feitas, total, linhas, atual, consultas = feitas, consultasTotal = total, emAndamento = 0 } = progresso;
    const unidades = consultasTotal || total;
    if (consultas !== c.consultasVistas) { c.consultasVistas = consultas; c.ultimaConsultaEm = Date.now(); }
    const real = unidades ? consultas / unidades * 100 : 99;
    const limite = Math.min(99, unidades ? (consultas + emAndamento * 0.9) / unidades * 100 : 99);
    c.percentualExibido = Math.max(c.percentualExibido, Math.min(99, real));
    if (c.percentualExibido < limite) {
      c.percentualExibido = Math.min(limite, c.percentualExibido + Math.max((limite - c.percentualExibido) * 0.08, 0.02));
    }
    const percentual = c.percentualExibido.toLocaleString('pt-BR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
    const segundos = Math.floor((Date.now() - c.ultimaConsultaEm) / 1000);
    publicar(c, {
      valor: c.percentualExibido,
      percentualTexto: `${percentual}% · ${numero(feitas)} de ${numero(total)} estruturas · ${numero(linhas)} linhas`
        + (segundos >= 5 && emAndamento ? ` · aguardando o ACTO há ${segundos}s` : ''),
      ...(atual ? { atual } : {})
    });
  };

  const tratarEvento = (c, evento) => {
    if (corrida.current !== c) return;
    if (evento.tipo === 'progresso') {
      const primeiro = !c.ultimoProgresso;
      c.ultimoProgresso = evento;
      if (primeiro) desenhar(c);
    } else if (evento.tipo === 'aviso') {
      registrarAviso(c, evento.mensagem);
    } else if (evento.tipo === 'raiz') {
      const tipos = TIPOS_EXPORTACAO.filter(tipo => c.plano.raizes[evento.indice].tipos.includes(tipo));
      const partes = tipos.map(tipo => {
        const quantidade = evento.contagens[tipo];
        const rotulo = minusculo(quantidade === 1 ? ROTULOS_SINGULAR[tipo] : ROTULOS_EXPORTACAO[tipo]);
        return evento.semResposta.includes(tipo)
          ? `${minusculo(ROTULOS_EXPORTACAO[tipo])}: não encontrados em parte das estruturas (${numero(quantidade)} obtidos)`
          : `${numero(quantidade)} ${rotulo}`;
      });
      registrar(c, '', `${evento.nome} — ${partes.join(' · ')}${evento.avisos ? ` · ${numero(evento.avisos)} aviso(s)` : ''}`);
    } else if (evento.tipo === 'verificando') {
      c.ultimoProgresso = null;
      publicar(c, { valor: 99, atual: 'Verificando os dados encontrados…' });
    } else if (evento.tipo === 'gerando') {
      c.ultimoProgresso = null;
      publicar(c, { atual: 'Montando a planilha…' });
    }
  };

  const terminar = (c, estado, titulo, atual, extras = {}) => {
    clearInterval(c.intervalo);
    publicar(c, { fase: 'pronto', estado, titulo, atual, ...extras });
  };

  const concluir = (c, final) => {
    const base = {
      valor: 100,
      percentualTexto: `100% · ${numero(c.plano.nos.length)} de ${numero(c.plano.nos.length)} estruturas · ${numero(final.linhas)} linhas`
    };
    // Tipos marcados que o ACTO respondeu vazio: sempre avisados antes de finalizar.
    const alvo = c.plano.raizes.length === 1 ? 'na estrutura marcada' : 'nas estruturas marcadas';
    final.semDados.forEach(tipo => registrar(c, 'aviso',
      `${ROTULOS_EXPORTACAO[tipo]}: nenhum dado encontrado ${alvo}.` + (final.partes.length ? ' A coluna continua na planilha, vazia.' : '')));

    if (!final.partes.length) {
      if (!c.avisosTotais && !final.semDados.length) registrar(c, 'aviso', 'O ACTO respondeu sem registros para os dados marcados.');
      terminar(c, 'com-avisos', 'Nenhum dado encontrado',
        'Nenhum dado dos tipos escolhidos foi encontrado nas estruturas marcadas. Nenhum arquivo foi gerado.', { ...base, podeBaixar: false });
      return;
    }
    c.resultado = { ...final, parcial: final.avisos > 0, aguardando: false };
    if (c.resultado.parcial) {
      terminar(c, 'com-avisos', 'Concluída com avisos',
        `${numero(final.avisos)} aviso(s): alguns dados não foram encontrados e a planilha é parcial.`
        + (final.semDados.length ? ` Sem dados de: ${nomesDosTipos(final.semDados)}.` : '') + ' Revise a lista abaixo antes de baixar.',
        { ...base, podeBaixar: true, textoBaixar: 'Baixar planilha parcial' });
      return;
    }
    if (final.semDados.length) {
      // Revisão antes de finalizar: nada é baixado até o usuário confirmar.
      c.resultado.aguardando = true;
      terminar(c, 'com-avisos', 'Revisão antes de finalizar',
        `Sem dados de: ${nomesDosTipos(final.semDados)}. Confira a lista abaixo e finalize para baixar a planilha.`,
        { ...base, podeBaixar: true, textoBaixar: 'Finalizar e baixar' });
      return;
    }
    terminar(c, 'concluido', 'Exportação concluída', textoFinal(c, final), { ...base, podeBaixar: true, textoBaixar: 'Baixar novamente' });
    baixar(c);
  };

  const falhar = (c, erro) => {
    registrar(c, 'erro', 'Não foi possível concluir a exportação: ' + ((erro && erro.message) || 'erro desconhecido') + '.');
    terminar(c, 'com-erro', 'Exportação interrompida', 'A exportação não foi concluída e nenhum arquivo foi gerado.', { podeBaixar: false });
  };

  const exportar = async () => {
    if (exec || carga.estado !== 'ok') return;
    const marcadas = raizes
      .filter(raiz => tiposDe(selecao.selecoes, raiz).size > 0)
      .map(raiz => ({ estrutura: raiz.estrutura, tipos: [...tiposDe(selecao.selecoes, raiz)] }));
    if (!marcadas.length) return;

    encerrar();
    const c = {
      controller: new AbortController(), plano: montarPlano(carga.arvore, marcadas), registro: [], sequencia: 0,
      avisosMostrados: 0, avisosTotais: 0, itemResto: null, ultimoProgresso: null, percentualExibido: 0,
      consultasVistas: -1, ultimaConsultaEm: Date.now(), resultado: null, intervalo: null
    };
    corrida.current = c;
    c.intervalo = setInterval(() => desenhar(c), 250);
    setStatus('');
    setVoltou(false);
    setExec({
      fase: 'executando', estado: 'rodando', titulo: 'Mapeando dados…',
      atual: 'Consultando o ACTO. Não feche esta janela até terminar.',
      valor: 0, percentualTexto: '0%', registro: [], podeBaixar: false, textoBaixar: 'Baixar planilha'
    });

    try {
      const final = await mapearExportacao(sessao, c.plano, {
        signal: c.controller.signal,
        aoEvento: evento => tratarEvento(c, evento),
        cancelado: () => corrida.current !== c
      });
      if (corrida.current !== c || !final) return;
      concluir(c, final);
    } catch (erro) {
      if (corrida.current !== c) return;
      if (erro instanceof ErroHttp && erro.status === 401) {
        encerrar();
        chamadas.current.onExpirou?.();
        return;
      }
      falhar(c, erro);
    }
  };

  const aoBaixar = () => {
    const c = corrida.current;
    if (!c?.resultado) return;
    if (c.resultado.aguardando) {
      c.resultado.aguardando = false;
      publicar(c, { estado: 'concluido', titulo: 'Exportação concluída', atual: textoFinal(c, c.resultado), textoBaixar: 'Baixar novamente' });
    }
    baixar(c);
  };

  const interromper = () => {
    encerrar();
    setExec(null);
    setStatus('Exportação cancelada. Nenhum arquivo foi gerado.');
  };

  const voltarASelecao = () => {
    encerrar();
    setExec(null);
    setStatus('');
    setVoltou(true);
  };

  const pedirFechar = () => {
    if (exec?.fase === 'executando' && !window.confirm('Cancelar a exportação em andamento? Nenhum arquivo será gerado.')) return;
    encerrar();
    chamadas.current.onFechar?.();
  };

  // "Baixar só a lista": CSV das estruturas pai exibidas, sem hierarquia nem dados (contagem não feita sai em branco).
  const baixarSoLista = () => {
    if (!raizes.length) return;
    const nomeCliente = String(cliente.chave || 'cliente').normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^\w-]+/g, '-').replace(/^-+|-+$/g, '').toLowerCase();
    entregar(new Blob([gerarCsv(raizes.map(raiz => raiz.estrutura))], { type: 'text/csv;charset=utf-8' }), `estruturas-${nomeCliente || 'cliente'}.csv`);
  };

  return (
    <dialog ref={dialogoRef} className="io-exp" aria-labelledby="io-exp-titulo"
      onCancel={evento => { evento.preventDefault(); pedirFechar(); }}
      onClick={evento => { if (evento.target === evento.currentTarget) pedirFechar(); }}>
      <div className="io-exp-cab">
        <h2 className="io-exp-titulo" id="io-exp-titulo"><FileOutput size={18} aria-hidden="true" /> Exportar estruturas organizacionais</h2>
        <button type="button" className="io-exp-fechar" onClick={pedirFechar} aria-label="Fechar"><X size={18} aria-hidden="true" /></button>
      </div>
      <div className="io-exp-corpo">
        {exec ? (
          <ProgressoExportacao exec={exec} onInterromper={interromper} onVoltar={voltarASelecao} onBaixar={aoBaixar} onFechar={pedirFechar} />
        ) : (
          <SelecaoExportacao carga={carga} raizes={raizes} selecao={selecao} status={status} focarAoMontar={voltou}
            onTentar={tentarNovamente} onSoLista={raizes.length ? baixarSoLista : null} onFechar={pedirFechar} onExportar={exportar} />
        )}
      </div>
    </dialog>
  );
}

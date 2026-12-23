import { useEffect, useRef, useState } from 'react';
import { criarQaOriginal } from '../original/execucao.js';
import telas from '../original/telas.html?raw';
import { requisitarQa } from '../services/qaService.js';
import InvestigacaoIsis from '../isis/InvestigacaoIsis.jsx';
import { revisarRelatorio } from '../isis/revisao.js';
import CorrecaoIsis from '../../../../../biblioteca-isis/CorrecaoIsis.jsx';
import { avisarMudanca } from '../../../../../biblioteca-isis/bibliotecaService.js';
import '../original/estilos.css';

const ESTADOS = { aguardando: 'Aguardando', auditando: 'Auditando', revisando: 'Ísis analisando', concluida: 'Concluída', incompleta: 'Incompleta' };

export default function QaOriginal({ sessao, conexao, modelo }) {
  const raiz = useRef(null), motor = useRef(null), requisicoes = useRef(0), chamadas = useRef(0);
  const isis = useRef({});
  isis.current = { conexao, modelo };
  const [progresso, setProgresso] = useState(''), [erro, setErro] = useState(''), [revisao, setRevisao] = useState(0);
  const [etapasIsis, setEtapasIsis] = useState(null), [correcao, setCorrecao] = useState(null);
  function abrirCorrecao(evento) {
    const id = evento.target.closest('[data-corrigir]')?.dataset.corrigir;
    const relatorio = id && motor.current?.relatorio();
    const achado = relatorio && [...relatorio.achados, ...(relatorio.isis?.descartados || [])].find(a => String(a.id) === id);
    if (achado) setCorrecao({ achado, relatorio });
  }
  useEffect(() => {
    const ctrl = new AbortController(), anteriores = new Map(), registradas = new Map();
    async function revisar(relatorio) {
      const { conexao: conectada, modelo: escolhido } = isis.current;
      if (!conectada) return relatorio;
      try {
        const id = escolhido || (await requisitarQa(sessao, '/isis/modelos', { signal: ctrl.signal })).modelos[0]?.id;
        const revisado = await revisarRelatorio(relatorio, { modelo: id, signal: ctrl.signal,
          progresso: etapas => setEtapasIsis({ servico: relatorio.svc.nome, etapas }),
          chamar: (carga, signal) => requisitarQa(sessao, '/isis/revisar', { metodo: 'POST', signal,
            corpo: { codFluxo: Number(relatorio.svc.codFluxo), modelo: id, carga } }) });
        avisarMudanca();
        return revisado;
      } catch (e) {
        if (ctrl.signal.aborted) throw e;
        return { ...relatorio, isis: { erro: e.message, vereditos: {}, novos: [], etapas: [], descartados: [] } };
      }
    }
    const original = criarQaOriginal({ raiz: raiz.current, sessao, progresso: texto => { setProgresso(texto); if (!texto) setEtapasIsis(null); }, revisar,
      consultar: async (caminho, opcoes = {}) => {
        ctrl.signal.throwIfAborted();
        requisicoes.current++;
        try {
          const dados = await requisitarQa(sessao, '/acto', { metodo: 'POST', corpo: { caminho,
            metodo: opcoes.method || 'GET', ...(opcoes.body ? { corpo: JSON.parse(opcoes.body) } : {}) }, signal: ctrl.signal });
          return new Response(JSON.stringify(dados), { status: 200 });
        } catch (e) {
          if (!ctrl.signal.aborted) setErro(`Leitura/operação incompleta no ACTO: ${e.message}. Não considere ausência de dados como ausência de configuração.`);
          throw e;
        } finally { requisicoes.current--; }
      } });
    motor.current = original;
    for (const [nome, fn] of Object.entries(original.handlers)) {
      anteriores.set(nome, window[nome]);
      const wrapper = (...args) => {
        if (requisicoes.current > 0 || chamadas.current > 0) { setErro('Aguarde a operação atual antes de iniciar outra.'); return; }
        chamadas.current++;
        let valor;
        try { valor = fn(...args); }
        catch (e) { chamadas.current--; setErro(e.message); return; }
        return Promise.resolve(valor).catch(e => { if (!ctrl.signal.aborted) setErro(e.message); })
          .finally(() => {
            chamadas.current--;
            if (!ctrl.signal.aborted && /rodarQA|qaNav|qaReauditar|qaCarregar/.test(nome)) setRevisao(r => r + 1);
          });
      };
      registradas.set(nome, wrapper); window[nome] = wrapper;
    }
    const hash = () => original.handlers.qaAbrirAlvoDeHash();
    window.addEventListener('hashchange', hash);
    return () => {
      ctrl.abort(); window.removeEventListener('hashchange', hash);
      for (const [nome, fn] of registradas) if (window[nome] === fn) {
        if (anteriores.get(nome) === undefined) delete window[nome]; else window[nome] = anteriores.get(nome);
      }
      motor.current = null;
    };
  }, [sessao]);
  return <>
    {conexao && <details className="qa-investigacao"><summary>Investigação aprofundada com a Ísis (opcional, separada do Rodar QA)</summary>
      <InvestigacaoIsis sessao={sessao} obterRelatorio={() => motor.current?.relatorio()} revisao={revisao} />
    </details>}
    <section className="qa-caixa">
      <h2>{conexao ? 'QA revisado pela Ísis · somente leitura' : 'QA clássico · auditoria somente de leitura'}</h2>
      <p>Serviços em sequência, rastreio de falhas, dicionários, cópias, filtros, campos ignorados, reauditoria e relatório técnico PDF/XLSX em ZIP. As correções devem ser feitas pela pessoa responsável no ACTO.</p>
      <div className="qa-acoes">
        <button disabled={!!progresso} onClick={() => { setErro(''); window.abrirQAAvulso(); }}>Escolher serviços e rodar QA</button>
        <label className="qa-importar">Carregar QA clássico (JSON)<input type="file" accept=".json" disabled={!!progresso} onChange={e => window.qaCarregarJson(e.target)} /></label>
      </div>
      {progresso && <div className="qa-progresso" role="status"><span className="qa-progresso-icone" aria-hidden="true" /><div>
        <strong>{etapasIsis ? 'Ísis revisando o resultado, etapa por etapa' : 'QA clássico em andamento'}</strong><p>{etapasIsis?.servico || progresso}</p>
      </div></div>}
      {etapasIsis && <ol className="qa-etapas-isis" aria-label="Revisão da Ísis por etapa" aria-live="polite">
        {etapasIsis.etapas.map((e, i) => <li key={e.codEtapa} data-estado={e.estado}>
          <span>{i + 1}</span><div><strong>{e.nome}</strong><small>{ESTADOS[e.estado]}{e.detalhe ? ` · ${e.detalhe}` : ''}</small></div>
        </li>)}
      </ol>}
      {erro && <p className="qa-erro" role="alert">{erro}</p>}
      <div className="qa-original" ref={raiz} aria-busy={!!progresso} onClick={abrirCorrecao} dangerouslySetInnerHTML={{ __html: telas }} />
    </section>
    {correcao && <CorrecaoIsis sessao={sessao} {...correcao} aoFechar={() => setCorrecao(null)} />}
  </>;
}

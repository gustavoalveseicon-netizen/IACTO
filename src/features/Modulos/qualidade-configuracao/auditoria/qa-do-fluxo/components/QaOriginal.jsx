import { useEffect, useRef, useState } from 'react';
import { criarQaOriginal } from '../original/execucao.js';
import telas from '../original/telas.html?raw';
import { requisitarQa } from '../services/qaService.js';
import InvestigacaoIsis from '../isis/InvestigacaoIsis.jsx';
import '../original/estilos.css';

export default function QaOriginal({ sessao }) {
  const raiz = useRef(null), motor = useRef(null), requisicoes = useRef(0), chamadas = useRef(0);
  const [progresso, setProgresso] = useState(''), [erro, setErro] = useState(''), [revisao, setRevisao] = useState(0);
  useEffect(() => {
    const ctrl = new AbortController(), anteriores = new Map(), registradas = new Map();
    const original = criarQaOriginal({ raiz: raiz.current, sessao, progresso: setProgresso,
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
    <InvestigacaoIsis sessao={sessao} obterRelatorio={() => motor.current?.relatorio()} revisao={revisao} />
    <section className="qa-caixa">
      <h2>QA clássico · auditoria somente de leitura</h2>
      <p>Serviços em sequência, rastreio de falhas, dicionários, cópias, filtros, campos ignorados, reauditoria e relatório técnico PDF/XLSX em ZIP. As correções devem ser feitas pela pessoa responsável no ACTO.</p>
      <div className="qa-acoes">
        <button disabled={!!progresso} onClick={() => { setErro(''); window.abrirQAAvulso(); }}>Escolher serviços e rodar QA</button>
        <label className="qa-importar">Carregar QA clássico (JSON)<input type="file" accept=".json" disabled={!!progresso} onChange={e => window.qaCarregarJson(e.target)} /></label>
      </div>
      {progresso && <div className="qa-progresso" role="status"><span className="qa-progresso-icone" aria-hidden="true" /><div>
        <strong>QA clássico em andamento</strong><p>{progresso}</p>
      </div></div>}
      {erro && <p className="qa-erro" role="alert">{erro}</p>}
      <div className="qa-original" ref={raiz} aria-busy={!!progresso} dangerouslySetInnerHTML={{ __html: telas }} />
    </section>
  </>;
}

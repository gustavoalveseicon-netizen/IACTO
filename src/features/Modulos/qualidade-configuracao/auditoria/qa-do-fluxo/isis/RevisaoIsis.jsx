import { useEffect, useState } from 'react';
import { requisitarQa } from '../services/qaService.js';

// Com a Ísis conectada: escolhe o modelo que revisa o resultado do "Rodar QA".
export default function RevisaoIsis({ sessao, login, modelo, aoEscolher }) {
  const [modelos, setModelos] = useState([]), [erro, setErro] = useState('');
  useEffect(() => {
    const ctrl = new AbortController();
    requisitarQa(sessao, '/isis/modelos', { signal: ctrl.signal }).then(d => {
      if (ctrl.signal.aborted) return;
      setModelos(d.modelos);
      aoEscolher(atual => d.modelos.some(m => m.id === atual) ? atual : (d.modelos[0]?.id || ''));
    }).catch(e => { if (!ctrl.signal.aborted) setErro(e.message); });
    return () => ctrl.abort();
  }, [sessao, aoEscolher]);
  return <section className="qa-caixa">
    <span className="eyebrow">ÍSIS · REVISÃO DO QA ATIVA</span>
    <h2>Ísis conectada: {login}</h2>
    <p>Ao rodar o QA, a Ísis revisa o resultado de cada etapa, uma por vez, antes de ele aparecer. Se houver apontamentos, a etapa é conferida em blocos. O veredito da Ísis é o resultado oficial.</p>
    <p>Ela usa como referência os manuais da equipe: construção de processos, primeiros passos, propriedades dos campos, integração de CEP, acessos e usuário IACTO.</p>
    <p>As configurações (sem segredos e dados pessoais identificados) são enviadas ao Copilot corporativo; a revisão usa várias chamadas da sua licença.</p>
    <div className="qa-referencias"><label>Modelo da revisão<select value={modelo} onChange={e => aoEscolher(e.target.value)}>
      {modelos.map(m => <option key={m.id} value={m.id}>{m.nome}{m.multiplicador == null ? '' : ` · ${m.multiplicador}×`}</option>)}
    </select></label></div>
    {erro && <p className="qa-erro" role="alert">{erro}</p>}
  </section>;
}

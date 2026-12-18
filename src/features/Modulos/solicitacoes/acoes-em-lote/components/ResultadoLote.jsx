import { useState } from 'react';
import { chaveOs } from '../services/acoesLoteService.js';

export default function ResultadoLote({ resultado, onResolver, ocupado }) {
  const [acoes, setAcoes] = useState({});
  if (!resultado) return <p className="lote-muted">O resultado fica disponível após o processamento.</p>;
  return <div className="lote-resultados">
    <p>{resultado.ok.length} concluída(s) · {resultado.erro.length} com erro · {resultado.pendentes.filter(p => p.estado !== 'resolvido').length} pendente(s)</p>
    {!!resultado.ok.length && <details><summary>OSs concluídas</summary><p>{resultado.ok.map(i => i.seqFluxo).join(', ')}</p></details>}
    {!!resultado.erro.length && <details open><summary>Erros por OS</summary>{resultado.erro.map((i, n) => <p className="lote-error" key={`${chaveOs(i)}:${n}`}>OS {i.seqFluxo}: {i.motivo}</p>)}</details>}
    {!!resultado.pendentes.length && <div><h3>Pendências de decisão</h3>{resultado.pendentes.map(p => <div className="lote-pendente" key={chaveOs(p)}>
      <strong>OS {p.seqFluxo} · {p.etapaNome}</strong><p>{p.motivo}</p>
      {p.estado === 'resolvido' ? <p role="status">Resolvida</p> : p.estado === 'incerto' ? <p className="lote-warning">Resultado incerto. Confira a OS no ACTO antes de qualquer nova ação.</p> :
        p.opcoes.length ? <div className="lote-actions">
          <label>Ação para OS {p.seqFluxo}<select value={acoes[chaveOs(p)] || ''} disabled={ocupado || p.estado === 'resolvendo'}
            onChange={e => setAcoes({ ...acoes, [chaveOs(p)]: e.target.value })}><option value="">Escolha explicitamente</option>{p.opcoes.map(a => <option key={a.codAcao} value={a.codAcao}>{a.nome}</option>)}</select></label>
          <button disabled={ocupado || p.estado === 'resolvendo' || !acoes[chaveOs(p)]} onClick={() => onResolver(p, acoes[chaveOs(p)])}>{p.estado === 'resolvendo' ? 'Na fila…' : 'Revisar e avançar'}</button>
        </div> : <p className="lote-warning">Nenhuma ação disponível. Abra a OS no ACTO para revisar o fluxo.</p>}
    </div>)}</div>}
  </div>;
}

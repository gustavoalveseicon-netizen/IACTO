import { resumirGraficos, normalizarTexto } from '../lib/resultados.js';

const CORES = ['#008b9d', '#7a5bd1', '#d78426', '#3789d0', '#c55576', '#44965c', '#9957ad', '#bf713f', '#537bb5', '#aa8030', '#418c84', '#ca5460'];
export function corEtapa(nome) {
  const chave = normalizarTexto(nome).trim();
  let hash = 0;
  for (const letra of chave) hash = (hash * 31 + letra.charCodeAt(0)) >>> 0;
  return CORES[hash % CORES.length];
}
function GraficoSolicitantes({ titulo, resumo, dias = false, solicitante, onSolicitante }) {
  const campo = dias ? 'totalDias' : 'total';
  const linhas = [...resumo.solicitantes].sort((a, b) => b[campo] - a[campo]);
  const maximo = Math.max(1, ...linhas.map(l => l[campo]));
  return <section className="painel-box">
    <h2>{titulo}</h2>
    <div className="painel-legenda">{resumo.etapas.map(e => <span key={e}><i style={{ background: corEtapa(e) }} />{e}</span>)}</div>
    {dias && resumo.semData > 0 && <p className="painel-muted">{resumo.semData} OS(s) sem data válida não contribuem para a soma de dias.</p>}
    {linhas.map(l => <button key={l.nome} className="painel-barra" aria-pressed={solicitante === l.nome} onClick={() => onSolicitante(solicitante === l.nome ? '' : l.nome)}>
      <span className="painel-barra-label" title={l.nome}>{l.nome}</span>
      <span className="painel-trilho"><span className="painel-empilhada" style={{ width: `${l[campo] / maximo * 100}%` }}>
        {resumo.etapas.map(e => { const valor = (dias ? l.dias : l.contagens).get(e) || 0;
          return valor > 0 && <i key={e} title={`${e}: ${valor}${dias ? ' dias' : ' OSs'}`} style={{ width: `${valor / Math.max(1, l[campo]) * 100}%`, background: corEtapa(e) }} />;
        })}
      </span></span><strong>{l[campo]}{dias ? ' d' : ''}</strong>
    </button>)}
  </section>;
}
export default function GraficosPainel({ linhas, etapas, solicitante, onEtapa, onSolicitante }) {
  const resumo = resumirGraficos(linhas);
  if (!linhas.length) return null;
  return <div className="painel-graficos">
    <section className="painel-box">
      <h2>Solicitações por etapa</h2><p className="painel-muted">Clique em uma etapa para filtrar a lista. Clique novamente para limpar.</p>
      {resumo.servicos.map(s => <div key={s.nome} className="painel-grafico-servico">
        {resumo.servicos.length > 1 && <h3>{s.nome} <small>{s.total} OS(s)</small></h3>}
        {s.etapas.map(e => <button key={e.nome} className="painel-barra" aria-pressed={etapas.has(e.nome)} onClick={() => onEtapa(etapas.size === 1 && etapas.has(e.nome) ? '' : e.nome)}>
          <span className="painel-barra-label" title={e.nome}>{e.nome}</span>
          <span className="painel-trilho"><i style={{ width: `${e.total / Math.max(...s.etapas.map(i => i.total)) * 100}%`, background: corEtapa(e.nome) }} /></span><strong>{e.total}</strong>
        </button>)}
      </div>)}
    </section>
    <GraficoSolicitantes titulo="Solicitações por solicitante e etapa" resumo={resumo} solicitante={solicitante} onSolicitante={onSolicitante} />
    <GraficoSolicitantes titulo="Solicitante × tempo em aberto" resumo={resumo} dias solicitante={solicitante} onSolicitante={onSolicitante} />
  </div>;
}

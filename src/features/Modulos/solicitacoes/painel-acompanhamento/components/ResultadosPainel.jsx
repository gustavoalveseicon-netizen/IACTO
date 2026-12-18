import { useEffect, useMemo, useState } from 'react';
import { flushSync } from 'react-dom';
import GraficosPainel from './GraficosPainel.jsx';
import { COLUNAS_BASE, agruparServicos, descobrirColunas, filtrarResultados, filtrarTexto, formatarValor, linkOs, nomeEtapa, nomeSolicitante, valorColuna } from '../lib/resultados.js';

const CHAVE_COLUNAS = 'iacto.painel.colunas';
export default function ResultadosPainel({ consulta, ambiente }) {
  const [texto, setTexto] = useState('');
  const [etapas, setEtapas] = useState(new Set());
  const [solicitante, setSolicitante] = useState('');
  const [sort, setSort] = useState({ key: 'os', desc: false });
  const [config, setConfig] = useState(false);
  const [erro, setErro] = useState('');
  const [abertos, setAbertos] = useState(new Set());
  const [imprimindo, setImprimindo] = useState(false);
  useEffect(() => {
    const antes = () => flushSync(() => setImprimindo(true));
    const depois = () => setImprimindo(false);
    window.addEventListener('beforeprint', antes); window.addEventListener('afterprint', depois);
    return () => { window.removeEventListener('beforeprint', antes); window.removeEventListener('afterprint', depois); };
  }, []);
  const [colunas, setColunas] = useState(() => {
    try {
      const salvo = JSON.parse(localStorage.getItem(CHAVE_COLUNAS) || 'null');
      if (salvo == null) return COLUNAS_BASE;
      if (!Array.isArray(salvo) || salvo.some(c => !c || typeof c.key !== 'string' || typeof c.label !== 'string' ||
          (c.personalizado != null && typeof c.personalizado !== 'string') ||
          (c.visible != null && typeof c.visible !== 'boolean'))) throw new Error('Configuração inválida');
      return salvo;
    } catch (e) { console.warn('Não foi possível restaurar colunas do painel:', e.message); return COLUNAS_BASE; }
  });
  useEffect(() => {
    setColunas(anteriores => descobrirColunas(consulta.solicitacoes, consulta.colunas, anteriores));
  }, [consulta]);
  useEffect(() => {
    try { localStorage.setItem(CHAVE_COLUNAS, JSON.stringify(colunas)); }
    catch (e) { console.warn('Não foi possível persistir colunas do painel:', e.message); setErro('Não foi possível salvar as preferências de colunas neste navegador.'); }
  }, [colunas]);
  const base = useMemo(() => filtrarTexto(consulta.solicitacoes, texto), [consulta, texto]);
  const disponiveis = [...new Set(base.map(nomeEtapa))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const nomes = [...new Set(base.map(nomeSolicitante))].sort((a, b) => a.localeCompare(b, 'pt-BR'));
  const efetivas = new Set([...etapas].filter(e => disponiveis.includes(e)));
  const efetivoSolicitante = nomes.includes(solicitante) ? solicitante : '';
  const filtradas = filtrarResultados(base, efetivas, efetivoSolicitante);
  const grupos = agruparServicos(filtradas, sort);
  const visiveis = colunas.filter(c => c.visible);
  const temFiltro = efetivas.size > 0 || Boolean(efetivoSolicitante);
  function alternarColuna(indice) {
    if (colunas[indice].visible && visiveis.length === 1) { setErro('Mantenha ao menos uma coluna visível.'); return; }
    setErro(''); setColunas(atuais => atuais.map((c, i) => i === indice ? { ...c, visible: !c.visible } : c));
  }
  function mover(indice, passo) {
    const novas = [...colunas];
    [novas[indice], novas[indice + passo]] = [novas[indice + passo], novas[indice]];
    setColunas(novas);
  }
  function ordenar(key) { setSort(atual => ({ key, desc: atual.key === key ? !atual.desc : false })); }
  return <>
    <GraficosPainel linhas={base} etapas={efetivas} solicitante={efetivoSolicitante}
      onEtapa={e => setEtapas(new Set(e ? [e] : []))} onSolicitante={setSolicitante} />
    <section className="painel-box painel-resultados">
      <div className="painel-actions"><h2>Solicitações <small>{filtradas.length} / {consulta.solicitacoes.length}</small></h2>
        <button onClick={() => setConfig(v => !v)} aria-expanded={config}>Colunas</button>
      </div>
      {erro && <p className="painel-error" role="alert">{erro}</p>}
      {config && <div className="painel-colunas">
        <p>Mostrar, renomear e ordenar as colunas recebidas do ACTO.</p>
        {colunas.map((c, i) => <div key={c.key}>
          <input type="checkbox" aria-label={`Mostrar ${c.personalizado || c.label}`} checked={c.visible} onChange={() => alternarColuna(i)} />
          <input aria-label={`Nome da coluna ${c.label}`} value={c.personalizado ?? c.label} onChange={e => setColunas(atuais => atuais.map((a, n) => n === i ? { ...a, personalizado: e.target.value } : a))} />
          <button aria-label={`Mover ${c.label} para cima`} disabled={i === 0} onClick={() => mover(i, -1)}>↑</button>
          <button aria-label={`Mover ${c.label} para baixo`} disabled={i === colunas.length - 1} onClick={() => mover(i, 1)}>↓</button>
        </div>)}
        <button onClick={() => { setColunas(descobrirColunas(consulta.solicitacoes, consulta.colunas)); setErro(''); }}>Restaurar padrão</button>
      </div>}
      <div className="painel-filtros">
        <label>Pesquisar OSs<input type="search" value={texto} onChange={e => setTexto(e.target.value)} placeholder="OS, descrição, solicitante, etapa, executor…" /></label>
        <details><summary>Etapas: {efetivas.size ? `${efetivas.size} selecionada(s)` : 'Todas'}</summary>
          <button onClick={() => setEtapas(new Set(disponiveis))}>Marcar todas</button><button onClick={() => setEtapas(new Set())}>Limpar</button>
          {disponiveis.map(e => <label className="painel-check" key={e}><input type="checkbox" checked={efetivas.has(e)} onChange={() => {
            const nova = new Set(efetivas); if (nova.has(e)) nova.delete(e); else nova.add(e); setEtapas(nova);
          }} />{e}</label>)}
        </details>
        <label>Solicitante<select value={efetivoSolicitante} onChange={e => setSolicitante(e.target.value)}><option value="">Todos</option>{nomes.map(n => <option key={n}>{n}</option>)}</select></label>
        <button onClick={() => { setTexto(''); setEtapas(new Set()); setSolicitante(''); }}>Limpar filtros</button>
      </div>
      {grupos.length === 0 ? <p>Nenhuma solicitação encontrada{temFiltro || texto ? ' para estes filtros' : ' nos serviços selecionados'}.</p> :
        grupos.map(g => <details className="painel-grupo" key={g.nome} open={imprimindo || temFiltro || abertos.has(g.nome)} onToggle={e => {
          if (imprimindo) return;
          const aberto = e.currentTarget.open;
          setAbertos(anteriores => { const nova = new Set(anteriores); if (aberto) nova.add(g.nome); else nova.delete(g.nome); return nova; });
        }}>
          <summary>{g.nome} <small>{g.itens.length} OS(s)</small></summary>
          <div className="painel-table-scroll"><table>
            <thead><tr>{visiveis.map(c => <th key={c.key} aria-sort={sort.key === c.key ? sort.desc ? 'descending' : 'ascending' : 'none'}><button onClick={() => ordenar(c.key)}>{c.personalizado || c.label}{sort.key === c.key ? sort.desc ? ' ↓' : ' ↑' : ''}</button></th>)}</tr></thead>
            <tbody>{g.itens.map((os, i) => <tr key={`${os.seqFluxo}-${i}`}>{visiveis.map(c => {
              const valor = formatarValor(valorColuna(os, c.key)), link = c.key === 'os' ? linkOs(os, ambiente) : null;
              const status = /conclu/i.test(valor) ? 'concluido' : /andamento|execu/i.test(valor) ? 'andamento' :
                /aberto|novo|aguard|pendente/i.test(valor) ? 'aberto' : /cancelad/i.test(valor) ? 'cancelado' : 'outro';
              return <td key={c.key} title={valor}>{link ? <a href={link} target="_blank" rel="noopener noreferrer">{valor}</a> :
                c.key === 'status' ? <span className={`painel-status painel-status--${status}`}>{valor}</span> : valor}</td>;
            })}</tr>)}</tbody>
          </table></div>
        </details>)}
    </section>
  </>;
}

import { useEffect, useRef, useState } from 'react';
import { requisitarQa } from '../services/qaService.js';
import { organizarDiagnostico, SEVERIDADES } from './resumo.js';

const rotulos = { 'defeito-confirmado': 'Defeitos confirmados', investigar: 'Precisam de investigação',
  'falso-positivo': 'Falsos positivos', correto: 'Configurações corretas', inconclusivo: 'Inconclusivos' };
export default function InvestigacaoIsis({ sessao, obterRelatorio, revisao }) {
  const [modelos, setModelos] = useState([]), [modelo, setModelo] = useState(''), [expectativa, setExpectativa] = useState('');
  const [documentos, setDocumentos] = useState(''), [resultado, setResultado] = useState(null), [filtro, setFiltro] = useState('');
  const [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false), [carregando, setCarregando] = useState(true);
  const [progresso, setProgresso] = useState(null), [avisoProgresso, setAvisoProgresso] = useState('');
  const controller = useRef(null), modelosController = useRef(null);
  async function atualizarModelos() {
    modelosController.current?.abort();
    const ctrl = new AbortController();
    modelosController.current = ctrl;
    setCarregando(true); setErro('');
    try {
      const d = await requisitarQa(sessao, '/isis/modelos', { signal: ctrl.signal });
      if (!ctrl.signal.aborted) {
        setModelos(d.modelos);
        setModelo(atual => d.modelos.some(m => m.id === atual) ? atual : (d.modelos[0]?.id || ''));
      }
    } catch (e) { if (!ctrl.signal.aborted) setErro(e.message); }
    finally { if (!ctrl.signal.aborted) setCarregando(false); }
  }
  useEffect(() => {
    atualizarModelos();
    return () => { modelosController.current?.abort(); controller.current?.abort(); };
  }, [sessao]);
  useEffect(() => { controller.current?.abort(); setResultado(null); }, [revisao]);
  async function importar(evento) {
    const arquivos = [...evento.target.files];
    evento.target.value = '';
    if (arquivos.length > 20 || arquivos.some(f => f.size > 200000 || !/\.(txt|md|json)$/i.test(f.name))) {
      setErro('Use até 20 documentos TXT, Markdown ou JSON, com até 200 kB por arquivo.'); return;
    }
    try {
      const textos = await Promise.all(arquivos.map(async f => `DOCUMENTO: ${f.name}\n${await f.text()}`));
      const novo = [documentos, ...textos].filter(Boolean).join('\n\n');
      if (novo.length > 200000) throw new Error('As referências excedem 200 mil caracteres. Nada foi truncado.');
      setDocumentos(novo); setErro('');
    } catch (e) { setErro(e.message); }
  }
  async function investigar() {
    const atual = obterRelatorio();
    if (!atual?.svc?.codFluxo) { setErro('Rode o QA e abra um relatório de serviço antes de investigar.'); return; }
    if (!window.confirm('A Ísis consultará as configurações e, quando o serviço estiver identificado, a resposta de abertura da primeira etapa. Não avançará a solicitação nem executará suas integrações. Indicadores da abertura e configurações sanitizadas serão enviados ao Copilot corporativo; valores reais da abertura não serão enviados. A investigação pode usar várias chamadas, inclusive se for cancelada ou falhar. Nenhuma correção será aplicada. Continuar?')) return;
    controller.current = new AbortController();
    const ctrl = controller.current;
    const progressoId = Array.from(crypto.getRandomValues(new Uint8Array(16)), b => b.toString(16).padStart(2, '0')).join('');
    let acompanhar = true, timer;
    setOcupado(true); setErro(''); setResultado(null);
    setProgresso({ fase: 'Iniciando investigação', detalhe: 'Preparando a consulta ao ACTO.' });
    setAvisoProgresso('');
    async function consultarProgresso() {
      try {
        const estado = await requisitarQa(sessao, `/isis/progresso?id=${progressoId}`, { signal: ctrl.signal });
        if (acompanhar && estado.ativo) setProgresso(estado.progresso);
        if (acompanhar) setAvisoProgresso('');
      } catch (e) {
        if (acompanhar && !ctrl.signal.aborted) setAvisoProgresso(`Não foi possível atualizar o andamento: ${e.message}. A investigação continua; tentando novamente.`);
      }
      if (acompanhar && !ctrl.signal.aborted) timer = setTimeout(consultarProgresso, 1000);
    }
    try {
      const requisicao = requisitarQa(sessao, '/isis/investigar', { metodo: 'POST',
        corpo: { codFluxo: Number(atual.svc.codFluxo), codCatalogo: atual.svc.codCatalogo == null ? undefined : Number(atual.svc.codCatalogo),
          modelo, expectativa, documentos, progressoId }, signal: ctrl.signal });
      consultarProgresso();
      const dados = await requisicao;
      if (!ctrl.signal.aborted) setResultado(dados);
    } catch (e) { if (!ctrl.signal.aborted) setErro(e.message); }
    finally {
      acompanhar = false;
      clearTimeout(timer);
      ctrl.abort();
      if (controller.current === ctrl) { setOcupado(false); setProgresso(null); setAvisoProgresso(''); }
    }
  }
  function exportar() {
    const { percentual, situacao, categorias, bloqueioCliente, desconhecido } = organizarDiagnostico(resultado);
    const dados = { ...resultado, resumo: { percentual, situacao, categorias, bloqueioCliente, desconhecido } };
    const url = URL.createObjectURL(new Blob([JSON.stringify(dados, null, 2)], { type: 'application/json' }));
    const a = document.createElement('a'); a.href = url; a.download = `isis_qa_${resultado.fluxo.codFluxo}.json`; a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  const resumo = resultado ? organizarDiagnostico(resultado) : null;
  const visiveis = resumo?.linhas.filter(r => !filtro || r.classificacao === filtro) || [];
  const escolhido = modelos.find(m => m.id === modelo);
  const numero = valor => valor == null ? 'não informado' : valor.toLocaleString('pt-BR');
  return <section className="qa-caixa qa-isis">
    <span className="eyebrow">ÍSIS QA · INVESTIGAÇÃO COM EVIDÊNCIAS</span>
    <h2>Entender antes de apontar um erro</h2>
    <p>Coleta → investigação → rastreamento → validação → diagnóstico → relatório. O QA clássico permanece completo abaixo.</p>
    <p>Os modelos são consultados na sua conta corporativa. Cada investigação pode gerar várias chamadas; o consumo depende da licença, inclusive em caso de falha ou cancelamento.</p>
    <div className="qa-referencias">
      <label>Modelo corporativo<select value={modelo} onChange={e => setModelo(e.target.value)} disabled={ocupado || carregando}>
        {modelos.map(m => <option key={m.id} value={m.id}>{m.nome} · {m.multiplicador == null ? 'consumo não informado' : `${numero(m.multiplicador)}× (multiplicador informado)`}</option>)}</select>
        <small>Entrada: {numero(escolhido?.entrada)} tokens · Saída máxima: {numero(escolhido?.saida)} tokens. O multiplicador, quando informado, pode se aplicar apenas a planos específicos; consulte sua licença.</small>
        <button type="button" onClick={atualizarModelos} disabled={ocupado || carregando}>{carregando ? 'Atualizando modelos…' : 'Atualizar modelos disponíveis'}</button>
      </label>
      <label>Lógica esperada do serviço<textarea value={expectativa} onChange={e => setExpectativa(e.target.value)} maxLength={30000}
        placeholder="Regras de negócio, finalidade do serviço e como os dados devem percorrer o fluxo…" disabled={ocupado} /></label>
      <label>Documentos e referências de processo<textarea value={documentos} onChange={e => setDocumentos(e.target.value)}
        maxLength={200000} placeholder="Cole a documentação do processo ou importe arquivos textuais." disabled={ocupado} /></label>
      <label>Importar referências (TXT, Markdown, JSON)<input type="file" multiple accept=".txt,.md,.json" onChange={importar} disabled={ocupado} /></label>
    </div>
    <div className="qa-acoes">
      <button onClick={investigar} disabled={ocupado || carregando || !modelo}>{ocupado ? 'Investigação em andamento…' : 'Investigar com a Ísis QA'}</button>
      {ocupado && <button onClick={() => { controller.current?.abort(); setErro('Investigação cancelada; nenhum diagnóstico foi aprovado.'); }}>Cancelar investigação</button>}
      {resultado && <><button onClick={exportar}>Salvar diagnóstico e evidências (JSON)</button><button onClick={() => window.print()}>Imprimir diagnóstico / PDF</button></>}
    </div>
    {ocupado && progresso && <div className="qa-progresso" role="status" aria-live="polite">
      <span className="qa-progresso-icone" aria-hidden="true" />
      <div><strong>{progresso.fase}</strong><p>{progresso.detalhe}</p>
        <small>O andamento acompanha a operação real; o tempo pode variar conforme o ACTO e o modelo.</small>
        {avisoProgresso && <p className="qa-progresso-aviso">{avisoProgresso}</p>}
      </div>
    </div>}
    {erro && <p className="qa-erro" role="alert">{erro}</p>}
    {resultado && <div className="qa-diagnostico">
      <h3>{resultado.fluxo.nome}</h3><p>{resultado.escopo} · {resultado.resultados.length} itens · {new Date(resultado.geradoEm).toLocaleString('pt-BR')}</p>
      {resultado.consumo && <p>Consumo informado pelo Copilot: {numero(resultado.consumo.entrada)} tokens de entrada · {numero(resultado.consumo.saida)} de saída · {numero(resultado.consumo.total)} no total · {resultado.consumo.chamadas} chamada(s). O custo depende da licença e das tarifas da conta.</p>}
      {resultado.parcial && <p className="qa-erro">Coleta parcial. As conclusões estão limitadas a investigação/inconclusivo.</p>}
      <div className="qa-resumo">
        <div className="qa-nota"><strong>{resumo.percentual}%</strong><span>{resumo.situacao}</span></div>
        <p>Nota da configuração avaliada: cada diagnóstico de defeito confirmado desconta pontos conforme a severidade.
          Um impacto confirmado no cliente impede a aprovação; pendências e coleta parcial exigem investigação.
          O mesmo defeito pode aparecer em mais de um diagnóstico. A nota não testa a execução real nem garante o funcionamento do serviço.</p>
        <div className="qa-legenda-severidade" aria-label="Desconto por severidade">
          {Object.entries(SEVERIDADES).map(([id, s]) => <span className={`qa-severidade--${id}`} key={id}>
            {s.nome}: −{s.desconto} pontos</span>)}
        </div>
        {resumo.bloqueioCliente && <p className="qa-erro">Não aprovado: há defeito confirmado com impacto no cliente.</p>}
        {resumo.desconhecido && <p className="qa-erro">Não é possível concluir a aprovação: falta localização, severidade ou avaliação do impacto no cliente.</p>}
        <div className="qa-resumo-categorias">{resumo.categorias.map(c => <div key={c.id} className="qa-resumo-categoria" data-estado={c.estado}>
          <strong>{c.nome}</strong><span>{c.estado} · {c.total} item(ns)</span>
        </div>)}</div>
        <p>“Não avaliado” não significa aprovado. Consulte também as evidências e os itens inconclusivos.</p>
      </div>
      <div className="qa-classificacoes"><button aria-pressed={!filtro} onClick={() => setFiltro('')}>Todos ({resultado.resultados.length})</button>
        {Object.entries(rotulos).map(([id, texto]) => <button key={id} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>
          {texto} ({resultado.resultados.filter(r => r.classificacao === id).length})</button>)}</div>
      {visiveis.map(r => <article className={`qa-achado qa-achado--${r.classificacao} ${r.severidade ? `qa-severidade--${r.severidade}` : ''}`} key={r.id}>
        <div className="qa-achado-cabecalho"><strong>{r.locais.length ? r.locais.join(' → ') : r.contextoGeral ? 'Serviço · configuração geral' : 'Etapa não identificada'}</strong>
          <span className="qa-achado-tag">{r.severidade ? `Severidade ${SEVERIDADES[r.severidade]?.nome || 'não informada'}` : rotulos[r.classificacao]}</span></div>
        <p className="qa-achado-local">{r.titulo} · {r.id}</p><h4>{r.problema}</h4>
        <dl><dt>Impacto</dt><dd>{r.impacto}</dd><dt>Como corrigir</dt><dd>{r.correcao}</dd></dl>
        <details><summary>Evidência e rastreamento</summary><dl><dt>Evidência</dt><dd>{r.evidencia}</dd>
          <dt>Rastreamento dos dados</dt><dd>{r.rastreio}</dd></dl></details>
        <details><summary>Configuração e evidências citadas</summary>{r.evidencias.map(id => <pre key={id}>
          {JSON.stringify(resultado.evidencias.find(e => e.id === id), null, 2)}</pre>)}</details>
      </article>)}
    </div>}
  </section>;
}

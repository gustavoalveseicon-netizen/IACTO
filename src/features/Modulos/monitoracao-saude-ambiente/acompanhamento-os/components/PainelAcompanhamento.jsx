import { useEffect, useState } from 'react';
import { Activity, CircleAlert, Pause, Play } from 'lucide-react';
import { buscarEtapas, buscarTotais, ErroApi } from '../../../../../shared/api/acompanhamentoService.js';
import { alternarEtapa, etapasComQuantidade, quantidadesPorEtapa, registrarNaSerie, TAMANHO_PAGINA, valorDaEtapa } from '../../../../../shared/utils/consulta.js';

const CORES = ['#008f9d', '#dd991b', '#8a5bd1', '#df6680'];
const hora = new Intl.DateTimeFormat('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

function formatarData(valor) {
  if (valor == null || valor === '') return '—';
  const data = new Date(valor);
  return Number.isNaN(data.getTime()) ? String(valor) : data.toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
}

function mostrarValor(valor) {
  return valor == null || valor === '' ? '—' : String(valor);
}

function Grafico({ serie, selecionadas, nomes }) {
  if (!serie.length) return <div className="aos-chart-empty">Aguardando a primeira leitura do ACTO.</div>;
  const series = [
    { nome: 'OSs abertas', cor: '#2476e8', valor: (ponto) => ponto.abertas },
    ...selecionadas.map((codigo, index) => ({
      nome: nomes.find((item) => item.codEtapa === codigo)?.nome || `Etapa ${codigo}`,
      cor: CORES[index],
      valor: (ponto) => valorDaEtapa(ponto, codigo),
    })),
  ];
  const maximo = Math.max(1, ...series.flatMap((linha) => serie.map(linha.valor)));
  const x = (index) => serie.length === 1 ? 300 : 40 + index * 520 / (serie.length - 1);
  const y = (valor) => 145 - valor / maximo * 120;
  return (
    <>
      <div className="aos-chart-legend">{series.map((linha) => <span key={linha.nome}><i style={{ background: linha.cor }} />{linha.nome}</span>)}</div>
      <svg className="aos-chart" viewBox="0 0 600 180" role="img" aria-label={`Curva da sessão com ${serie.length} ponto(s); último total de OSs abertas: ${serie.at(-1).abertas}`}>
        {[0, 1, 2, 3].map((item) => <line key={item} x1="40" x2="560" y1={25 + item * 40} y2={25 + item * 40} stroke="#e9eff4" />)}
        {series.map((linha) => <g key={linha.nome}>
          <polyline fill="none" stroke={linha.cor} strokeWidth="3" strokeLinejoin="round" strokeLinecap="round" points={serie.map((ponto, index) => `${x(index)},${y(linha.valor(ponto))}`).join(' ')} />
          {serie.map((ponto, index) => <circle key={ponto.tempo.getTime()} cx={x(index)} cy={y(linha.valor(ponto))} r="3.5" fill={linha.cor}><title>{`${linha.nome}: ${linha.valor(ponto)} · ${hora.format(ponto.tempo)}`}</title></circle>)}
        </g>)}
        <text x="40" y="170" fill="#8797a6" fontSize="11">{hora.format(serie[0].tempo)}</text>
        {serie.length > 1 && <text x="560" y="170" fill="#8797a6" fontSize="11" textAnchor="end">{hora.format(serie.at(-1).tempo)}</text>}
      </svg>
      <p className="aos-muted">Escala: 0 a {maximo.toLocaleString('pt-BR')} OSs. A série existe apenas nesta sessão.</p>
    </>
  );
}

export default function PainelAcompanhamento({ session, servico, onExpired }) {
  const [totais, setTotais] = useState(null);
  const [nomes, setNomes] = useState([]);
  const [erroEtapas, setErroEtapas] = useState('');
  const [serie, setSerie] = useState([]);
  const [selecionadas, setSelecionadas] = useState([]);
  const [avisoFiltro, setAvisoFiltro] = useState('');
  const [erro, setErro] = useState('');
  const [ultimaLeitura, setUltimaLeitura] = useState(null);
  const [pausado, setPausado] = useState(false);
  const [pagina, setPagina] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    buscarEtapas(session, servico.codCatalogo, controller.signal).then((itens) => {
      if (!controller.signal.aborted) setNomes(itens);
    }).catch((error) => {
      if (controller.signal.aborted) return;
      if (error instanceof ErroApi && error.status === 401) return onExpired();
      setErroEtapas(`Não foi possível carregar os nomes das etapas: ${error.message}`);
    });
    return () => controller.abort();
  }, [session, servico, onExpired]);

  useEffect(() => {
    if (pausado) return undefined;
    const controller = new AbortController();
    let timer;
    let emCurso = false;
    let falhas = 0;
    let primeiraLeitura = true;

    async function consultar() {
      if (controller.signal.aborted || (document.hidden && !primeiraLeitura) || emCurso) return;
      primeiraLeitura = false;
      emCurso = true;
      const inicio = Date.now();
      try {
        const resultado = await buscarTotais(session, servico.codCatalogo, controller.signal, pagina);
        if (controller.signal.aborted) return;
        const agora = new Date();
        setTotais({ ...resultado, pagina });
        const ultimaPagina = Math.max(0, Math.ceil(resultado.abertas / TAMANHO_PAGINA) - 1);
        if (pagina > ultimaPagina) setPagina(ultimaPagina);
        setUltimaLeitura(agora);
        setErro('');
        falhas = 0;
        setSerie((anterior) => registrarNaSerie(anterior.map((ponto) => ({ ...ponto })), resultado.abertas, agora, quantidadesPorEtapa(resultado.etapas)));
      } catch (error) {
        if (controller.signal.aborted) return;
        if (error instanceof ErroApi && error.status === 401) {
          onExpired();
          return;
        }
        falhas += 1;
        setErro(`Não foi possível ler as OSs: ${error.message} Tentando novamente.`);
      } finally {
        emCurso = false;
        if (!controller.signal.aborted && !document.hidden) {
          const atraso = falhas ? Math.min(30000, 1000 * 2 ** Math.min(falhas, 5)) : Math.max(0, 1000 - (Date.now() - inicio));
          timer = setTimeout(consultar, atraso);
        }
      }
    }

    function visibilidade() {
      if (!document.hidden && !emCurso) {
        clearTimeout(timer);
        consultar();
      } else if (document.hidden) {
        clearTimeout(timer);
      }
    }

    document.addEventListener('visibilitychange', visibilidade);
    consultar();
    return () => {
      controller.abort();
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visibilidade);
    };
  }, [session, servico, pausado, pagina, onExpired]);

  const etapas = totais ? etapasComQuantidade(totais.etapas, nomes) : [];
  const totalPaginas = totais ? Math.max(1, Math.ceil(totais.abertas / TAMANHO_PAGINA)) : 1;
  const paginaAtual = totais?.pagina === pagina;
  const metricas = [
    ['OSs abertas', totais?.abertas],
    ['Em andamento', totais?.emAtendimento],
    ['Concluídas hoje', null],
    ['Aguardando', totais?.pendentes],
    ['Atrasadas', totais?.atrasadas],
  ];

  function alternar(codigo) {
    const resultado = alternarEtapa(selecionadas, codigo);
    setSelecionadas(resultado.selecionadas);
    setAvisoFiltro(resultado.limite ? 'Selecione até quatro etapas por vez.' : '');
  }

  return (
    <section className="aos-dashboard" aria-labelledby="aos-panel-title">
      <div className="aos-dashboard-title"><div><span className="eyebrow">DADOS DO ACTO · SOMENTE LEITURA</span><h2 id="aos-panel-title">Monitoramento de OSs</h2><p>Totais ao vivo do serviço selecionado.</p></div><Activity size={25} aria-hidden="true" /></div>
      <div className="aos-info"><CircleAlert size={18} /><span>Os dados são consultados no ACTO em modo de leitura e não são gravados pelo IACTO React. Concluídas e histórico anterior ainda não estão conectados.</span></div>
      <div className="aos-live"><span role="status">{pausado ? 'Atualização pausada' : erro ? 'Dados desatualizados' : ultimaLeitura ? `Atualizado às ${hora.format(ultimaLeitura)}` : 'Conectando ao ACTO...'}</span><button onClick={() => setPausado(!pausado)} aria-pressed={pausado}>{pausado ? <Play size={14} /> : <Pause size={14} />}{pausado ? 'Retomar atualização' : 'Pausar atualização'}</button></div>
      {erro && <div className="aos-error" role="alert">{erro}</div>}
      {erroEtapas && <div className="aos-warning" role="status">{erroEtapas} Os códigos serão exibidos no lugar dos nomes.</div>}
      {totais && !totais.conferem && <div className="aos-warning" role="status">Os totais por status não conferem com o total de abertas; os indicadores por status podem estar incompletos.</div>}
      <div className={`aos-metrics${erro ? ' aos-metrics--stale' : ''}`}>
        {metricas.map(([label, valor]) => <div className="aos-metric" key={label}><span>{label}</span><strong>{valor == null ? '—' : valor.toLocaleString('pt-BR')}</strong><small>{label === 'Concluídas hoje' ? 'Ainda não conectado' : ultimaLeitura ? 'Última leitura' : 'Aguardando leitura'}</small></div>)}
      </div>
      <div className="aos-dashboard-grid">
        <div className="aos-box">
          <h3>OSs abertas ao vivo</h3><p className="aos-muted">Um ponto por minuto. Selecione até quatro etapas para comparar.</p>
          <div className="aos-filters" role="group" aria-label="Etapas no gráfico">{etapas.map((item) => <button key={item.codEtapa} aria-pressed={selecionadas.includes(item.codEtapa)} onClick={() => alternar(item.codEtapa)}>{item.nome} <span>{item.quantidade}</span></button>)}</div>
          {avisoFiltro && <p className="aos-warning" role="status">{avisoFiltro}</p>}
          <Grafico serie={serie} selecionadas={selecionadas} nomes={nomes} />
        </div>
        <div className="aos-box"><h3>Etapa atual das OSs</h3><p className="aos-muted">Uma OS pode estar em mais de uma etapa.</p>{!totais ? <p className="aos-muted">Aguardando leitura.</p> : etapas.length ? <ul className="aos-stage-list">{etapas.map((item) => <li key={item.codEtapa}><span>{item.nome}</span><strong>{item.quantidade.toLocaleString('pt-BR')}</strong></li>)}</ul> : <p className="aos-muted">{totais.abertas ? 'O ACTO não informou as etapas deste serviço.' : 'Nenhuma OS aberta neste serviço.'}</p>}</div>
      </div>
      <section className="aos-box aos-records" aria-labelledby="aos-records-title">
        <div className="aos-records-heading">
          <div><h3 id="aos-records-title">OSs abertas</h3><p className="aos-muted">Registros do serviço selecionado, diretamente do ACTO.</p></div>
          {totais && <span className="aos-records-count">{totais.abertas.toLocaleString('pt-BR')} OS(s)</span>}
        </div>
        {!totais || !paginaAtual ? <p className="aos-muted">{erro ? 'Não foi possível carregar esta página.' : 'Carregando OSs...'}</p> : totais.solicitacoes === null ? (
          <p className="aos-warning" role="status">O ACTO não retornou a lista de OSs nesta consulta.</p>
        ) : !totais.solicitacoes.length ? (
          <p className="aos-muted">{totais.abertas ? 'Nenhuma OS retornada nesta página.' : 'Nenhuma OS aberta neste serviço.'}</p>
        ) : (
          <div className="aos-records-scroll">
            <table className="aos-records-table">
              <thead><tr><th scope="col">OS</th><th scope="col">Solicitante</th><th scope="col">Abertura</th><th scope="col">Status</th><th scope="col">Etapa atual</th><th scope="col">Executor</th></tr></thead>
              <tbody>{totais.solicitacoes.map((os, index) => <tr key={`${os.seqFluxo}-${index}`}><td>{mostrarValor(os.seqFluxo)}</td><td>{mostrarValor(os.solicitante)}</td><td>{formatarData(os.dataSolicitacao)}</td><td>{mostrarValor(os.status)}</td><td>{mostrarValor(os.etapa)}</td><td>{mostrarValor(os.executorAtual)}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        {totais && totalPaginas > 1 && <div className="aos-pagination">
          <button type="button" className="aos-secondary" onClick={() => setPagina((valor) => Math.max(0, valor - 1))} disabled={pausado || pagina <= 0}>Anterior</button>
          <span>Página {pagina + 1} de {totalPaginas}</span>
          <button type="button" className="aos-secondary" onClick={() => setPagina((valor) => Math.min(totalPaginas - 1, valor + 1))} disabled={pausado || pagina >= totalPaginas - 1}>Próxima</button>
          {pausado && <span>Retome a atualização para mudar de página.</span>}
        </div>}
      </section>
    </section>
  );
}

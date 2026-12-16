import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ClipboardCheck, Copy, Layers3 } from 'lucide-react';
import { ErroApi } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import { carregarGrid, compararOs, dataValida, filtrarPorData } from './consultaDuplicadas.js';
import { nomeStatus, statusOs } from './statusOs.js';
import './verificacao-os-duplicada.css';

export default function PainelDuplicadas({ session, servico, onExpired }) {
  const [dados, setDados] = useState(null);
  const [selecionados, setSelecionados] = useState([]);
  const [resultado, setResultado] = useState(null);
  const [erro, setErro] = useState('');
  const [progresso, setProgresso] = useState(null);
  const [codStatus, setCodStatus] = useState(-2);
  const [dataInicio, setDataInicio] = useState('');
  const [dataFim, setDataFim] = useState('');
  const operacao = useRef(null);

  useEffect(() => () => operacao.current?.abort(), []);

  const periodoInvalido = Boolean((dataInicio && !dataValida(dataInicio)) || (dataFim && !dataValida(dataFim)) || (dataInicio && dataFim && dataInicio > dataFim));
  const filtroDatas = dados && !periodoInvalido ? filtrarPorData(dados.registros, dataInicio, dataFim) : null;

  async function carregar() {
    operacao.current?.abort();
    const controller = new AbortController();
    operacao.current = controller;
    setDados(null);
    setResultado(null);
    setSelecionados([]);
    setErro('');
    setProgresso('Iniciando consulta ao ACTO...');
    try {
      const grid = await carregarGrid(session, servico.codCatalogos || servico.codCatalogo, controller.signal,
        (lidas, total, alterado) => {
          if (!controller.signal.aborted) setProgresso(`OSs lidas: ${lidas} · total informado: ${total}.${alterado ? ' O total mudou durante a consulta; continuando a leitura.' : ''}`);
        }, codStatus);
      if (!controller.signal.aborted) setDados(grid);
    } catch (error) {
      if (!controller.signal.aborted) {
        if (error instanceof ErroApi && error.status === 401) onExpired();
        else setErro(error.message);
      }
    } finally {
      if (!controller.signal.aborted) setProgresso(null);
    }
  }

  function mudarStatus(event) {
    setCodStatus(Number(event.target.value));
    setDados(null);
    setResultado(null);
    setSelecionados([]);
    setErro('');
  }

  function cancelar() {
    operacao.current?.abort();
    setProgresso(null);
    setErro('Consulta cancelada. Nenhuma análise foi concluída.');
  }

  function alternar(campo) {
    setSelecionados(atual => atual.includes(campo) ? atual.filter(item => item !== campo) : [...atual, campo]);
    setResultado(null);
    setErro('');
  }

  function verificar() {
    setErro('');
    try {
      setResultado(compararOs(filtroDatas.registros, selecionados));
    } catch (error) {
      setResultado(null);
      setErro(error.message);
    }
  }

  return (
    <div className="duplicadas">
      <section className="aos-box">
        <h2>Consultar e comparar OSs</h2>
        <p className="aos-muted">Serviços da consulta: {servico.nome}. A leitura inclui somente os serviços selecionados.</p>
        <p className="aos-muted">Escolha o status das OSs antes de carregá-las. A consulta é somente de leitura e pode demorar em serviços com muitas OSs.</p>
        <label className="duplicadas-status">Status das OSs
          <select value={codStatus} onChange={mudarStatus} disabled={Boolean(progresso)}>
            {statusOs.map(status => <option key={status.codigo} value={status.codigo}>{status.nome}</option>)}
          </select>
        </label>
        <div className="duplicadas-periodo" role="group" aria-label="Período de abertura">
          <label>Data de abertura inicial<input type="date" value={dataInicio} max={dataFim || '9999-12-31'} onChange={event => { setDataInicio(event.target.value); setResultado(null); }} disabled={Boolean(progresso)} /></label>
          <label>Data de abertura final<input type="date" value={dataFim} min={dataInicio || undefined} max="9999-12-31" onChange={event => { setDataFim(event.target.value); setResultado(null); }} disabled={Boolean(progresso)} /></label>
        </div>
        <p className="aos-muted">O período é opcional e aplicado após carregar todas as OSs do status escolhido; não reduz o tempo de consulta ao ACTO.</p>
        {periodoInvalido && <div className="aos-error" role="alert">Informe um período de abertura válido, com a data inicial anterior ou igual à final.</div>}
        <div className="duplicadas-acoes">
          <button type="button" className="aos-primary" onClick={carregar} disabled={Boolean(progresso)}>{dados ? 'Atualizar OSs' : 'Carregar OSs e campos'}</button>
          {progresso && <button type="button" className="aos-secondary" onClick={cancelar}>Cancelar consulta</button>}
        </div>
        {progresso && <p role="status">{progresso}</p>}
        {erro && <div className="aos-error" role="alert">{erro}</div>}
      </section>
      {dados && (
        <section className="aos-box">
          <h2>Escolha os campos para comparação</h2>
          {dados.totalAlterado && <div className="aos-warning" role="status">O total de OSs mudou durante a consulta. A análise continuará com as OSs carregadas, mas a lista pode estar incompleta ou conter dados desatualizados. OSs repetidas na leitura são consideradas apenas uma vez.</div>}
          {dados.colunasInferidas && dados.registros.length > 0 && <div className="aos-warning" role="status">O ACTO não informou as colunas em todas as páginas. Alguns campos podem não aparecer ou ser exibidos pelo código; confira os dados antes de usar o resultado.</div>}
          <p className="aos-muted">{dados.registros.length} OS(s) carregada(s){filtroDatas && (dataInicio || dataFim) ? ` · ${filtroDatas.registros.length} no período` : ''}. Todos os campos escolhidos precisam coincidir; diferenças de maiúsculas e espaços nas pontas são ignoradas. OSs com campos vazios não são comparadas.</p>
          {filtroDatas?.semData > 0 && <div className="aos-warning" role="status">{filtroDatas.semData} OS(s) sem data de abertura reconhecível foram excluídas do filtro de período.</div>}
          {!dados.registros.length ? <p>O ACTO não retornou OSs para os serviços selecionados com este status. Confira a seleção em Trocar serviços.{codStatus !== -2 && ' Para ampliar a consulta, selecione Todos os status e carregue novamente.'}</p> : !periodoInvalido && !filtroDatas.registros.length ? <p>Nenhuma OS com data reconhecível no período selecionado.</p> : (
            <>
              <fieldset className="duplicadas-campos">
                <legend>Campos do grid</legend>
                {dados.colunas.map(coluna => <label key={coluna.col}><input type="checkbox" checked={selecionados.includes(coluna.col)} onChange={() => alternar(coluna.col)} /><span>{coluna.tit}</span></label>)}
              </fieldset>
              <button type="button" className="aos-primary" disabled={!selecionados.length || periodoInvalido} onClick={verificar}>Verificar duplicadas</button>
            </>
          )}
        </section>
      )}
      {resultado && (
        <section className="aos-box" aria-live="polite">
          <div className="duplicadas-resumo">
            <div className="duplicadas-resumo-titulo">
              <span className="eyebrow">RESUMO DA ANÁLISE</span>
              <h2>Resultado da verificação</h2>
              <p className="aos-muted">Status consultado: {statusOs.find(status => status.codigo === codStatus).nome}.</p>
              {(dataInicio || dataFim) && <p className="aos-muted">Abertura: {dataInicio ? dataInicio.split('-').reverse().join('/') : 'sem início'} até {dataFim ? dataFim.split('-').reverse().join('/') : 'sem fim'}.</p>}
              <p className="aos-muted">A leitura ocorre em páginas e não é uma fotografia simultânea: alterações durante a consulta podem afetar o resultado.</p>
            </div>
            <dl className="duplicadas-indicadores" aria-label="Indicadores da verificação">
              <div className="duplicadas-indicador duplicadas-indicador--duplicadas">
                <span className="duplicadas-indicador-icone"><Copy size={18} aria-hidden="true" /></span>
                <dt>OSs duplicadas</dt>
                <dd>{resultado.grupos.reduce((total, grupo) => total + grupo.length, 0).toLocaleString('pt-BR')}</dd>
                <small>OSs nos grupos iguais</small>
              </div>
              <div className="duplicadas-indicador duplicadas-indicador--grupos">
                <span className="duplicadas-indicador-icone"><Layers3 size={18} aria-hidden="true" /></span>
                <dt>Grupos encontrados</dt>
                <dd>{resultado.grupos.length.toLocaleString('pt-BR')}</dd>
                <small>Conjuntos de OSs iguais</small>
              </div>
              <div className="duplicadas-indicador duplicadas-indicador--comparadas">
                <span className="duplicadas-indicador-icone"><ClipboardCheck size={18} aria-hidden="true" /></span>
                <dt>OSs comparadas</dt>
                <dd>{(filtroDatas.registros.length - resultado.ignoradas).toLocaleString('pt-BR')}</dd>
                <small>Com campos preenchidos</small>
              </div>
              <div className="duplicadas-indicador duplicadas-indicador--ignoradas">
                <span className="duplicadas-indicador-icone"><AlertCircle size={18} aria-hidden="true" /></span>
                <dt>Não comparadas</dt>
                <dd>{resultado.ignoradas.toLocaleString('pt-BR')}</dd>
                <small>Com algum campo vazio</small>
              </div>
            </dl>
          </div>
          {!resultado.grupos.length ? <p>Nenhuma duplicidade encontrada entre as OSs comparáveis.</p> : resultado.grupos.map((grupo, indice) => (
            <div className="duplicadas-grupo" key={grupo[0].seqFluxo}>
              <h3>Grupo {indice + 1} · {grupo.length} OSs</h3>
              <div className="aos-records-scroll"><table className="aos-records-table">
                <thead><tr><th>OS</th>{servico.codCatalogos?.length > 1 && <th>Serviço</th>}<th>Status</th>{selecionados.filter(campo => campo !== 'status').map(campo => <th key={campo}>{dados.colunas.find(c => c.col === campo)?.tit || campo}</th>)}</tr></thead>
                <tbody>{grupo.map(os => <tr key={os.seqFluxo}><td>{os.seqFluxo}</td>{servico.codCatalogos?.length > 1 && <td>{os.servico || os.codCatalogo || 'Não informado'}</td>}<td><span className="duplicadas-status-badge">{nomeStatus(os.valores.status)}</span></td>{selecionados.filter(campo => campo !== 'status').map(campo => <td key={campo}>{String(os.valores[campo])}</td>)}</tr>)}</tbody>
              </table></div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { AlertTriangle, Archive, ArrowLeft, Ban, CheckCircle2, Download, HelpCircle, LoaderCircle, RefreshCw, Search, Trash2, Workflow, X } from 'lucide-react';
import SessaoActo from '../../../../../shared/components/SessaoActo.jsx';
import { analisarFluxo, excluirFluxo, listarFluxos } from './exclusaoFluxoService.js';
import {
  avaliarImpacto, filtrarFluxos, LIMITE_LOTE, MOTIVO_MAXIMO, MOTIVO_MINIMO, preverResultado, totalOsAbertas,
} from './analise.js';
import './exclusao-fluxo.css';

const PALAVRA = 'EXCLUIR';
const RESULTADOS = {
  arquivado: { rotulo: 'Arquivado', icone: Archive },
  removido: { rotulo: 'Excluído', icone: CheckCircle2 },
  'ja-inativo': { rotulo: 'Já estava inativo', icone: Archive },
  recusado: { rotulo: 'Recusado', icone: Ban },
  incerto: { rotulo: 'Não confirmado', icone: HelpCircle },
  erro: { rotulo: 'Erro', icone: AlertTriangle },
  pendente: { rotulo: 'Na fila', icone: LoaderCircle },
  excluindo: { rotulo: 'Excluindo', icone: LoaderCircle },
  cancelado: { rotulo: 'Não executado', icone: Ban },
};

function formatarData(valor) {
  const data = valor ? new Date(valor) : null;
  return data && !Number.isNaN(data.getTime()) ? data.toLocaleDateString('pt-BR') : '';
}

// Planilha do resultado. Aspas duplicadas e apóstrofo antes de fórmulas evitam injeção no Excel.
function baixarRelatorio(itens, motivo) {
  const celula = (valor) => {
    let texto = String(valor ?? '');
    if (/^[=+\-@\t\r]/.test(texto)) texto = `'${texto}`;
    return `"${texto.replace(/"/g, '""')}"`;
  };
  const linhas = [['Código', 'Fluxo', 'Resultado', 'Detalhe', 'Motivo'], ...itens.map((item) =>
    [item.codFluxo, item.nome, RESULTADOS[item.status]?.rotulo, item.texto, motivo])];
  const csv = `\uFEFF${linhas.map((linha) => linha.map(celula).join(';')).join('\r\n')}`;
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'exclusao-de-fluxos.csv';
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

function CartaoAnalise({ fluxo, registro, onRepetir, onRemover, bloqueado }) {
  const dados = registro?.dados;
  const previsao = dados && preverResultado(dados);
  const impacto = dados && avaliarImpacto(dados);

  return (
    <article className={`exf-cartao${impacto ? ` exf-cartao--${impacto.nivel}` : ''}`}>
      <header>
        <div>
          <strong>{fluxo.nome}</strong>
          <small>Fluxo {fluxo.codFluxo}{dados ? ` · ${dados.etapas.length} etapa(s)` : ''}</small>
        </div>
        {impacto && <span className={`exf-selo exf-selo--${impacto.nivel}`}>{impacto.rotulo}</span>}
        <button type="button" className="exf-icone" aria-label={`Remover ${fluxo.nome} da seleção`} disabled={bloqueado} onClick={onRemover}><X size={15} /></button>
      </header>

      {(!registro || registro.status === 'carregando') && <p className="exf-carregando" role="status"><LoaderCircle size={15} className="exf-gira" /> Verificando o que acontece ao excluir…</p>}
      {registro?.status === 'erro' && (
        <p className="exf-falha" role="alert">Não foi possível analisar: {registro.erro}
          <button type="button" className="aos-secondary" onClick={onRepetir}><RefreshCw size={13} /> Tentar novamente</button>
        </p>
      )}

      {previsao && (
        <>
          <div className={`exf-previsao exf-previsao--${previsao.tipo}`}>
            <Archive size={18} aria-hidden="true" />
            <div><strong>{previsao.titulo}</strong><p>{previsao.resumo}</p></div>
          </div>
          <details>
            <summary>Por quê?</summary>
            <ul>{previsao.porques.map((item) => <li key={item.texto}><span className="exf-origem">{item.origem}</span>{item.texto}</li>)}</ul>
          </details>

          <dl className="exf-numeros">
            <div><dt>Serviços vinculados</dt><dd>{dados.servicosVerificados ? dados.servicos.length + dados.servicosOmitidos : '?'}</dd></div>
            <div><dt>OSs abertas</dt><dd>{!dados.servicosVerificados || dados.servicos.some((s) => s.osAbertas === null) ? `${totalOsAbertas(dados.servicos)}+ ?` : totalOsAbertas(dados.servicos)}</dd></div>
            <div><dt>Alertas</dt><dd>{dados.alertas ?? '?'}</dd></div>
            <div><dt>Cópias de campo</dt><dd>{dados.copias ?? '?'}</dd></div>
          </dl>

          {dados.servicos.length > 0 && (
            <ul className="exf-servicos">
              {dados.servicos.map((servico) => (
                <li key={servico.codCatalogo}>
                  <span>{servico.nome}{servico.ativo === false && <em> (inativo)</em>}</span>
                  <b>{servico.osAbertas === null ? 'OSs não consultadas' : `${servico.osAbertas} OS(s) aberta(s)`}</b>
                </li>
              ))}
            </ul>
          )}
          {dados.servicosOmitidos > 0 && <p className="exf-nota">Mais {dados.servicosOmitidos} serviço(s) não consultado(s).</p>}

          <div className="exf-efeitos">
            <strong>O que mais acontece</strong>
            <ul>{[...impacto.motivos, ...previsao.efeitos].map((texto) => <li key={texto}>{texto}</li>)}</ul>
          </div>
        </>
      )}
    </article>
  );
}

function ModuloExclusao({ sessao, expirar }) {
  const [fluxos, setFluxos] = useState([]);
  const [conhecidos, setConhecidos] = useState(() => new Map());
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState('');
  const [busca, setBusca] = useState('');
  const [resultadoBusca, setResultadoBusca] = useState({ termo: '', fluxos: [] });
  const [mostrarInativos, setMostrarInativos] = useState(false);
  const [selecionados, setSelecionados] = useState([]);
  const [analises, setAnalises] = useState({});
  const [motivo, setMotivo] = useState('');
  const [ciente, setCiente] = useState(false);
  const [confirmacao, setConfirmacao] = useState('');
  const [execucao, setExecucao] = useState({ rodando: false, itens: [], motivo: '' });
  const [recarga, setRecarga] = useState(0);
  const parar = useRef(false);
  const montado = useRef(true);

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; };
  }, []);

  const falhou = (error) => {
    if (error.status === 401) expirar();
    else setErro(error.message);
  };

  const lembrar = (lista) => setConhecidos((atual) => {
    const proximo = new Map(atual);
    lista.forEach((fluxo) => proximo.set(fluxo.codFluxo, fluxo));
    return proximo;
  });

  useEffect(() => {
    const controller = new AbortController();
    setCarregando(true);
    setErro('');
    listarFluxos(sessao, '', controller.signal)
      .then(({ fluxos: lista }) => { setFluxos(lista); lembrar(lista); })
      .catch((error) => { if (!controller.signal.aborted) falhou(error); })
      .finally(() => { if (!controller.signal.aborted) setCarregando(false); });
    return () => controller.abort();
  }, [sessao, recarga]);

  // Enquanto o usuário digita, a lista filtra na hora; a partir de 3 letras também consulta o ACTO.
  useEffect(() => {
    const termo = busca.trim();
    if (termo.length < 3) return undefined;
    const controller = new AbortController();
    const espera = setTimeout(() => {
      listarFluxos(sessao, termo, controller.signal)
        .then(({ fluxos: lista }) => { setResultadoBusca({ termo, fluxos: lista }); lembrar(lista); })
        .catch((error) => { if (!controller.signal.aborted) falhou(error); });
    }, 400);
    return () => { clearTimeout(espera); controller.abort(); };
  }, [sessao, busca, recarga]);

  // Analisa um fluxo selecionado de cada vez, na ordem da seleção.
  const proximoAnalisar = selecionados.find((cod) => !analises[cod]);
  const analisando = selecionados.some((cod) => analises[cod]?.status === 'carregando');
  useEffect(() => {
    if (!proximoAnalisar || analisando || execucao.rodando) return;
    const cod = proximoAnalisar;
    setAnalises((atual) => ({ ...atual, [cod]: { status: 'carregando' } }));
    analisarFluxo(sessao, cod)
      .then((dados) => montado.current && setAnalises((atual) => ({ ...atual, [cod]: { status: 'pronta', dados } })))
      .catch((error) => {
        if (!montado.current) return;
        if (error.status === 401) expirar();
        else setAnalises((atual) => ({ ...atual, [cod]: { status: 'erro', erro: error.message } }));
      });
  }, [proximoAnalisar, analisando, execucao.rodando, sessao, expirar]);

  // Avisa antes de fechar a aba no meio de uma exclusão.
  useEffect(() => {
    if (!execucao.rodando) return undefined;
    const avisar = (evento) => { evento.preventDefault(); evento.returnValue = ''; };
    window.addEventListener('beforeunload', avisar);
    return () => window.removeEventListener('beforeunload', avisar);
  }, [execucao.rodando]);

  const termo = busca.trim();
  const base = termo.length >= 3 && resultadoBusca.termo === termo ? resultadoBusca.fluxos : filtrarFluxos(fluxos, termo);
  const visiveis = useMemo(() => base.filter((fluxo) => mostrarInativos || fluxo.ativo !== false), [base, mostrarInativos]);
  const inativos = base.length - base.filter((fluxo) => fluxo.ativo !== false).length;

  const todasAnalisadas = selecionados.length > 0 && selecionados.every((cod) => analises[cod]?.status === 'pronta');
  const motivoValido = motivo.trim().length >= MOTIVO_MINIMO;
  const podeExcluir = todasAnalisadas && motivoValido && ciente && confirmacao.trim().toUpperCase() === PALAVRA && !execucao.rodando;

  function alternar(cod) {
    setConfirmacao('');
    setCiente(false);
    setSelecionados((atual) => {
      if (atual.includes(cod)) return atual.filter((item) => item !== cod);
      return atual.length >= LIMITE_LOTE ? atual : [...atual, cod];
    });
    // Desmarcar descarta a análise: marcar de novo consulta o ACTO outra vez.
    if (selecionados.includes(cod)) setAnalises((atual) => { const { [cod]: _removida, ...resto } = atual; return resto; });
  }

  async function executar() {
    if (!podeExcluir) return;
    const texto = motivo.trim();
    const fila = selecionados.map((cod) => ({ codFluxo: cod, nome: conhecidos.get(cod)?.nome || `Fluxo ${cod}`, status: 'pendente', texto: '' }));
    parar.current = false;
    setErro('');
    setExecucao({ rodando: true, itens: fila, motivo: texto });
    const atualizar = (indice, dados) => {
      fila[indice] = { ...fila[indice], ...dados };
      if (montado.current) setExecucao({ rodando: true, itens: [...fila], motivo: texto });
    };

    let interrompido = false;
    for (let indice = 0; indice < fila.length; indice++) {
      if (parar.current || !montado.current || interrompido) {
        atualizar(indice, { status: 'cancelado', texto: 'Não foi executado.' });
        continue;
      }
      atualizar(indice, { status: 'excluindo' });
      try {
        const resposta = await excluirFluxo(sessao, fila[indice].codFluxo, texto);
        atualizar(indice, { status: resposta.resultado, texto: resposta.texto });
        // Resultado não confirmado interrompe o lote: nada mais é excluído sem certeza do anterior.
        interrompido = resposta.resultado === 'incerto';
      } catch (error) {
        atualizar(indice, { status: 'erro', texto: error.message });
        interrompido = true;
        if (error.status === 401) expirar();
      }
    }
    if (!montado.current) return;
    setExecucao({ rodando: false, itens: fila, motivo: texto });
    setSelecionados([]);
    setAnalises({});
    setMotivo('');
    setCiente(false);
    setConfirmacao('');
    setResultadoBusca({ termo: '', fluxos: [] });
    setRecarga((valor) => valor + 1);
  }

  return (
    <div className="exf">
      {erro && <div className="aos-error" role="alert">{erro}</div>}

      {execucao.itens.length > 0 && (
        <section className="aos-box exf-resultado" aria-live="polite">
          <header>
            <h2>{execucao.rodando ? 'Excluindo…' : 'Resultado da exclusão'}</h2>
            {execucao.rodando
              ? <button type="button" className="aos-secondary" onClick={() => { parar.current = true; }}>Parar após o atual</button>
              : <>
                <button type="button" className="aos-secondary" onClick={() => baixarRelatorio(execucao.itens, execucao.motivo)}><Download size={14} /> Baixar relatório</button>
                <button type="button" className="aos-secondary" onClick={() => setExecucao({ rodando: false, itens: [], motivo: '' })}>Fechar</button>
              </>}
          </header>
          <ul>
            {execucao.itens.map((item) => {
              const { rotulo, icone: Icone } = RESULTADOS[item.status];
              return (
                <li key={item.codFluxo} className={`exf-item--${item.status}`}>
                  <Icone size={16} className={item.status === 'excluindo' ? 'exf-gira' : ''} aria-hidden="true" />
                  <div><strong>{item.nome}</strong>{item.texto && <small>{item.texto}</small>}</div>
                  <span>{rotulo}</span>
                </li>
              );
            })}
          </ul>
        </section>
      )}

      <div className="exf-corpo">
        <section className="aos-box exf-lista">
          <header>
            <h2>Fluxos do cliente</h2>
            <button type="button" className="aos-secondary" disabled={carregando || execucao.rodando} onClick={() => { setResultadoBusca({ termo: '', fluxos: [] }); setRecarga((valor) => valor + 1); }}><RefreshCw size={14} /> Atualizar</button>
          </header>
          <label className="aos-search"><Search size={16} aria-hidden="true" />
            <input type="search" aria-label="Buscar fluxo" placeholder="Buscar por nome, serviço ou código" value={busca} onChange={(evento) => setBusca(evento.target.value)} />
          </label>
          <label className="exf-opcao"><input type="checkbox" checked={mostrarInativos} onChange={(evento) => setMostrarInativos(evento.target.checked)} /> Mostrar inativos ({inativos})</label>
          <p className="aos-count">{visiveis.length} fluxo(s) · {selecionados.length} selecionado(s) · máximo {LIMITE_LOTE} por vez</p>

          {carregando ? <p className="exf-carregando" role="status"><LoaderCircle size={16} className="exf-gira" /> Carregando fluxos…</p> : (
            <div className="exf-opcoes" role="group" aria-label="Fluxos">
              {visiveis.map((fluxo) => {
                const marcado = selecionados.includes(fluxo.codFluxo);
                return (
                  <label key={fluxo.codFluxo} className="aos-service-option">
                    <input type="checkbox" checked={marcado} disabled={execucao.rodando || (!marcado && selecionados.length >= LIMITE_LOTE)} onChange={() => alternar(fluxo.codFluxo)} />
                    <span>
                      <strong>{fluxo.nome}</strong>
                      <small>{[`Fluxo ${fluxo.codFluxo}`, fluxo.servico, formatarData(fluxo.alteradoEm)].filter(Boolean).join(' · ')}</small>
                    </span>
                    <em className={`exf-status${fluxo.ativo === false ? ' exf-status--inativo' : ''}`}>{fluxo.descAtivo || (fluxo.ativo === false ? 'Inativo' : fluxo.ativo ? 'Ativo' : 'Sem status')}</em>
                  </label>
                );
              })}
              {!visiveis.length && <p className="exf-nota">Nenhum fluxo encontrado.</p>}
            </div>
          )}
        </section>

        <section className="exf-analise" aria-label="O que acontece ao excluir">
          {!selecionados.length && (
            <div className="aos-box exf-vazio"><Workflow size={34} aria-hidden="true" /><p>Selecione um ou mais fluxos para ver <b>o que acontece</b> antes de excluir.</p></div>
          )}
          {selecionados.map((cod) => (
            <CartaoAnalise key={cod} fluxo={conhecidos.get(cod) || { codFluxo: cod, nome: `Fluxo ${cod}` }} registro={analises[cod]} bloqueado={execucao.rodando}
              onRemover={() => alternar(cod)}
              onRepetir={() => setAnalises((atual) => { const { [cod]: _erro, ...resto } = atual; return resto; })} />
          ))}

          {selecionados.length > 0 && (
            <form className="aos-box exf-confirmar" onSubmit={(evento) => { evento.preventDefault(); executar(); }}>
              <h3>Confirmar exclusão de {selecionados.length} fluxo(s)</h3>
              <label>Motivo da exclusão (obrigatório no ACTO)
                <textarea rows={3} maxLength={MOTIVO_MAXIMO} value={motivo} onChange={(evento) => setMotivo(evento.target.value)} placeholder="Ex.: fluxo duplicado, substituído pelo fluxo 123" disabled={execucao.rodando} />
                <small>{motivo.trim().length < MOTIVO_MINIMO ? `Mínimo de ${MOTIVO_MINIMO} caracteres.` : `${motivo.trim().length}/${MOTIVO_MAXIMO}`}</small>
              </label>
              <label className="exf-opcao"><input type="checkbox" checked={ciente} onChange={(evento) => setCiente(evento.target.checked)} disabled={execucao.rodando} /> Li o que acontece com cada fluxo selecionado.</label>
              <label>Digite {PALAVRA} para confirmar
                <input value={confirmacao} onChange={(evento) => setConfirmacao(evento.target.value)} autoComplete="off" disabled={execucao.rodando} />
              </label>
              {!todasAnalisadas && <p className="exf-nota">A exclusão é liberada quando todos os selecionados forem analisados.</p>}
              <button type="submit" className="exf-perigo" disabled={!podeExcluir}><Trash2 size={15} /> Excluir {selecionados.length} fluxo(s)</button>
            </form>
          )}
        </section>
      </div>
    </div>
  );
}

export default function ExclusaoFluxoLotePage({ onBack }) {
  return (
    <SessaoActo titulo="Exclusão de Fluxo em lote" eyebrow="AUTOMAÇÃO & DOCUMENTOS · AUTOMAÇÃO" icone={Trash2}
      descricao="Selecione fluxos, veja o que acontece com cada um e exclua com conferência no ACTO."
      onBack={onBack} rotuloVoltar="Voltar para Automação">
      {({ session, expirar }) => <ModuloExclusao sessao={session} expirar={expirar} />}
    </SessaoActo>
  );
}

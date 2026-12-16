import { useEffect, useMemo, useRef, useState } from 'react';
import DialogoModal from '../detalhes/DialogoModal.jsx';
import { ErroHttp } from '../services/actoEstruturas.js';
import { MAX_ITENS_LISTA, filtrarCatalogo, mensagemCurta } from '../lib/edicaoEstrutura.js';

function ConteudoSeletor({ cfg, destino, sessao, vinculados, gravando, erro, onAdicionar, onCancelar, onExpirou }) {
  const [catalogo, setCatalogo] = useState(null);
  const [erroCarga, setErroCarga] = useState('');
  const [tentativa, setTentativa] = useState(0);
  const [busca, setBusca] = useState('');
  const [marcados, setMarcados] = useState(() => new Set());
  const expirouRef = useRef(onExpirou);
  expirouRef.current = onExpirou;

  useEffect(() => {
    let cancelado = false;
    setCatalogo(null);
    setErroCarga('');
    cfg.listar(sessao).then(itens => {
      if (!cancelado) setCatalogo(cfg.ler(itens));
    }).catch(falha => {
      if (cancelado) return;
      if (falha instanceof ErroHttp && falha.status === 401) { expirouRef.current(); return; }
      setErroCarga(`Não foi possível carregar a lista: ${mensagemCurta(falha)}.`);
    });
    return () => { cancelado = true; };
  }, [cfg, sessao, tentativa]);

  const { itens, total, livres } = useMemo(
    () => (catalogo ? filtrarCatalogo(catalogo, vinculados, busca) : { itens: [], total: 0, livres: 0 }),
    [catalogo, vinculados, busca]
  );

  const alternar = (codigo, marcado) => setMarcados(atual => {
    const novo = new Set(atual);
    if (marcado) novo.add(codigo); else novo.delete(codigo);
    return novo;
  });

  let resumo = '';
  if (!catalogo) resumo = erroCarga ? '' : 'Carregando a lista do ACTO…';
  else if (!livres) resumo = cfg.vazio;
  else if (total > itens.length) resumo = `${total.toLocaleString('pt-BR')} disponíveis; mostrando os primeiros ${MAX_ITENS_LISTA}. Refine a pesquisa para encontrar os demais.`;
  else resumo = `${total.toLocaleString('pt-BR')} disponível(is).`;

  const quantidade = marcados.size;
  const rotuloBotao = gravando ? 'Gravando…' : `${cfg.botao}${quantidade > 1 ? ` (${quantidade})` : ''}`;

  return (
    <form className="io-detalhes-dialogo-form" noValidate onSubmit={evento => { evento.preventDefault(); if (quantidade && catalogo) onAdicionar([...marcados]); }}>
      <header className="io-detalhes-dialogo-cabecalho">
        <h2>{cfg.titulo}</h2>
        <p>{destino}</p>
      </header>
      <div className="io-detalhes-dialogo-corpo">
        <label className="io-detalhes-label" htmlFor="io-detalhes-seletor-busca">{cfg.rotuloBusca}</label>
        <input className="io-detalhes-input" id="io-detalhes-seletor-busca" type="search" autoComplete="off" data-foco-inicial
          disabled={gravando} value={busca} onChange={evento => setBusca(evento.target.value)} />
        <p className="io-detalhes-seletor-resumo" role="status">{resumo}</p>
        <ul className="io-detalhes-seletor-lista" aria-label="Itens disponíveis">
          {catalogo && (itens.length ? itens.map(item => (
            <li key={item.codigo}>
              <label>
                <input type="checkbox" checked={marcados.has(item.codigo)} disabled={gravando} aria-label={item.titulo}
                  onChange={evento => alternar(item.codigo, evento.target.checked)} />
                <span><strong>{item.titulo}</strong><small>{[item.detalhe, item.complemento].filter(Boolean).join(' · ')}</small></span>
              </label>
            </li>
          )) : <li><p className="io-detalhes-vazio">{livres ? 'Nenhum item corresponde à pesquisa.' : cfg.vazio}</p></li>)}
        </ul>
        {(erro || erroCarga) && <p className="io-detalhes-dialogo-status" role="alert">{erro || erroCarga}</p>}
        {erroCarga && <button type="button" className="io-detalhes-botao io-detalhes-seletor-tentar" onClick={() => setTentativa(valor => valor + 1)}>Tentar novamente</button>}
      </div>
      <footer className="io-detalhes-dialogo-acoes">
        <button type="button" className="io-detalhes-botao-cinza" disabled={gravando} onClick={onCancelar}>Cancelar</button>
        <button type="submit" className="io-detalhes-botao" disabled={gravando || !quantidade || !catalogo}>{rotuloBotao}</button>
      </footer>
    </form>
  );
}

// Seletor de locais ou entidades do catálogo do ACTO: só oferece o que ainda não está vinculado; aceita várias escolhas.
export default function DialogoSeletor({ aberto, cfg, destino, sessao, vinculados, gravando, erro, onAdicionar, onFechar, onExpirou }) {
  return (
    <DialogoModal aberto={aberto && !!cfg} onFechar={onFechar} bloqueado={gravando} largo titulo={cfg?.titulo || 'Selecionar'}>
      {cfg && <ConteudoSeletor cfg={cfg} destino={destino} sessao={sessao} vinculados={vinculados} gravando={gravando} erro={erro}
        onAdicionar={onAdicionar} onCancelar={onFechar} onExpirou={onExpirou} />}
    </DialogoModal>
  );
}

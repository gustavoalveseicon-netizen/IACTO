import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronRight, Download, Eye, Network, RefreshCw, Search } from 'lucide-react';
import { filtrar, formatarData, ordenar, paginar } from '../lib/estruturas.js';
import { limparCache } from '../services/estruturasService.js';
import PesquisaVinculos from '../vinculos/PesquisaVinculos.jsx';
import Indicadores from './Indicadores.jsx';
import Paginacao from './Paginacao.jsx';
import useEstruturas from './useEstruturas.js';
import { textoAvisoParcial } from './indicadores.js';
import '../styles/estruturas.css';

const TAMANHOS = [5, 10, 25, 50];
const COLUNAS = [
  { campo: 'nome', rotulo: 'Nome da Estrutura' },
  { campo: 'descricao', rotulo: 'Descrição' },
  { campo: 'criadaEm', rotulo: 'Data de Criação', centro: true },
  { campo: 'integrantes', rotulo: 'Integrantes', centro: true },
  { campo: 'servicos', rotulo: 'Serviços', centro: true },
];

// Busca, ordenação e paginação sobrevivem à ida aos detalhes (a casca remonta a tela ao voltar).
const memoria = new Map();
const PADRAO = { busca: '', pagina: 1, tamanho: 5, campo: 'nome', sentido: 'asc' };

function Pilula({ valor, cor, contado }) {
  if (valor == null) {
    return <span className="io-pilula io-vazia" title={contado ? 'Não foi possível contar' : 'Contando…'}>{contado ? '—' : '…'}</span>;
  }
  return <span className={`io-pilula io-${cor}`}>{valor.toLocaleString('pt-BR')}</span>;
}

export default function TelaEstruturas({ sessao, cliente, onExpirou, onAbrirEstrutura, onExportar }) {
  const chave = `${sessao.usuario}|${sessao.ambiente}|${cliente.id ?? cliente.valor}`;
  const [inicial] = useState(() => memoria.get(chave) || PADRAO);
  const [busca, setBusca] = useState(inicial.busca);
  const [digitada, setDigitada] = useState(inicial.busca);
  const [pagina, setPagina] = useState(inicial.pagina);
  const [tamanho, setTamanho] = useState(inicial.tamanho);
  const [campo, setCampo] = useState(inicial.campo);
  const [sentido, setSentido] = useState(inicial.sentido);
  const [reinicio, setReinicio] = useState(0);
  const { lista, totais, contagens, contar, recarregar } = useEstruturas({ sessao, cliente, onExpirou });

  useEffect(() => { memoria.set(chave, { busca, pagina, tamanho, campo, sentido }); }, [chave, busca, pagina, tamanho, campo, sentido]);

  useEffect(() => {
    if (digitada === busca) return undefined;
    const espera = setTimeout(() => { setBusca(digitada); setPagina(1); }, 300);
    return () => clearTimeout(espera);
  }, [digitada, busca]);

  // A ordenação por contagem usa o que já foi carregado quando o usuário muda busca ou ordem;
  // as linhas não saltam enquanto as contagens chegam.
  const contagensRef = useRef(contagens);
  useEffect(() => { contagensRef.current = contagens; });
  const ordenadas = useMemo(() => {
    const comContagem = lista.itens.map(e => ({ ...e, ...contagensRef.current[e.codigo] }));
    return ordenar(filtrar(comContagem, busca), campo, sentido);
  }, [lista.itens, busca, campo, sentido]);

  const pag = paginar(ordenadas, pagina, tamanho);
  const visiveis = pag.itens.map(e => {
    const c = contagens[e.codigo];
    return { ...e, integrantes: c ? c.integrantes : null, servicos: c ? c.servicos : null, contado: e.codigo == null || Boolean(c) };
  });

  // Primeiro as linhas visíveis, depois as demais estruturas pai, para o "N de M carregados" chegar ao total.
  const chaveVisiveis = pag.itens.map(e => e.codigo).join(',');
  useEffect(() => {
    if (lista.status !== 'ok') return undefined;
    let ativo = true;
    contar(pag.itens, { visiveis: true }).then(() => { if (ativo) contar(lista.itens); });
    return () => { ativo = false; };
  }, [lista, chaveVisiveis, contar]);

  const parcialContagem = Object.values(contagens).some(c => c.integrantes == null || c.servicos == null)
    || (lista.status === 'ok' && pag.itens.some(e => e.codigo == null));
  const aviso = textoAvisoParcial(totais, parcialContagem);
  const carregadas = lista.itens.filter(e => e.codigo == null || contagens[e.codigo]).length;
  const carregando = lista.status === 'carregando';

  const ordenarPor = nova => {
    setSentido(campo === nova && sentido === 'asc' ? 'desc' : 'asc');
    setCampo(nova);
  };
  const recarregarTudo = () => {
    limparCache();
    setReinicio(n => n + 1);
    recarregar(true);
  };

  let mensagem = null;
  if (lista.status === 'erro') mensagem = { texto: `Não foi possível carregar as estruturas: ${lista.erro}.`, tentar: true };
  else if (lista.status === 'ok' && !pag.total) {
    mensagem = lista.itens.length
      ? { texto: 'Nenhuma estrutura encontrada para esta busca.', tentar: false }
      : { texto: 'Nenhuma estrutura encontrada para este cliente.', tentar: true };
  }

  return (
    <section className="io-estruturas" aria-labelledby="io-estruturas-titulo">
      <div className="io-estruturas-cabecalho">
        <span className="io-estruturas-cabecalho-icone"><Network size={22} aria-hidden="true" /></span>
        <div className="io-estruturas-titulo">
          <h2 id="io-estruturas-titulo">Estruturas Organizacionais</h2>
          <p>Liste e consulte as estruturas da organização. Selecione uma estrutura para visualizar os detalhes, integrantes, serviços, locais e entidades.</p>
        </div>
        <button type="button" className="aos-secondary io-recarregar" disabled={carregando} onClick={recarregarTudo}
          title="Limpa o que foi lido do ACTO e consulta tudo de novo">
          <RefreshCw size={14} aria-hidden="true" /> Recarregar
        </button>
      </div>

      <Indicadores totais={totais} />

      {aviso && <div className="io-aviso-parcial" role="status"><span>{aviso}</span></div>}

      <div className="io-painel">
        <div className="io-barra">
          <label className="io-busca">
            <Search size={15} aria-hidden="true" />
            <input type="search" value={digitada} onChange={event => setDigitada(event.target.value)} autoComplete="off"
              placeholder="Pesquisar estrutura por nome ou descrição..." aria-label="Pesquisar estrutura por nome ou descrição" />
          </label>
          <span className="io-espaco" />
          <label className="io-exibir">Exibir
            <select value={tamanho} aria-label="Itens por página" onChange={event => { setTamanho(Number(event.target.value) || 5); setPagina(1); }}>
              {TAMANHOS.map(n => <option key={n} value={n}>{n}</option>)}
            </select>
            itens por página
          </label>
          <button type="button" className="aos-primary" disabled={lista.status !== 'ok' || !lista.itens.length} onClick={() => onExportar()}>
            <Download size={14} aria-hidden="true" /> Exportar Lista
          </button>
        </div>

        <div className="io-tabela-wrap">
          <table className="io-estruturas-tabela">
            <thead>
              <tr>
                {COLUNAS.map(({ campo: c, rotulo, centro }) => (
                  <th key={c} className={centro ? 'io-centro' : undefined} aria-sort={campo === c ? (sentido === 'asc' ? 'ascending' : 'descending') : undefined}>
                    <button type="button" className="io-ordenar" onClick={() => ordenarPor(c)}>{rotulo}</button>
                  </th>
                ))}
                <th>Ações</th>
              </tr>
            </thead>
            <tbody>
              {carregando && Array.from({ length: Math.min(tamanho, 5) }, (_, i) => (
                <tr key={i} aria-hidden="true">{Array.from({ length: 6 }, (_, c) => <td key={c}><span className="io-esqueleto" /></td>)}</tr>
              ))}
              {lista.status === 'ok' && visiveis.map((e, i) => (
                <tr key={e.codigo ?? `sem-codigo-${i}`}>
                  <td className="io-col-nome"><Network size={14} aria-hidden="true" />{e.nome}</td>
                  <td className="io-col-descricao">{e.descricao || '—'}</td>
                  <td className="io-centro">{formatarData(e.criadaEm)}</td>
                  <td className="io-centro"><Pilula valor={e.integrantes} cor="verde" contado={e.contado} /></td>
                  <td className="io-centro"><Pilula valor={e.servicos} cor="laranja" contado={e.contado} /></td>
                  <td>
                    <button type="button" className="io-btn-detalhes" disabled={e.codigo == null}
                      onClick={() => onAbrirEstrutura({ codigo: e.codigo, nome: e.nome })}
                      title={e.codigo == null ? 'Estrutura sem código no ACTO' : undefined} aria-label={`Ver detalhes de ${e.nome}`}>
                      <Eye size={14} aria-hidden="true" /> Ver Detalhes <ChevronRight size={14} aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {mensagem && (
          <div className="io-estado" role={lista.status === 'erro' ? 'alert' : 'status'}>
            <span>{mensagem.texto}</span>
            {mensagem.tentar && <button type="button" className="aos-secondary" onClick={() => recarregar(true)}>Tentar novamente</button>}
          </div>
        )}

        <div className="io-rodape">
          <div className="io-resumo">
            <span role="status">{carregando ? 'Carregando estruturas…' : (lista.status === 'ok' ? `Mostrando de ${pag.de} até ${pag.ate} de ${pag.total} registros` : '')}</span>
            {lista.status === 'ok' && lista.itens.length > 0 && (
              <span className="io-carregados">{carregadas.toLocaleString('pt-BR')} de {lista.itens.length.toLocaleString('pt-BR')} carregados</span>
            )}
          </div>
          {lista.status === 'ok' && pag.total > 0 && <Paginacao pagina={pag.pagina} paginas={pag.paginas} onIr={setPagina} />}
        </div>

        <PesquisaVinculos key={reinicio} sessao={sessao} cliente={cliente} onExpirou={onExpirou} />
      </div>
    </section>
  );
}

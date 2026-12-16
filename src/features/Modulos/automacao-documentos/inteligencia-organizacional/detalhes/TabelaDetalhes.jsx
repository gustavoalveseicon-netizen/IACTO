import { useMemo, useState } from 'react';
import { Trash2 } from 'lucide-react';
import { TAMANHOS_PAGINA, filtrarLinhas, ordenarLinhas, paginarLinhas, textoRodape } from '../lib/tabelaDetalhes.js';
import PaginacaoDetalhes from './PaginacaoDetalhes.jsx';

// Tabela das abas da Tela 2: pesquisa, ordenação, itens por página e paginação (tudo local, sobre os registros já
// recebidos) e os estados carregando / erro / nota.
// colunas: [{ campo, titulo, tipo: 'texto' | 'caixa' | 'remover', ordenavel }]
// `onAlterar(linha, campo, marcado)` (colunas 'caixa') e `onRemover(linha)` (coluna 'remover'): a caixa mostra o que o ACTO
// devolveu na última leitura; só muda depois da gravação confirmada. `linha.editavel === false` trava os controles da
// linha (registro sem código do ACTO); `bloqueado` trava todos durante uma gravação.
export default function TabelaDetalhes({ colunas, fase, linhas, aviso, erro, onTentar, rotuloLinha, vazio, rotuloBusca, bloqueado, onAlterar, onRemover }) {
  const [termo, setTermo] = useState('');
  const [campo, setCampo] = useState(null);
  const [sentido, setSentido] = useState('asc');
  const [paginaPedida, setPaginaPedida] = useState(1);
  const [tamanho, setTamanho] = useState(TAMANHOS_PAGINA[0]);
  const camposTexto = useMemo(() => colunas.filter(coluna => coluna.tipo === 'texto').map(coluna => coluna.campo), [colunas]);

  if (fase === 'carregando') return <div className="io-detalhes-estado" role="status" aria-busy="true"><p className="io-detalhes-estado-texto">Carregando…</p></div>;
  if (fase === 'erro') {
    return (
      <div className="io-detalhes-estado" role="alert">
        <p className="io-detalhes-estado-texto">Não foi possível carregar: {erro}.</p>
        <button type="button" className="io-detalhes-botao" onClick={onTentar}>Tentar novamente</button>
      </div>
    );
  }

  const filtradas = filtrarLinhas(linhas, termo, camposTexto);
  const pagina = paginarLinhas(ordenarLinhas(filtradas, campo, sentido), paginaPedida, tamanho);

  const ordenar = alvo => {
    setSentido(campo === alvo && sentido === 'asc' ? 'desc' : 'asc');
    setCampo(alvo);
  };

  const celula = (coluna, linha) => {
    if (coluna.tipo === 'caixa') {
      return (
        <td key={coluna.campo} className="centro">
          <input type="checkbox" checked={!!linha[coluna.campo]} disabled={bloqueado || linha.editavel === false}
            title={linha.editavel === false ? 'Registro sem código do ACTO: não pode ser alterado por aqui.' : undefined}
            aria-label={`${coluna.titulo} de ${rotuloLinha(linha)}`}
            onChange={evento => onAlterar?.(linha, coluna.campo, evento.target.checked)} />
        </td>
      );
    }
    if (coluna.tipo === 'remover') {
      return (
        <td key={coluna.campo} className="centro">
          <button type="button" className="io-detalhes-acao-excluir" disabled={bloqueado || linha.editavel === false}
            title={linha.editavel === false ? 'Registro sem código do ACTO: não pode ser alterado por aqui.' : undefined}
            aria-label={`Remover ${rotuloLinha(linha)}`} onClick={() => onRemover?.(linha)}>
            <Trash2 size={15} aria-hidden="true" />
          </button>
        </td>
      );
    }
    return <td key={coluna.campo}>{linha[coluna.campo] ?? ''}</td>;
  };

  return (
    <div>
      {aviso && <p className="io-detalhes-nota" role="status">{aviso}</p>}
      <div className="io-detalhes-tabela-controles">
        <label>Pesquisar <input type="search" aria-label={rotuloBusca} value={termo}
          onChange={evento => { setTermo(evento.target.value); setPaginaPedida(1); }} /></label>
        <label>Exibir <select aria-label="Itens por página" value={tamanho}
          onChange={evento => { setTamanho(Number(evento.target.value) || TAMANHOS_PAGINA[0]); setPaginaPedida(1); }}>
          {TAMANHOS_PAGINA.map(valor => <option key={valor} value={valor}>{valor}</option>)}
        </select> itens por página</label>
      </div>
      <div className="io-detalhes-tabela-wrap">
        <table className="io-detalhes-tabela">
          <thead>
            <tr>
              {colunas.map(coluna => (
                <th key={coluna.campo} scope="col" className={coluna.tipo === 'texto' ? '' : 'centro'}
                  aria-sort={coluna.ordenavel ? (campo === coluna.campo ? (sentido === 'asc' ? 'ascending' : 'descending') : 'none') : undefined}>
                  {coluna.ordenavel
                    ? <button type="button" className="io-detalhes-ordenar" onClick={() => ordenar(coluna.campo)}>{coluna.titulo}</button>
                    : coluna.titulo}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {pagina.itens.map(linha => <tr key={linha.id}>{colunas.map(coluna => celula(coluna, linha))}</tr>)}
          </tbody>
        </table>
      </div>
      {pagina.total === 0 && <p className="io-detalhes-vazio">{linhas.length ? 'Nenhum registro corresponde à pesquisa.' : vazio}</p>}
      <div className="io-detalhes-tabela-rodape">
        <span>{textoRodape(pagina)}</span>
        <PaginacaoDetalhes pagina={pagina} onIr={setPaginaPedida} rotulo="Paginação da tabela" />
      </div>
    </div>
  );
}

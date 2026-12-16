import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, Link2, RefreshCw, Route } from 'lucide-react';
import { MIN_TERMO, pesquisar } from '../lib/vinculos.js';
import { paginar } from '../lib/estruturas.js';
import Paginacao from '../estruturas/Paginacao.jsx';
import DialogoCaminhos from './DialogoCaminhos.jsx';
import useIndiceVinculos from './useIndiceVinculos.js';
import { textoAviso, textoStatus } from './textos.js';

const TAMANHO_PAGINA = 10;
const TIPO_PADRAO = 'Integrante';
const TIPOS = [['Todos', 'Todos os tipos'], ['Integrante', 'Integrante'], ['Estrutura', 'Estrutura'], ['Serviço', 'Serviço'],
  ['Etapa', 'Etapa'], ['Entidade', 'Entidade'], ['Local', 'Local']];

function mensagemVazia({ erro, retrato, indexando }, resultado) {
  if (erro) return '';
  if (!retrato) return indexando ? 'Preparando a pesquisa…' : '';
  if (!resultado) return `Digite ao menos ${MIN_TERMO} caracteres para pesquisar.`;
  if (resultado.linhas.length) return '';
  return retrato.concluido
    ? 'Nenhum vínculo corresponde a essa pesquisa.'
    : 'Nenhum vínculo encontrado até agora. A indexação ainda está em andamento.';
}

export default function PesquisaVinculos({ sessao, cliente, onExpirou }) {
  const indice = useIndiceVinculos({ sessao, cliente, onExpirou });
  const { retrato, indexando, erro, indexar } = indice;
  const [tipo, setTipo] = useState(TIPO_PADRAO);
  const [digitado, setDigitado] = useState('');
  const [termo, setTermo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [saberMais, setSaberMais] = useState(null);
  const campoRef = useRef(null);
  const gatilhoRef = useRef(null);

  useEffect(() => {
    if (digitado === termo) return undefined;
    const espera = setTimeout(() => { setTermo(digitado); setPagina(1); }, 250);
    return () => clearTimeout(espera);
  }, [digitado, termo]);

  const resultado = useMemo(() => (retrato ? pesquisar(retrato.indice, { tipo, termo }) : null), [retrato, tipo, termo]);
  const pag = resultado ? paginar(resultado.linhas, pagina, TAMANHO_PAGINA) : null;
  const status = textoStatus(indice);
  const aviso = textoAviso(retrato, tipo);
  const vazia = mensagemVazia(indice, resultado);

  const aoAlternar = event => {
    if (event.currentTarget.open && !retrato && !indexando) indexar();
  };
  const limpar = () => {
    setTipo(TIPO_PADRAO);
    setDigitado('');
    setTermo('');
    setPagina(1);
    campoRef.current?.focus();
  };
  const fechar = () => {
    setSaberMais(null);
    if (gatilhoRef.current?.isConnected) gatilhoRef.current.focus();
  };

  return (
    <details className="io-vinculos" onToggle={aoAlternar}>
      <summary>
        <Link2 size={16} aria-hidden="true" />
        <span>Pesquisar vínculos em toda a organização</span>
        <ChevronDown size={14} className="io-vinculos-seta" aria-hidden="true" />
      </summary>
      <div className="io-vinculos-corpo">
        <p className="io-vinculos-intro">Pesquise por integrante, estrutura, serviço, etapa, entidade ou local. Em cada integrante, <strong>Saber mais</strong> mostra todas as estruturas em que ele aparece, com o caminho completo.</p>
        <div className="io-vinculos-controles">
          <label className="io-vinculos-campo">Pesquisar por
            <select value={tipo} onChange={event => { setTipo(event.target.value); setPagina(1); }}>
              {TIPOS.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
            </select>
          </label>
          <label className="io-vinculos-campo io-vinculos-termo">Nome ou termo
            <input ref={campoRef} type="search" value={digitado} onChange={event => setDigitado(event.target.value)}
              placeholder="Ex.: nome do integrante ou da estrutura" autoComplete="off" />
          </label>
          <button type="button" className="aos-secondary" onClick={limpar}>Limpar</button>
          <button type="button" className="aos-secondary" disabled={indexando} onClick={() => indexar({ forcar: true })}
            title="Consulta novamente o ACTO e refaz o índice">
            <RefreshCw size={14} aria-hidden="true" /> Atualizar índice
          </button>
        </div>
        <p className="io-vinculos-status" role="status" aria-live="polite">{status}</p>
        {aviso && <div className="io-aviso-parcial" role="status"><span>{aviso}</span></div>}

        <div className="io-tabela-wrap">
          <table className="io-vinculos-tabela">
            <thead>
              <tr><th>Tipo</th><th>Registro encontrado</th><th>Estrutura</th><th>Outros itens relacionados</th></tr>
            </thead>
            <tbody>
              {pag?.itens.map((linha, i) => (
                <tr key={`${linha.tipo}|${linha.codigoEstrutura ?? linha.estrutura}|${linha.registro}|${i}`}>
                  <td><span className="io-vinculos-tipo">{linha.tipo}</span></td>
                  <td className="io-vinculos-registro">{linha.registro}</td>
                  <td>
                    <div className="io-vinculos-estrutura">
                      <span>{linha.estrutura}</span>
                      {linha.tipo === 'Integrante' && (
                        <button type="button" className="io-btn-detalhes" aria-haspopup="dialog"
                          onClick={event => { gatilhoRef.current = event.currentTarget; setSaberMais(linha.chave); }}>
                          <Route size={13} aria-hidden="true" /> Saber mais
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="io-vinculos-relacionados">{linha.relacionados || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {vazia && <div className="io-estado"><span>{vazia}</span></div>}
        <div className="io-rodape">
          <span className="io-vinculos-resumo">
            {pag?.total
              ? `${resultado.integrantesUnicos.toLocaleString('pt-BR')} integrante(s) único(s) · ${resultado.linhas.length.toLocaleString('pt-BR')} vínculo(s) em ${resultado.estruturas.toLocaleString('pt-BR')} estrutura(s) · mostrando ${pag.de} até ${pag.ate}`
              : ''}
          </span>
          {pag?.total > 0 && <Paginacao pagina={pag.pagina} paginas={pag.paginas} onIr={setPagina} rotulo="Paginação dos vínculos" />}
        </div>
      </div>
      {saberMais != null && retrato && <DialogoCaminhos retrato={retrato} chave={saberMais} aoFechar={fechar} />}
    </details>
  );
}

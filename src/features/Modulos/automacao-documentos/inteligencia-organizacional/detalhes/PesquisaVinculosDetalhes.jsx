import { useEffect, useMemo, useState } from 'react';
import { Route } from 'lucide-react';
import { MIN_TERMO, pesquisar } from '../lib/vinculos.js';
import { paginar } from '../lib/estruturas.js';
import { textoAvisoIndice, textoStatusIndice } from '../lib/detalhesIndice.js';
import CaminhosIntegrante from './CaminhosIntegrante.jsx';
import PaginacaoDetalhes from './PaginacaoDetalhes.jsx';

const TAMANHO_PAGINA = 10;
const TIPO_PADRAO = 'Integrante';
const numero = valor => (valor == null ? '—' : valor.toLocaleString('pt-BR'));

// Ferramentas adicionais · Pesquisar vínculos em toda a organização. Só leitura: usa o mesmo índice de vínculos da Tela 1
// (e o cache das consultas). O índice só é montado quando o usuário abre o cartão.
export default function PesquisaVinculosDetalhes({ indice: estado, onAbrir, onAtualizar }) {
  const [tipo, setTipo] = useState(TIPO_PADRAO);
  const [digitado, setDigitado] = useState('');
  const [termo, setTermo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [chaveCaminhos, setChaveCaminhos] = useState(null);

  useEffect(() => {
    if (digitado === termo) return undefined;
    const espera = setTimeout(() => { setTermo(digitado); setPagina(1); }, 250);
    return () => clearTimeout(espera);
  }, [digitado, termo]);

  const resultado = useMemo(
    () => (estado.indice && !estado.erro ? pesquisar(estado.indice, { tipo, termo }) : null),
    [estado.indice, estado.retrato, estado.erro, tipo, termo]
  );
  const paginado = resultado ? paginar(resultado.linhas, pagina, TAMANHO_PAGINA) : null;
  const status = textoStatusIndice(estado, { comPercentual: true });
  const aviso = textoAvisoIndice(estado, tipo);

  let mensagemVazia = '';
  if (!estado.erro) {
    if (!estado.indice) mensagemVazia = estado.indexando ? 'Preparando a pesquisa…' : '';
    else if (!resultado) mensagemVazia = `Digite ao menos ${MIN_TERMO} caracteres para pesquisar.`;
    else if (!resultado.linhas.length) {
      mensagemVazia = estado.retrato && !estado.retrato.concluido
        ? 'Nenhum vínculo encontrado até agora. A indexação ainda está em andamento.' : 'Nenhum vínculo corresponde a essa pesquisa.';
    }
  }

  const limpar = () => { setTipo(TIPO_PADRAO); setDigitado(''); setTermo(''); setPagina(1); };

  return (
    <details className="io-detalhes-analise" onToggle={evento => { if (evento.currentTarget.open) onAbrir(); }}>
      <summary>Pesquisar vínculos em toda a organização</summary>
      <div className="io-detalhes-analise-conteudo">
        <p>Pesquise por pessoa, unidade, serviço, etapa, entidade ou local. Ao localizar um integrante, veja todas as estruturas em que ele aparece e os demais vínculos encontrados.</p>
        <div className="io-detalhes-analise-indicadores">
          <div><strong>{numero(resultado?.integrantesUnicos)}</strong><span>integrante único</span></div>
          <div><strong>{numero(resultado?.linhas.length)}</strong><span>vínculos encontrados</span></div>
          <div><strong>{numero(resultado?.estruturas)}</strong><span>estruturas relacionadas</span></div>
          <div><strong>6</strong><span>tipos pesquisáveis</span></div>
        </div>
        <div className="io-detalhes-pesquisa-controles">
          <label>Pesquisar por
            <select value={tipo} onChange={evento => { setTipo(evento.target.value); setPagina(1); }}>
              <option value="Todos">Todos os tipos</option><option value="Integrante">Integrante</option><option value="Estrutura">Estrutura</option>
              <option value="Serviço">Serviço</option><option value="Etapa">Etapa</option><option value="Entidade">Entidade</option><option value="Local">Local</option>
            </select>
          </label>
          <label className="io-detalhes-pesquisa-termo">Nome ou termo
            <input type="search" placeholder="Ex.: nome do integrante ou da estrutura" autoComplete="off" value={digitado} onChange={evento => setDigitado(evento.target.value)} />
          </label>
          <button type="button" className="io-detalhes-botao" onClick={limpar}>Limpar</button>
          <button type="button" className="io-detalhes-botao" disabled={estado.indexando} title="Consulta novamente o ACTO e refaz o índice" onClick={onAtualizar}>Atualizar índice</button>
        </div>
        <p className="io-detalhes-vinc-status" role="status" aria-live="polite">{status}</p>
        {aviso && <div className="io-detalhes-nota" role="status"><span>{aviso}</span></div>}
        <div className="io-detalhes-tabela-wrap">
          <table className="io-detalhes-tabela io-detalhes-tabela-larga">
            <thead><tr><th>Tipo</th><th>Registro encontrado</th><th>Estrutura onde aparece</th><th>Outros itens relacionados</th></tr></thead>
            <tbody>
              {paginado?.itens.map((linha, posicao) => (
                <tr key={`${linha.tipo}|${linha.codigoEstrutura}|${linha.chave || linha.registro}|${posicao}`}>
                  <td><span className="io-detalhes-vinc-tipo">{linha.tipo}</span></td>
                  <td className="io-detalhes-vinc-registro">{linha.registro}</td>
                  <td>
                    <div className="io-detalhes-vinc-estrutura">
                      <span>{linha.estrutura}</span>
                      {linha.tipo === 'Integrante' && (
                        <button type="button" className="io-detalhes-saber-mais" aria-haspopup="dialog" onClick={() => setChaveCaminhos(linha.chave)}>
                          <Route size={13} aria-hidden="true" /> Saber mais
                        </button>
                      )}
                    </div>
                  </td>
                  <td className="io-detalhes-vinc-relacionados">{linha.relacionados || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {mensagemVazia && <p className="io-detalhes-vazio" role="status">{mensagemVazia}</p>}
        <div className="io-detalhes-vinc-rodape">
          <span className="io-detalhes-vinc-resumo">{paginado && paginado.total ? `Mostrando ${paginado.de} até ${paginado.ate} de ${paginado.total.toLocaleString('pt-BR')} vínculo(s)` : ''}</span>
          {paginado && paginado.paginas > 1 && <PaginacaoDetalhes pagina={paginado} onIr={setPagina} rotulo="Paginação dos vínculos" />}
        </div>
        <CaminhosIntegrante chave={chaveCaminhos} indice={estado.indice} retrato={estado.retrato} onFechar={() => setChaveCaminhos(null)} />
      </div>
    </details>
  );
}

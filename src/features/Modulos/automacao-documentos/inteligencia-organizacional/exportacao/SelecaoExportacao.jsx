import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Download, Info } from 'lucide-react';
import { ROTULOS_EXPORTACAO, TIPOS_EXPORTACAO } from '../lib/exportacao.js';

const DICAS = {
  Todos: 'Estrutura, Integrante, Serviço, Etapa, Entidade e Local no mesmo arquivo, um registro por linha.',
  Estrutura: 'Somente a hierarquia: uma linha por estrutura.',
  Integrante: 'Somente os integrantes de cada estrutura, com o caminho completo.',
  'Serviço': 'Somente os serviços vinculados a cada estrutura.',
  Etapa: 'Somente as etapas dos serviços de cada estrutura.',
  Entidade: 'Somente as entidades relacionadas a cada estrutura.',
  Local: 'Somente os locais associados a cada estrutura.',
  Personalizado: 'Cada estrutura exporta somente os dados marcados. Use os cabeçalhos para marcar uma coluna inteira.'
};
const OPCOES_TIPO = [
  ['Todos', 'Todos os tipos'], ['Integrante', 'Integrante'], ['Estrutura', 'Estrutura'], ['Serviço', 'Serviço'],
  ['Etapa', 'Etapa'], ['Entidade', 'Entidade'], ['Local', 'Local']
];
const VAZIO = new Set();
const numero = valor => valor.toLocaleString('pt-BR');

export const tiposDe = (selecoes, raiz) => (raiz.codigo == null ? VAZIO : selecoes.get(raiz.codigo) || VAZIO);

// Seleção por linha (estrutura) e por coluna (tipo de dado), com o tipo padrão escolhido à direita.
export function useSelecao(raizes) {
  const [selecoes, setSelecoes] = useState(() => new Map());
  const [tiposPadrao, setTiposPadrao] = useState(TIPOS_EXPORTACAO);
  const elegiveis = useMemo(() => raizes.filter(raiz => raiz.codigo != null), [raizes]);

  const alterar = useCallback(mudar => setSelecoes(anterior => {
    const proximo = new Map(anterior);
    mudar(proximo);
    return proximo;
  }), []);

  return {
    selecoes, tiposPadrao, elegiveis,
    marcarTodas: marcar => alterar(mapa => elegiveis.forEach(raiz => mapa.set(raiz.codigo, new Set(marcar ? tiposPadrao : [])))),
    marcarColuna: (tipo, marcar) => alterar(mapa => elegiveis.forEach(raiz => {
      const tipos = new Set(mapa.get(raiz.codigo));
      if (marcar) tipos.add(tipo); else tipos.delete(tipo);
      mapa.set(raiz.codigo, tipos);
    })),
    marcarLinha: (raiz, marcar) => alterar(mapa => mapa.set(raiz.codigo, new Set(marcar ? tiposPadrao : []))),
    marcarDado: (raiz, tipo, marcar) => alterar(mapa => {
      const tipos = new Set(mapa.get(raiz.codigo));
      if (marcar) tipos.add(tipo); else tipos.delete(tipo);
      mapa.set(raiz.codigo, tipos);
    }),
    escolherTipo: valor => {
      const novos = valor === 'Todos' ? [...TIPOS_EXPORTACAO] : [valor];
      setTiposPadrao(novos);
      alterar(mapa => { for (const [codigo, tipos] of mapa) if (tipos.size) mapa.set(codigo, new Set(novos)); });
    }
  };
}

// Caixa com estado "parcial", que só existe como propriedade do elemento.
function Caixa({ indeterminada = false, ...props }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = indeterminada; }, [indeterminada]);
  return <input type="checkbox" ref={ref} {...props} />;
}

export default function SelecaoExportacao({ carga, raizes, selecao, status, focarAoMontar, onTentar, onSoLista, onFechar, onExportar }) {
  const { selecoes, tiposPadrao, elegiveis } = selecao;
  const tituloRef = useRef(null);
  useEffect(() => { if (focarAoMontar) tituloRef.current?.focus(); }, [focarAoMontar]);

  const marcadas = elegiveis.filter(raiz => tiposDe(selecoes, raiz).size > 0);
  const completa = raiz => {
    const tipos = tiposDe(selecoes, raiz);
    return tipos.size > 0 && tipos.size === tiposPadrao.length && tiposPadrao.every(tipo => tipos.has(tipo));
  };
  const todasCompletas = elegiveis.length > 0 && elegiveis.every(completa);

  // O seletor da direita acompanha o que está marcado nas linhas.
  const conjuntos = marcadas.map(raiz => tiposDe(selecoes, raiz));
  const iguais = conjuntos.length > 0 && conjuntos.every(tipos => tipos.size === conjuntos[0].size && [...tipos].every(tipo => conjuntos[0].has(tipo)));
  const tipoSelecionado = !conjuntos.length
    ? (tiposPadrao.length === TIPOS_EXPORTACAO.length ? 'Todos' : tiposPadrao[0])
    : iguais && conjuntos[0].size === TIPOS_EXPORTACAO.length ? 'Todos'
    : iguais && conjuntos[0].size === 1 ? [...conjuntos[0]][0] : 'Personalizado';

  const pronta = carga.estado === 'ok';
  const aMapear = marcadas.reduce((total, raiz) => total + (raiz.quantidade ?? 0), 0);
  const niveis = marcadas.length ? Math.max(...marcadas.map(raiz => raiz.profundidade)) : 0;
  const semHierarquia = pronta && !carga.arvore.hierarquiaInformada && carga.arvore.total > elegiveis.length;
  const aviso = carga.estado === 'carregando' ? { texto: 'Carregando as estruturas e a árvore completa do cliente…' }
    : carga.estado === 'erro' ? { texto: `Não foi possível carregar as estruturas: ${carga.erro}.`, erro: true, tentar: true }
    : semHierarquia ? { texto: 'O ACTO não informou a estrutura superior de cada estrutura: só as estruturas marcadas serão exportadas, sem as subordinadas.' }
    : null;

  return (
    <div>
      <p className="io-exp-intro">Marque as estruturas e os dados que quer exportar. Cada estrutura marcada é exportada junto com todas as suas subordinadas.</p>
      {aviso && (
        <div className={`io-exp-aviso${aviso.erro ? ' erro' : ''}`} role="status">
          <Info size={15} aria-hidden="true" />
          <span>{aviso.texto}</span>
          {aviso.tentar && <button type="button" className="aos-secondary" onClick={onTentar}>Tentar novamente</button>}
        </div>
      )}
      <div className="io-exp-grade">
        <section className="io-exp-bloco" aria-labelledby="io-exp-titulo-lista">
          <h3 id="io-exp-titulo-lista" ref={tituloRef} tabIndex={-1}>Estruturas organizacionais</h3>
          <div className="io-exp-lista">
            {carga.estado === 'carregando' && !raizes.length ? <p className="io-exp-vazio">Carregando…</p>
              : !raizes.length ? <p className="io-exp-vazio">{carga.estado === 'erro' ? 'Lista indisponível.' : 'Nenhuma estrutura encontrada para este cliente.'}</p>
              : (
                <table className="io-exp-tabela">
                  <thead>
                    <tr>
                      <th className="io-exp-marca">
                        <Caixa aria-label="Selecionar todas as estruturas" disabled={!elegiveis.length} checked={todasCompletas}
                          indeterminada={marcadas.length > 0 && !todasCompletas} onChange={evento => selecao.marcarTodas(evento.target.checked)} />
                      </th>
                      <th scope="col">Nome da Estrutura</th>
                      {TIPOS_EXPORTACAO.map(tipo => {
                        const quantidade = elegiveis.filter(raiz => tiposDe(selecoes, raiz).has(tipo)).length;
                        return (
                          <th key={tipo} className="centro" scope="col">
                            <label className="io-exp-check">
                              <Caixa aria-label={`Selecionar ${ROTULOS_EXPORTACAO[tipo]} em todas as linhas`} disabled={!elegiveis.length}
                                checked={elegiveis.length > 0 && quantidade === elegiveis.length}
                                indeterminada={quantidade > 0 && quantidade < elegiveis.length}
                                onChange={evento => selecao.marcarColuna(tipo, evento.target.checked)} />
                              {ROTULOS_EXPORTACAO[tipo]}
                            </label>
                          </th>
                        );
                      })}
                    </tr>
                  </thead>
                  <tbody>
                    {raizes.map((raiz, indice) => {
                      const semCodigo = raiz.codigo == null;
                      const tipos = tiposDe(selecoes, raiz);
                      const cheia = completa(raiz);
                      return (
                        <tr key={raiz.codigo ?? `sem-codigo-${indice}`}
                          className={[tipos.size ? 'marcada' : '', semCodigo ? 'sem-codigo' : ''].filter(Boolean).join(' ') || undefined}
                          title={semCodigo ? 'Estrutura sem código no ACTO: não pode ser exportada' : undefined}
                          onClick={evento => { if (!semCodigo && !evento.target.closest('input, label')) selecao.marcarLinha(raiz, !cheia); }}>
                          <td className="io-exp-marca">
                            <Caixa aria-label={`Selecionar ${raiz.estrutura.nome}`} disabled={semCodigo} checked={tipos.size > 0}
                              indeterminada={tipos.size > 0 && !cheia} onChange={evento => selecao.marcarLinha(raiz, evento.target.checked)} />
                          </td>
                          <td className="io-exp-nome">{raiz.estrutura.nome}</td>
                          {TIPOS_EXPORTACAO.map(tipo => (
                            <td key={tipo} className="centro">
                              <label className="io-exp-check">
                                <input type="checkbox" aria-label={`Exportar ${ROTULOS_EXPORTACAO[tipo]} de ${raiz.estrutura.nome}`} disabled={semCodigo}
                                  checked={tipos.has(tipo)} onChange={evento => selecao.marcarDado(raiz, tipo, evento.target.checked)} />
                                {tipo === 'Estrutura' && (
                                  <span className="io-exp-quantidade">
                                    {pronta && raiz.quantidade != null ? `(${numero(raiz.quantidade)})` : carga.estado === 'erro' || semCodigo ? '—' : '…'}
                                  </span>
                                )}
                              </label>
                            </td>
                          ))}
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              )}
          </div>
          <p className="io-exp-contagem" aria-live="polite">{numero(marcadas.length)} de {numero(elegiveis.length)} estruturas selecionadas.</p>
        </section>

        <section className="io-exp-bloco" aria-labelledby="io-exp-titulo-dados">
          <h3 id="io-exp-titulo-dados">Dados para exportar</h3>
          <label className="io-exp-campo">Tipo de dado
            <select value={tipoSelecionado} onChange={evento => selecao.escolherTipo(evento.target.value)}>
              {OPCOES_TIPO.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
              <option value="Personalizado" disabled>Seleção personalizada por linha</option>
            </select>
          </label>
          <p className="io-exp-dica">{DICAS[tipoSelecionado]}</p>
          <dl className="io-exp-resumo">
            <div><dt>Estruturas marcadas</dt><dd>{numero(marcadas.length)}</dd></div>
            <div><dt>Estruturas a mapear</dt><dd>{pronta && marcadas.length ? numero(aMapear) : '—'}</dd></div>
            <div><dt>Níveis da hierarquia</dt><dd>{pronta && marcadas.length ? niveis : '—'}</dd></div>
            <div><dt>Arquivo</dt><dd>CSV · abre no Excel</dd></div>
          </dl>
        </section>
      </div>

      <p className="io-exp-status" role="status" aria-live="polite">{status}</p>
      <div className="io-exp-acoes">
        {onSoLista && <button type="button" className="aos-secondary" onClick={onSoLista} title="Baixa um CSV só com a lista de estruturas, sem hierarquia nem dados">Baixar só a lista</button>}
        <button type="button" className="aos-secondary" onClick={onFechar}>Fechar</button>
        <button type="button" className="aos-primary" onClick={onExportar} disabled={!marcadas.length || !pronta}
          title={pronta ? undefined : 'Aguarde a árvore de estruturas ser carregada'}>
          <Download size={15} aria-hidden="true" /> Exportar
        </button>
      </div>
    </div>
  );
}

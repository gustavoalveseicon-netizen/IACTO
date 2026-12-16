import { useEffect, useMemo, useReducer, useRef, useState } from 'react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { carregarVinculos } from '../services/detalhesService.js';
import { MIN_TERMO } from '../lib/vinculos.js';
import { paginar } from '../lib/estruturas.js';
import { textoStatusIndice } from '../lib/detalhesIndice.js';
import { mensagemCurta } from '../lib/edicaoEstrutura.js';
import { LIMITE_SELECAO, MOTIVOS, aplicarLeitura, localizarIntegrante, novoItem, pesquisarIntegrantes, resumirAlteracoes } from '../lib/selecaoLote.js';
import PaginacaoDetalhes from './PaginacaoDetalhes.jsx';

// Ferramentas adicionais · Ações em lote · passos 1 e 2: pesquisar e selecionar integrantes (até 30) e conferi-los.
// SÓ LÊ o ACTO: nunca grava. As marcações do passo 2 ficam em memória; o passo 3 e "Aplicar ação" continuam somente visuais.
// Usa o mesmo índice de vínculos da pesquisa (e o cache das consultas, que evita repetir chamadas já feitas).

const TAMANHO_PAGINA = 10;
const REUSO_LEITURA_MS = 3000;   // várias seleções seguidas na mesma estrutura dividem uma leitura; depois disso lê de novo
const ROTULOS = { perfil: 'Perfil Comercial', gestor: 'Atribuível Gestor', excluir: 'Excluir' };

function CaixaMestre({ campo, alvos, onMarcar }) {
  const ref = useRef(null);
  const marcadas = alvos.filter(item => item[campo]).length;
  useEffect(() => { if (ref.current) ref.current.indeterminate = marcadas > 0 && marcadas < alvos.length; }, [marcadas, alvos.length]);
  return (
    <label className="io-detalhes-selecao-mestre">
      <input ref={ref} type="checkbox" disabled={!alvos.length} checked={alvos.length > 0 && marcadas === alvos.length}
        aria-label={`Selecionar todos em ${ROTULOS[campo]}`} onChange={evento => onMarcar(campo, evento.target.checked)} />
      <span>{ROTULOS[campo]}</span>
    </label>
  );
}

function textoDoResumo(lista) {
  if (!lista.length) return '';
  const r = resumirAlteracoes(lista);
  const partes = [];
  if (r.carregando) partes.push(`Lendo ${r.carregando} integrante(s) no ACTO…`);
  if (r.naoLidos) partes.push(`${r.naoLidos} integrante(s) não puderam ser lidos: retire-os da seleção.`);
  const marcado = [];
  if (r.perfil) marcado.push(`Perfil Comercial alterado em ${r.perfil}`);
  if (r.gestor) marcado.push(`Atribuível Gestor alterado em ${r.gestor}`);
  if (r.excluir) marcado.push(`vínculo marcado para exclusão em ${r.excluir}`);
  partes.push(marcado.length ? `Marcado: ${marcado.join('; ')}.` : 'Nenhuma alteração marcada.');
  partes.push('Nada é gravado no ACTO: as marcações só valerão quando a ação puder ser aplicada (etapa ainda não disponível).');
  return partes.join(' ');
}

export default function AcoesLote({ sessao, indice: estado, versaoAlteracoes, onAbrir, onAtualizar, onExpirou }) {
  const [digitado, setDigitado] = useState('');
  const [termo, setTermo] = useState('');
  const [pagina, setPagina] = useState(1);
  const [selecao, setSelecao] = useState(() => new Map());
  const [aviso, setAviso] = useState('');
  const [, redesenhar] = useReducer(valor => valor + 1, 0);
  const itens = useRef(new Map());          // id da linha → item do passo 2 (mutável; redesenhar() avisa o React)
  const leituras = useRef(new Map());       // código da estrutura → { em, leitura }
  const geracao = useRef(0);
  const expirou = useRef(onExpirou);
  expirou.current = onExpirou;

  useEffect(() => {
    if (digitado === termo) return undefined;
    const espera = setTimeout(() => { setTermo(digitado); setPagina(1); }, 250);
    return () => clearTimeout(espera);
  }, [digitado, termo]);

  useEffect(() => () => { geracao.current++; }, []);

  // Leitura atual dos integrantes de uma estrutura (só GET).
  function lerOrigem(codigo) {
    const guardada = leituras.current.get(codigo);
    if (guardada && Date.now() - guardada.em < REUSO_LEITURA_MS) return guardada.leitura;
    const leitura = carregarVinculos(sessao, codigo, 'integrantes', { forcar: true });
    const registro = { em: Date.now(), leitura };
    leituras.current.set(codigo, registro);
    leitura.catch(() => { if (leituras.current.get(codigo) === registro) leituras.current.delete(codigo); });
    return leitura;
  }

  function resolver(item) {
    const minha = geracao.current;
    const vigente = () => minha === geracao.current && itens.current.get(item.id) === item;
    lerOrigem(item.codigoEstrutura).then(leitura => {
      if (vigente()) aplicarLeitura(item, localizarIntegrante(leitura.linhas, item.chave));
    }).catch(erro => {
      if (!vigente()) return;
      if (erro instanceof ErroHttp && erro.status === 401) { expirou.current(); return; }
      item.estado = 'erro';
      item.motivo = mensagemCurta(erro);
    }).finally(() => { if (vigente()) redesenhar(); });
  }

  // Mantém o passo 2 igual à seleção do passo 1: entra quem foi selecionado, sai quem foi retirado.
  function sincronizar(nova) {
    for (const id of [...itens.current.keys()]) if (!nova.has(id)) itens.current.delete(id);
    for (const linha of nova.values()) {
      if (itens.current.has(linha.id)) continue;
      const item = novoItem(linha);
      itens.current.set(linha.id, item);
      resolver(item);
    }
    redesenhar();
  }

  function mudarSelecao(nova) {
    setSelecao(nova);
    sincronizar(nova);
  }

  // A tela gravou algo no ACTO: o estado lido pode estar velho. Relê; marcações já feitas pela pessoa são mantidas.
  useEffect(() => {
    if (!versaoAlteracoes || !itens.current.size) return;
    leituras.current = new Map();
    itens.current.forEach(item => resolver(item));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [versaoAlteracoes]);

  const linhas = useMemo(() => (estado.indice && !estado.erro ? pesquisarIntegrantes(estado.indice, termo) : null), [estado.indice, estado.retrato, estado.erro, termo]);
  const paginado = linhas && linhas.length ? paginar(linhas, pagina, TAMANHO_PAGINA) : null;
  const noLimite = selecao.size >= LIMITE_SELECAO;

  let mensagemBusca = '';
  if (!estado.erro) {
    if (!estado.indice) mensagemBusca = estado.indexando ? 'Preparando a pesquisa…' : '';
    else if (!linhas) mensagemBusca = `Digite ao menos ${MIN_TERMO} caracteres para pesquisar.`;
    else if (!linhas.length) {
      mensagemBusca = estado.retrato && !estado.retrato.concluido
        ? 'Nenhum integrante encontrado até agora. A indexação ainda está em andamento.' : 'Nenhum integrante corresponde a essa pesquisa.';
    }
  }
  let situacao = textoStatusIndice(estado);
  if (estado.desatualizado && !estado.erro) situacao = `${situacao} Houve alterações nesta tela depois que o índice foi montado: atualize o índice para refletir as mudanças.`.trim();
  const mostrarAtualizar = !!(estado.erro || estado.desatualizado || (estado.indice && estado.retrato && estado.retrato.concluido));

  function alternar(linha, marcado) {
    const nova = new Map(selecao);
    if (!marcado) nova.delete(linha.id);
    else if (!nova.has(linha.id)) {
      if (nova.size >= LIMITE_SELECAO) { setAviso(`O limite é de ${LIMITE_SELECAO} integrantes por ação.`); return; }
      nova.set(linha.id, linha);
    }
    setAviso('');
    mudarSelecao(nova);
  }

  function alterarCampo(item, campo, valor) {
    if (item.estado !== 'pronto') return;
    item[campo] = valor;
    redesenhar();
  }

  function definirTodos(campo, valor) {
    itens.current.forEach(item => {
      if (item.estado === 'pronto' && (campo === 'excluir' || !item.excluir)) item[campo] = valor;
    });
    redesenhar();
  }

  const lista = [...selecao.values()].map(linha => itens.current.get(linha.id)).filter(Boolean);
  const prontos = lista.filter(item => item.estado === 'pronto');
  const alvos = campo => (campo === 'excluir' ? prontos : prontos.filter(item => !item.excluir));

  const caixa = (item, campo) => (
    <input type="checkbox" checked={!!item[campo]} disabled={item.estado !== 'pronto' || (campo !== 'excluir' && item.excluir)}
      aria-label={`${ROTULOS[campo]}: ${item.nome}`} onChange={evento => alterarCampo(item, campo, evento.target.checked)} />
  );
  const alterado = (item, campo) => item.estado === 'pronto' && !item.excluir && item[campo] !== item[campo + 'Atual'];
  const motivoDe = item => (item.estado === 'erro' ? `Não foi possível ler esta estrutura no ACTO: ${item.motivo}.` : MOTIVOS[item.estado] || '');

  return (
    <details className="io-detalhes-analise" onToggle={evento => { if (evento.currentTarget.open) onAbrir(); }}>
      <summary>Ações</summary>
      <div className="io-detalhes-analise-conteudo">
        <p>Pesquise integrantes, selecione até 30 e revise a estrutura atual de cada pessoa antes de aplicar uma ação em lote.</p>
        <ol className="io-detalhes-acoes-passos">
          <li>
            <strong>Pesquise e selecione integrantes</strong>
            <label className="io-detalhes-busca-lote">Pesquisar por nome ou estrutura
              <input type="search" placeholder="Digite o nome do integrante ou da estrutura" autoComplete="off" value={digitado} onChange={evento => setDigitado(evento.target.value)} />
            </label>
            <div className="io-detalhes-lote-indice">
              <p className="io-detalhes-vinc-status" role="status" aria-live="polite">{situacao}</p>
              {mostrarAtualizar && <button type="button" className="io-detalhes-botao-cinza" disabled={estado.indexando} onClick={onAtualizar}>Atualizar índice</button>}
            </div>
            <div className="io-detalhes-tabela-wrap">
              <table className="io-detalhes-tabela io-detalhes-tabela-larga">
                <thead><tr><th className="centro">Selecionar</th><th>Registro encontrado</th><th>Estrutura onde aparece</th></tr></thead>
                <tbody>
                  {paginado ? paginado.itens.map(linha => {
                    const marcada = selecao.has(linha.id);
                    return (
                      <tr key={linha.id}>
                        <td className="centro">
                          <input type="checkbox" checked={marcada} disabled={!marcada && noLimite}
                            aria-label={`Selecionar ${linha.nome} em ${linha.estrutura}`} onChange={evento => alternar(linha, evento.target.checked)} />
                        </td>
                        <td className="io-detalhes-vinc-registro">{linha.nome}</td>
                        <td title={linha.caminho.join(' › ')}>{linha.estrutura}</td>
                      </tr>
                    );
                  }) : <tr><td className="io-detalhes-tabela-vazia" colSpan={3}>Os integrantes encontrados aparecerão aqui.</td></tr>}
                </tbody>
              </table>
            </div>
            {mensagemBusca && <p className="io-detalhes-vazio" role="status">{mensagemBusca}</p>}
            {aviso && <p className="io-detalhes-nota" role="alert">{aviso}</p>}
            <div className="io-detalhes-vinc-rodape">
              <p className="io-detalhes-lote-status" role="status">{`${selecao.size} de ${LIMITE_SELECAO} integrantes selecionados${noLimite ? ' (limite atingido)' : ''}`}</p>
              <button type="button" className="io-detalhes-botao-cinza" disabled={!selecao.size} onClick={() => { setAviso(''); mudarSelecao(new Map()); }}>Limpar seleção</button>
              {paginado && paginado.paginas > 1 && <PaginacaoDetalhes pagina={paginado} onIr={setPagina} rotulo="Paginação dos integrantes" />}
            </div>
          </li>
          <li>
            <strong>Confira os integrantes selecionados</strong>
            <div className="io-detalhes-tabela-wrap">
              <table className="io-detalhes-tabela io-detalhes-tabela-larga">
                <thead>
                  <tr>
                    <th>Integrante</th><th>Estrutura onde aparece</th>
                    <th className="centro"><CaixaMestre campo="perfil" alvos={alvos('perfil')} onMarcar={definirTodos} /></th>
                    <th className="centro"><CaixaMestre campo="gestor" alvos={alvos('gestor')} onMarcar={definirTodos} /></th>
                    <th className="centro"><CaixaMestre campo="excluir" alvos={alvos('excluir')} onMarcar={definirTodos} /></th>
                    <th className="centro">Retirar</th>
                  </tr>
                </thead>
                <tbody>
                  {lista.length ? lista.map(item => {
                    const motivo = motivoDe(item);
                    return (
                      <tr key={item.id} className={item.excluir && item.estado === 'pronto' ? 'io-detalhes-conf-excluir' : undefined}>
                        <td>
                          <strong>{item.nome}</strong>
                          {motivo && <small className="io-detalhes-lote-motivo">{motivo}</small>}
                          {item.estado === 'erro' && (
                            <button type="button" className="io-detalhes-botao-cinza io-detalhes-conf-tentar"
                              onClick={() => { item.estado = 'carregando'; item.motivo = ''; resolver(item); redesenhar(); }}>Tentar novamente</button>
                          )}
                        </td>
                        <td title={item.caminho.join(' › ')}>{item.estrutura}</td>
                        <td className={'centro' + (alterado(item, 'perfil') ? ' alterado' : '')}>{caixa(item, 'perfil')}</td>
                        <td className={'centro' + (alterado(item, 'gestor') ? ' alterado' : '')}>{caixa(item, 'gestor')}</td>
                        <td className="centro">{caixa(item, 'excluir')}</td>
                        <td className="centro">
                          <button type="button" className="io-detalhes-acao-excluir" title="Retirar da seleção" aria-label={`Retirar ${item.nome} da seleção`}
                            onClick={() => { const nova = new Map(selecao); nova.delete(item.id); mudarSelecao(nova); }}>×</button>
                        </td>
                      </tr>
                    );
                  }) : <tr><td className="io-detalhes-tabela-vazia" colSpan={6}>Selecione integrantes na busca acima; eles aparecerão nesta tabela com a estrutura atual.</td></tr>}
                </tbody>
              </table>
            </div>
            <p className="io-detalhes-lote-status" role="status">{textoDoResumo(lista)}</p>
          </li>
          <li>
            <strong>Mover para outra estrutura</strong>
            <div className="io-detalhes-destino">
              <label>Estrutura de destino
                <select disabled><option>Selecione a estrutura</option></select>
              </label>
              <label className="io-detalhes-destino-fora"><input type="checkbox" disabled />Estrutura de fora</label>
            </div>
            <button type="button" className="io-detalhes-botao-cinza io-detalhes-adicionar-destino" disabled>+ Adicionar estrutura</button>
          </li>
        </ol>
        <div className="io-detalhes-acoes-aplicar-final"><button type="button" className="io-detalhes-botao" disabled>Aplicar ação</button></div>
      </div>
    </details>
  );
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Briefcase, Database, Info, Network, Users } from 'lucide-react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { CONSULTAS, carregarArvore, carregarVinculos, limparCacheDetalhes } from '../services/detalhesService.js';
import { acharNo, contarNos, idsAntecessores, idsComFilhos, idsVisiveis, reconciliarArvore } from '../lib/arvoreDetalhes.js';
import { contarServicos } from '../lib/detalhesActo.js';
import { mensagemCurta } from '../lib/edicaoEstrutura.js';
import ArvoreEstruturas from './ArvoreEstruturas.jsx';
import TabelaDetalhes from './TabelaDetalhes.jsx';
import PesquisaVinculosDetalhes from './PesquisaVinculosDetalhes.jsx';
import AcoesLote from './AcoesLote.jsx';
import FiltroExportacaoDetalhes from './FiltroExportacaoDetalhes.jsx';
import useIndiceVinculos from './useIndiceVinculos.js';
import useEstadoRef from './useEstadoRef.js';
import DadosEstrutura, { CaixaOpcao } from '../edicao/DadosEstrutura.jsx';
import BuscaIntegrante from '../edicao/BuscaIntegrante.jsx';
import DialogoNovaEstrutura from '../edicao/DialogoNovaEstrutura.jsx';
import DialogoExcluirEstrutura from '../edicao/DialogoExcluirEstrutura.jsx';
import DialogoConfirmar from '../edicao/DialogoConfirmar.jsx';
import DialogoSeletor from '../edicao/DialogoSeletor.jsx';
import useEdicao from '../edicao/useEdicao.js';
import { SELETORES } from '../edicao/configuracao.js';
import '../styles/detalhes.css';

// Tela 2 · Editar estrutura. Lê do ACTO a árvore da estrutura aberta e, para a estrutura selecionada, integrantes, locais,
// serviços e entidades. As alterações (renomear, criar, excluir, opções, integrantes, locais e entidades) são gravadas no
// ACTO por edicao/useEdicao.js, uma por vez, sempre seguidas de nova leitura. Serviços só consultam: mudam no fluxo do
// serviço, no ACTO. A pesquisa de vínculos e as Ações em lote (passos 1 e 2) só leem.

const ABAS = [
  { id: 'integrantes', rotulo: 'Integrantes' }, { id: 'locais', rotulo: 'Local' },
  { id: 'servicos', rotulo: 'Serviço' }, { id: 'entidades', rotulo: 'Entidade' }
];

const COLUNAS = {
  integrantes: [
    { campo: 'nome', titulo: 'Nome', tipo: 'texto', ordenavel: true },
    { campo: 'sobrenome', titulo: 'Sobrenome', tipo: 'texto', ordenavel: true },
    { campo: 'perfilComercial', titulo: 'Perfil Comercial', tipo: 'caixa' },
    { campo: 'atribuivelGestor', titulo: 'Atribuível Gestor', tipo: 'caixa' },
    { campo: 'acoes', titulo: 'Ações', tipo: 'remover' }
  ],
  locais: [
    { campo: 'nome', titulo: 'Local', tipo: 'texto', ordenavel: true },
    { campo: 'endereco', titulo: 'Endereço', tipo: 'texto', ordenavel: true },
    { campo: 'cidade', titulo: 'Cidade', tipo: 'texto', ordenavel: true },
    { campo: 'acoes', titulo: 'Ações', tipo: 'remover' }
  ],
  servicos: [
    { campo: 'servico', titulo: 'Serviço', tipo: 'texto', ordenavel: true },
    { campo: 'etapa', titulo: 'Etapa', tipo: 'texto', ordenavel: true },
    { campo: 'tipo', titulo: 'Tipo', tipo: 'texto', ordenavel: true }
  ],
  entidades: [
    { campo: 'razaoSocial', titulo: 'Razão social', tipo: 'texto', ordenavel: true },
    { campo: 'nomeFantasia', titulo: 'Nome fantasia', tipo: 'texto', ordenavel: true },
    { campo: 'cnpj', titulo: 'CNPJ', tipo: 'texto', ordenavel: true },
    { campo: 'email', titulo: 'E-mail', tipo: 'texto', ordenavel: true },
    { campo: 'acoes', titulo: 'Ações', tipo: 'remover' }
  ]
};

const PROPRIEDADES = {
  integrantes: { rotuloBusca: 'Pesquisar integrantes vinculados', rotuloLinha: linha => `${linha.nome} ${linha.sobrenome}`.trim(), vazio: 'Nenhum integrante vinculado a esta estrutura.' },
  locais: { rotuloBusca: 'Pesquisar locais', rotuloLinha: linha => linha.nome, vazio: 'Nenhum local vinculado a esta estrutura.' },
  servicos: { rotuloBusca: 'Pesquisar serviços', rotuloLinha: linha => linha.servico, vazio: 'Nenhum serviço vinculado a esta estrutura.' },
  entidades: { rotuloBusca: 'Pesquisar entidades', rotuloLinha: linha => linha.razaoSocial, vazio: 'Nenhuma entidade vinculada a esta estrutura.' }
};

const ESPERA_PESQUISA_MS = 150;
const abasIniciais = () => Object.fromEntries(CONSULTAS.map(consulta => [consulta, { fase: 'carregando', linhas: [], semNome: 0, erro: '', carregada: false }]));

function Indicador({ cor, Icone, valor, rotulo, extra }) {
  return (
    <div className={`io-detalhes-indicador ${cor}`}>
      <span className="io-detalhes-indicador-icone"><Icone size={16} aria-hidden="true" /></span>
      <div><strong>{valor}</strong><span>{rotulo}<small>{extra}</small></span></div>
    </div>
  );
}

export default function TelaDetalhes({ sessao, cliente, codigo, nome: nomeInicial, onVoltar, onExpirou, onAlterado }) {
  const codigoAberto = String(codigo);
  const geracao = useRef(0);          // muda ao abrir/fechar a tela: descarta respostas de uma abertura anterior (inclusive no StrictMode)
  const selecaoRef = useRef(0);       // muda a cada estrutura selecionada: descarta respostas da anterior
  const expirando = useRef(false);
  const tituloRef = useRef(null);
  const abasRefs = useRef({});
  const callbacks = useRef({});
  callbacks.current = { onVoltar, onExpirou, onAlterado };

  const [raiz, setRaiz, raizRef] = useEstadoRef(null);
  const [arvoreFase, setArvoreFase] = useState({ fase: 'carregando', erro: '' });
  const [atual, setAtual, atualRef] = useEstadoRef(codigoAberto);
  const [expandidos, setExpandidos, expandidosRef] = useEstadoRef(() => new Set());
  const [buscaArvore, setBuscaArvore] = useState('');
  const [termoArvore, setTermoArvore] = useState('');
  const [campos, setCampos] = useState({ nome: nomeInicial || '', descricao: '' });
  const [indefinidas, setIndefinidas] = useState({});
  const [abaAtiva, setAbaAtiva] = useState('integrantes');
  const [abas, setAbas, abasRef] = useEstadoRef(abasIniciais);
  const [versaoAlteracoes, setVersaoAlteracoes] = useState(0);
  const [filtroAberto, setFiltroAberto] = useState(false);

  const no = useMemo(() => acharNo(raiz, atual), [raiz, atual]);

  function expirar() {
    if (expirando.current) return;
    expirando.current = true;
    callbacks.current.onExpirou();
  }

  // ── Leitura das abas ──

  // Lê (ou relê) uma aba. Nunca rejeita: devolve { ok, resultado }, { ok: false, erro } ou { obsoleto: true } quando a tela
  // já mudou. `silencioso` = releitura depois de uma gravação: não pisca "Carregando…" e mantém pesquisa, ordem e página.
  function carregarAba(consulta, { silencioso = false } = {}) {
    const minhaGeracao = geracao.current, minhaSelecao = selecaoRef.current, estrutura = atualRef.current;
    const obsoleto = () => minhaGeracao !== geracao.current || minhaSelecao !== selecaoRef.current;
    setAbas(todas => ({ ...todas, [consulta]: { ...todas[consulta], carregada: false, ...(silencioso ? {} : { fase: 'carregando', erro: '' }) } }));
    return carregarVinculos(sessao, estrutura, consulta).then(resultado => {
      if (obsoleto()) return { obsoleto: true };
      setAbas(todas => ({ ...todas, [consulta]: { fase: 'ok', linhas: resultado.linhas, semNome: resultado.semNome, erro: '', carregada: true } }));
      return { ok: true, resultado };
    }).catch(erro => {
      if (obsoleto()) return { obsoleto: true };
      if (erro instanceof ErroHttp && erro.status === 401) { expirar(); return { obsoleto: true }; }
      setAbas(todas => ({ ...todas, [consulta]: { ...todas[consulta], fase: 'erro', erro: mensagemCurta(erro), carregada: false } }));
      return { ok: false, erro };
    });
  }

  // Relê uma aba depois de uma gravação, sem usar o que estava guardado.
  function relerAba(consulta) {
    if (!atualRef.current) return Promise.resolve({ obsoleto: true });
    limparCacheDetalhes();
    return carregarAba(consulta, { silencioso: true });
  }

  // ── Árvore e estrutura selecionada ──

  // Mostra a estrutura `id` à direita e consulta o ACTO para ela. `noDaArvore` = dados da árvore (se já chegaram).
  function mostrarEstrutura(id, noDaArvore) {
    selecaoRef.current++;
    setAtual(id);
    setAbas(abasIniciais());
    setCampos({ nome: noDaArvore ? noDaArvore.nome : (id === codigoAberto ? nomeInicial || '' : ''), descricao: noDaArvore ? noDaArvore.descricao : '' });
    setIndefinidas({});
    edicao.reiniciar();
    CONSULTAS.forEach(consulta => carregarAba(consulta));
  }

  function carregarArvoreDaTela() {
    const minhaGeracao = geracao.current;
    setArvoreFase({ fase: 'carregando', erro: '' });
    carregarArvore(sessao, codigoAberto).then(nova => {
      if (minhaGeracao !== geracao.current) return;
      setRaiz(nova);
      setArvoreFase({ fase: 'ok', erro: '' });
      // Estado de quando os dados chegam: sem pesquisa, árvore FECHADA (só o caminho até a estrutura aberta aparece).
      setBuscaArvore('');
      setTermoArvore('');
      setExpandidos(new Set(idsAntecessores(nova, codigoAberto) || []));
      const inicial = acharNo(nova, atualRef.current);
      if (inicial) setCampos({ nome: inicial.nome, descricao: inicial.descricao });
      setIndefinidas({});
    }).catch(erro => {
      if (minhaGeracao !== geracao.current) return;
      if (erro instanceof ErroHttp && erro.status === 401) { expirar(); return; }
      setArvoreFase({ fase: 'erro', erro: mensagemCurta(erro) });
    });
  }

  // Releitura depois de uma gravação: mantém pesquisa e o que estava aberto, abre `expandir` e seleciona `id`; a tela passa a
  // refletir o ACTO. Devolve a árvore nova (ou null se a tela mudou no meio). Falhas sobem para quem chamou.
  async function relerArvore(opcoes = {}) {
    const minhaGeracao = geracao.current;
    const nova = await carregarArvore(sessao, codigoAberto);
    if (minhaGeracao !== geracao.current) return null;
    const r = reconciliarArvore(nova, { expandidos: expandidosRef.current, selecionado: atualRef.current, ...opcoes });
    setRaiz(nova);
    setExpandidos(r.expandidos);
    const selecionada = acharNo(nova, r.selecionado);
    setIndefinidas({});
    if (r.selecionado === atualRef.current) setCampos({ nome: selecionada.nome, descricao: selecionada.descricao });
    else mostrarEstrutura(r.selecionado, selecionada);
    return nova;
  }

  function selecionarNaArvore(id) {
    const alvo = acharNo(raizRef.current, id);
    if (!alvo) return;
    // A estrutura já mostrada só tem os dados atualizados a partir da árvore.
    if (id === atualRef.current) {
      setCampos({ nome: alvo.nome, descricao: alvo.descricao });
      setIndefinidas({});
      return;
    }
    mostrarEstrutura(id, alvo);
  }

  // ── Edição ──

  const ponteRef = useRef(null);
  ponteRef.current = {
    estado: () => ({ sessao, atual: atualRef.current, no: acharNo(raizRef.current, atualRef.current), raiz: raizRef.current }),
    geracao: () => geracao.current,
    relerArvore, relerAba,
    abaCarregada: consulta => !!abasRef.current[consulta]?.carregada,
    linhasDe: consulta => abasRef.current[consulta]?.linhas || [],
    invalidar: limparCacheDetalhes,
    aoAlterar: () => { setVersaoAlteracoes(valor => valor + 1); callbacks.current.onAlterado?.(); },
    sair: () => callbacks.current.onVoltar(),
    expirar,
    definirCampos: setCampos,
    marcarIndefinida: opcao => setIndefinidas(valor => ({ ...valor, [opcao]: true }))
  };
  const edicao = useEdicao(ponteRef);

  useEffect(() => {
    const minha = ++geracao.current;
    expirando.current = false;
    limparCacheDetalhes();
    tituloRef.current?.focus({ preventScroll: true });
    mostrarEstrutura(codigoAberto, null);
    carregarArvoreDaTela();
    return () => { if (minha === geracao.current) geracao.current++; selecaoRef.current++; limparCacheDetalhes(); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (buscaArvore === termoArvore) return undefined;
    const espera = setTimeout(() => setTermoArvore(buscaArvore), ESPERA_PESQUISA_MS);
    return () => clearTimeout(espera);
  }, [buscaArvore, termoArvore]);

  const indice = useIndiceVinculos({ sessao, cliente, versaoAlteracoes, onExpirou: expirar });

  const visiveis = useMemo(() => (raiz ? idsVisiveis(raiz, termoArvore) : null), [raiz, termoArvore]);
  const alternarNo = id => setExpandidos(valor => { const novo = new Set(valor); if (novo.has(id)) novo.delete(id); else novo.add(id); return novo; });

  const estrutura = !edicao.gravando && !!no;
  const prontaAba = consulta => !edicao.gravando && abas[consulta].carregada;
  const seletorCfg = edicao.seletorInfo ? SELETORES[edicao.seletorInfo.tipo] : null;
  const vinculadosSeletor = useMemo(
    () => new Set(seletorCfg ? abas[seletorCfg.consulta].linhas.map(linha => linha[seletorCfg.campo]).filter(Boolean) : []),
    [seletorCfg, abas]
  );
  const codigosIntegrantes = () => new Set(abasRef.current.integrantes.linhas.map(linha => linha.codUsuario).filter(Boolean));

  const cartao = consulta => {
    const aba = abas[consulta];
    if (aba.fase === 'carregando') return { valor: '…', extra: 'consultando o ACTO' };
    if (aba.fase === 'erro') return { valor: '—', extra: 'consulta indisponível' };
    return { valor: String(consulta === 'servicos' ? contarServicos(aba.linhas) : aba.linhas.length), extra: 'na estrutura selecionada' };
  };
  let cartaoEstruturas = { valor: '…', extra: 'consultando o ACTO' };
  if (arvoreFase.fase === 'erro') cartaoEstruturas = { valor: '—', extra: 'árvore indisponível' };
  else if (arvoreFase.fase === 'ok' && raiz) cartaoEstruturas = { valor: contarNos(raiz).toLocaleString('pt-BR'), extra: 'na árvore exibida' };

  function teclaNaAba(evento, posicao) {
    const passo = { ArrowRight: 1, ArrowLeft: -1 }[evento.key];
    if (!passo) return;
    evento.preventDefault();
    const proxima = ABAS[(posicao + passo + ABAS.length) % ABAS.length];
    setAbaAtiva(proxima.id);
    abasRefs.current[proxima.id]?.focus();
  }

  const tabela = consulta => (
    <TabelaDetalhes key={atual + '|' + consulta} colunas={COLUNAS[consulta]} fase={abas[consulta].fase} linhas={abas[consulta].linhas} erro={abas[consulta].erro}
      aviso={abas[consulta].semNome ? `${abas[consulta].semNome.toLocaleString('pt-BR')} registro(s) sem nome informado pelo ACTO não puderam ser exibidos.` : ''}
      onTentar={() => carregarAba(consulta)} bloqueado={edicao.gravando} {...PROPRIEDADES[consulta]}
      onAlterar={consulta === 'integrantes' ? edicao.alterarIntegrante : undefined}
      onRemover={consulta === 'integrantes' ? edicao.removerDaEstrutura : consulta === 'locais' ? edicao.removerLocal : consulta === 'entidades' ? edicao.removerEntidade : undefined} />
  );

  return (
    <section className="io-detalhes" aria-label="Editar estrutura">
      <div className="io-detalhes-editor">
        <div className="io-detalhes-indicadores" role="group" aria-label="Resumo da estrutura selecionada">
          <Indicador cor="azul" Icone={Network} rotulo="Estruturas" {...cartaoEstruturas} />
          <Indicador cor="verde" Icone={Users} rotulo="Integrantes" {...cartao('integrantes')} />
          <Indicador cor="laranja" Icone={Briefcase} rotulo="Serviços" {...cartao('servicos')} />
          <Indicador cor="roxo" Icone={Database} rotulo="Entidades" {...cartao('entidades')} />
        </div>
        <p className="io-detalhes-resumo-nota">Contagens obtidas do ACTO para a estrutura selecionada. As alterações de estrutura, integrantes, locais e entidades são gravadas direto no ACTO, uma de cada vez. Serviços são alterados no fluxo do serviço; a exportação em Excel e as Ações em lote ainda não estão disponíveis.</p>

        <h2 className="io-detalhes-editar-titulo" ref={tituloRef} tabIndex={-1}>EDITAR ESTRUTURA</h2>

        <div className="io-detalhes-grade">
          <fieldset className="io-detalhes-caixa io-detalhes-caixa-arvore">
            <legend>Estrutura</legend>
            <div className="io-detalhes-arvore-opcoes">
              <label className="io-detalhes-checkbox" title="Ainda não disponível nesta tela"><input type="checkbox" disabled /> Refletir somente a estrutura, sem grupos</label>
              <div className="io-detalhes-arvore-comandos">
                <button type="button" className="io-detalhes-arvore-comando" aria-label="Recolher todos os níveis" title="Recolher todos os níveis" onClick={() => setExpandidos(new Set())}>⌄</button>
                <button type="button" className="io-detalhes-arvore-comando" aria-label="Expandir todos os níveis" title="Expandir todos os níveis"
                  onClick={() => { if (raiz) setExpandidos(new Set(idsComFilhos(raiz))); }}>⌃</button>
              </div>
            </div>
            <div className="io-detalhes-exportar-linha"><button type="button" className="io-detalhes-botao" onClick={() => setFiltroAberto(true)}>Exportar</button></div>
            <label className="io-detalhes-label" htmlFor="io-detalhes-busca-estrutura">Pesquisar Estrutura</label>
            <input className="io-detalhes-input" id="io-detalhes-busca-estrutura" type="search" placeholder="Pesquisar Estrutura" autoComplete="off"
              value={buscaArvore} onChange={evento => setBuscaArvore(evento.target.value)} />
            {arvoreFase.fase === 'carregando' && (
              <div className="io-detalhes-estado" role="status"><p className="io-detalhes-estado-texto">Carregando a árvore de estruturas…</p></div>
            )}
            {arvoreFase.fase === 'erro' && (
              <div className="io-detalhes-estado" role="alert">
                <p className="io-detalhes-estado-texto">Não foi possível carregar a árvore: {arvoreFase.erro}.</p>
                <button type="button" className="io-detalhes-botao" onClick={carregarArvoreDaTela}>Tentar novamente</button>
              </div>
            )}
            {arvoreFase.fase === 'ok' && (
              <ArvoreEstruturas raiz={raiz} visiveis={visiveis} termo={termoArvore} expandidos={expandidos} selecionado={atual}
                bloqueada={edicao.gravando} onAlternar={alternarNo} onSelecionar={selecionarNaArvore} />
            )}
          </fieldset>

          <fieldset className="io-detalhes-caixa io-detalhes-caixa-dados">
            <legend>Dados da Estrutura</legend>
            <DadosEstrutura no={no} campos={campos} onCampos={setCampos} invalidos={edicao.invalidos} gravando={edicao.gravando} status={edicao.status}
              indefinidas={indefinidas} onRenomear={() => edicao.renomear(campos)} onNova={edicao.abrirNova} onExcluir={edicao.abrirExcluir} onOpcao={edicao.mudarOpcao} />

            <div className="io-detalhes-abas" role="tablist" aria-label="Edição de vínculos da estrutura">
              {ABAS.map((aba, posicao) => (
                <button key={aba.id} type="button" role="tab" id={`io-detalhes-aba-${aba.id}`} aria-controls={`io-detalhes-painel-${aba.id}`}
                  className={`io-detalhes-aba${abaAtiva === aba.id ? ' ativa' : ''}`} aria-selected={abaAtiva === aba.id} tabIndex={abaAtiva === aba.id ? 0 : -1}
                  ref={elemento => { abasRefs.current[aba.id] = elemento; }} onClick={() => setAbaAtiva(aba.id)} onKeyDown={evento => teclaNaAba(evento, posicao)}>{aba.rotulo}</button>
              ))}
            </div>

            <div className="io-detalhes-painel" role="tabpanel" id="io-detalhes-painel-integrantes" aria-labelledby="io-detalhes-aba-integrantes" hidden={abaAtiva !== 'integrantes'}>
              <CaixaOpcao rotulo="Considerar operadores na distribuição" marcada={no?.habDistribuicao} indefinida={!no || indefinidas.operadores}
                desabilitada={!estrutura} className="io-detalhes-checkbox io-detalhes-operador" onChange={valor => edicao.mudarOpcao('operadores', valor)} />
              <BuscaIntegrante key={atual} sessao={sessao} codEstrutura={atual} desabilitada={!prontaAba('integrantes')} vinculados={codigosIntegrantes}
                onAdicionar={edicao.adicionarEscolhido} onExpirou={expirar} />
              {tabela('integrantes')}
            </div>
            <div className="io-detalhes-painel" role="tabpanel" id="io-detalhes-painel-locais" aria-labelledby="io-detalhes-aba-locais" hidden={abaAtiva !== 'locais'}>
              <div className="io-detalhes-painel-acoes">
                <button type="button" className="io-detalhes-botao" disabled={!prontaAba('locais')} onClick={() => edicao.abrirSeletor('locais')}>Selecionar Local</button>
              </div>
              {tabela('locais')}
            </div>
            <div className="io-detalhes-painel" role="tabpanel" id="io-detalhes-painel-servicos" aria-labelledby="io-detalhes-aba-servicos" hidden={abaAtiva !== 'servicos'}>
              <p className="io-detalhes-nota-servico">Esta aba só consulta, como na tela original do ACTO. Para incluir ou retirar serviços, altere o fluxo do serviço no ACTO.</p>
              {tabela('servicos')}
            </div>
            <div className="io-detalhes-painel" role="tabpanel" id="io-detalhes-painel-entidades" aria-labelledby="io-detalhes-aba-entidades" hidden={abaAtiva !== 'entidades'}>
              <div className="io-detalhes-painel-acoes">
                <button type="button" className="io-detalhes-botao" disabled={!prontaAba('entidades')} onClick={() => edicao.abrirSeletor('entidades')}>Selecionar Entidade</button>
              </div>
              {tabela('entidades')}
            </div>
          </fieldset>
        </div>
        <div className="io-detalhes-voltar-linha"><button type="button" className="io-detalhes-botao-cinza" onClick={onVoltar}>Voltar</button></div>
      </div>

      <div className="io-detalhes-ferramentas">
        <div className="io-detalhes-ferramentas-cabecalho">
          <span className="io-detalhes-ferramentas-selo">Inteligência Organizacional</span>
          <h3>Ferramentas adicionais</h3>
          <p>Pesquisa e ações em lote, separadas do editor original.</p>
        </div>
        <div className="io-detalhes-ferramentas-aviso" role="note">
          <Info size={15} aria-hidden="true" />
          <span>A pesquisa de vínculos já funciona (somente leitura, consulta o ACTO). Nas Ações, só os passos 1 e 2 (pesquisar e selecionar; conferir os selecionados) funcionam, e apenas leem o ACTO: nada é gravado. O passo 3 e o botão Aplicar ação continuam somente visuais, com campos e botões desabilitados.</span>
        </div>
        <div className="io-detalhes-ferramentas-cartoes">
          <PesquisaVinculosDetalhes indice={indice} onAbrir={indice.ativar} onAtualizar={indice.atualizar} />
          <AcoesLote sessao={sessao} indice={indice} versaoAlteracoes={versaoAlteracoes} onAbrir={indice.ativar} onAtualizar={indice.atualizar} onExpirou={expirar} />
        </div>
      </div>

      <FiltroExportacaoDetalhes aberto={filtroAberto} onFechar={() => setFiltroAberto(false)} />
      <DialogoNovaEstrutura aberto={edicao.dialogo === 'nova'} pai={no ? no.nome : ''} gravando={edicao.gravando} erro={edicao.erroDialogo}
        onSalvar={edicao.salvarNova} onFechar={edicao.fecharDialogo} />
      <DialogoExcluirEstrutura aberto={edicao.dialogo === 'excluir'} info={edicao.excluirInfo} gravando={edicao.gravando} erro={edicao.erroDialogo}
        onConfirmar={edicao.confirmarExcluir} onFechar={edicao.fecharDialogo} />
      <DialogoSeletor aberto={edicao.dialogo === 'seletor'} cfg={seletorCfg} destino={edicao.seletorInfo?.destino || ''} sessao={sessao}
        vinculados={vinculadosSeletor} gravando={edicao.gravando} erro={edicao.erroDialogo} onAdicionar={edicao.salvarSeletor}
        onFechar={edicao.fecharDialogo} onExpirou={expirar} />
      <DialogoConfirmar confirmacao={edicao.confirmacao} onResponder={edicao.responderConfirmacao} />
    </section>
  );
}

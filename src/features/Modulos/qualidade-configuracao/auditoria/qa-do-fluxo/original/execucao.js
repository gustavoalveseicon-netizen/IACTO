import { jsPDF } from 'jspdf';
import { applyPlugin } from 'jspdf-autotable';
import { normTxt, QA_TIPO_CAMPO, qaTipoCampo, qaFlagOn, qaObrigatorio, QA_CR_IGUAL_A, qaCriterioDataIgualA, qaTemPreenchimentoAutomatico, qaAnalisar, fluxoAchatarServicos } from './analise.js';
import { criarColetor } from './coleta.js';
import { aplicarVereditos } from '../isis/revisao.js';
applyPlugin(jsPDF);
export function criarQaOriginal({ raiz, sessao, consultar, progresso, revisar }) {
const window = new Proxy(globalThis.window, { get(t,k) { if(k==='jspdf') return { jsPDF }; const v=Reflect.get(t,k); return typeof v==='function'?v.bind(t):v; } });
const document = new Proxy(globalThis.document, { get(t,k) { if(k==='getElementById') return id=>raiz.querySelector('#'+CSS.escape(id)); if(k==='querySelector'||k==='querySelectorAll') return raiz[k].bind(raiz); const v=Reflect.get(t,k); return typeof v==='function'?v.bind(t):v; } });
const $ = id => document.getElementById(id);
const fetch = consultar;
const { lista, qaObterEtapasFluxo, qaCarregarEtapa, qaLerEstrutura, qaDirecaoParam, QA_ORDEM_DIR, qaOrdenarParametros, qaLerIntegracoes } = criarColetor({ consultar });
const ACTO = '';
const CATALOG_URL = '/api/Catalogo/ObterCatalogoServico';
let paramClientes = [sessao.cliente], activeClientIdx = 0, loggedUser = sessao.usuario;
const activeEnvKey = sessao.ambiente;
async function selecionarCliente(idx) { if(idx !== 0) throw new Error('Troque o cliente na tela de acesso antes de reauditar.'); }
const showOv = mensagem => progresso(mensagem);
const hideOv = () => progresso('');
const ACTO_ENVS = {
      acto:             { label: 'ACTO (Padrão)',                              backend: 'https://os.acto.net.br' },
      homolog:          { label: 'ACTO Homologação',                           backend: 'https://app-actoshared-hom-backsitev1.azurewebsites.net' },
      manaus:           { label: 'Prefeitura Municipal de Manaus',             backend: 'https://app-manaus-prd-backsitev1.azurewebsites.net' },
      ribeiraodasneves: { label: 'Prefeitura Municipal de Ribeirão das Neves', backend: 'https://app-ribeiraodasneves-prd-backsitev1.azurewebsites.net' },
      creasp:           { label: 'CREA-SP',                                   backend: 'https://app-crea-prd-backsitev1.azurewebsites.net' },
      acto_eicon:       { label: 'ACTO (Interno V2)',                         backend: 'https://app-eicon-prd-backsitev1.azurewebsites.net' }
    };

const envCfg  = () => ACTO_ENVS[activeEnvKey] || ACTO_ENVS.acto;

const esc = s => String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function showErr(id, msg) { const e = $(id); e.textContent = msg; e.classList.add('on'); }

function hideErr(id) { $(id).classList.remove('on'); }

function fechar(id) { $(id).classList.remove('on'); }

let qaAtual = null;

const qaCamposIgnorados = new Set();

let qaPilha = [];

let qaPilhaIdx = 0;

async function qaColetarRelatorio(svc, posicao, total) {
      if (!svc.codFluxo) throw new Error('Este serviço não tem fluxo associado.');
      qaCamposIgnorados.clear();   // cada QA começa sem campos ignorados

      // O QA lê o ACTO com o bearer da sessão do usuário — precisa estar no
      // cliente certo, o mesmo dono do fluxo.
      const atual = paramClientes[activeClientIdx];
      if (!atual || String(atual.id || atual.valor) !== String(svc.clientId)) {
        const idx = paramClientes.findIndex(c => String(c.id || c.valor) === String(svc.clientId));
        if (idx < 0) throw new Error(`Este serviço pertence ao cliente "${svc.clientLabel}" — sua sessão não enxerga esse cliente.`);
        await selecionarCliente(idx);
      }

      const prefixo = total > 1 ? `QA (${posicao}/${total}) — "${svc.nome}": ` : `QA do fluxo "${svc.nome}" — `;
      showOv(`${prefixo}lendo as etapas no ACTO...`);
      const etapasFluxo = await qaObterEtapasFluxo(svc.codFluxo);
      if (!etapasFluxo.length) throw new Error('O fluxo não devolveu etapas.');

      showOv(`${prefixo}lendo alertas e eventos do fluxo...`);
      let alertasEventos = [];
      try {
        alertasEventos = lista(await (await fetch(ACTO + '/api/ConfiguracaoAlerta/ObterAlertaEventoPorFluxo?codFluxo=' + svc.codFluxo + '&ativo=1',
          { headers: { 'Accept': 'application/json' } })).json());
      } catch { /* segue sem alertas/eventos */ }

      const etapas = [];
      for (const [indice, et] of etapasFluxo.entries()) {
        showOv(`${prefixo}etapa ${indice + 1} de ${etapasFluxo.length} — "${et.nome}": lendo campos, ações, estruturas e integrações...`);
        etapas.push(await qaCarregarEtapa(svc.codFluxo, et, alertasEventos));
      }

      showOv(`${prefixo}lendo as cópias de campo do fluxo...`);
      const copias = lista(await (await fetch(ACTO + '/api/Fluxo/ObterCopiaCampo?codFluxo=' + svc.codFluxo,
        { headers: { 'Accept': 'application/json' } })).json());

      showOv(`${prefixo}avaliando as configurações e organizando os apontamentos...`);
      const achados = qaAnalisar(etapas, copias, qaCamposIgnorados);
      const relatorio = { svc, etapas, copias, achados, geradoEm: new Date().toISOString(), camposIgnorados: [...qaCamposIgnorados] };
      if (!revisar) return relatorio;
      // Com a Ísis conectada, o resultado só aparece depois da revisão dela, etapa por etapa.
      showOv(`${prefixo}a Ísis está revisando o resultado, uma etapa por vez...`);
      return revisar(relatorio);
    }

function aplicarRevisaoSalva(relatorio) {
      if (!relatorio.isis?.vereditos || !Array.isArray(relatorio.isis.novos)) return;
      const { achados, descartados } = aplicarVereditos(relatorio.achados, relatorio.isis);
      relatorio.achados = achados;
      relatorio.isis.descartados = descartados;
    }

function htmlRevisaoIsis(qa) {
      const isis = qa.isis;
      if (!isis) return '<p style="font-size:.78rem;color:var(--text-3);margin-bottom:12px">Sem revisão da Ísis. Conecte a Ísis antes de rodar o QA para que ela revise cada etapa.</p>';
      const etapas = Array.isArray(isis.etapas) ? isis.etapas : [];
      const descartados = Array.isArray(isis.descartados) ? isis.descartados : [];
      const incompleta = isis.erro || etapas.some(e => e.naoVerificados || e.falhas?.length);
      const n = valor => Number(valor) || 0;
      const manuais = Array.isArray(isis.manuais?.nomes) ? isis.manuais.nomes : [];
      const parciais = n(isis.manuais?.parciais);
      const biblioteca = isis.biblioteca || {};
      const documentos = Array.isArray(biblioteca.documentos) ? biblioteca.documentos : [];
      const usoBiblioteca = [n(biblioteca.correcoes) && `correções da equipe`, n(biblioteca.historico) && 'auditorias anteriores',
        documentos.length && `documentos: ${documentos.map(esc).join(', ')}`].filter(Boolean);
      return `<details class="qa-acc qa-top" id="qa-isis" open>
        <summary>${incompleta ? 'Revisão da Ísis incompleta' : 'Resultado oficial revisado pela Ísis'}<span class="qa-acc-count">${etapas.length} etapa(s)</span></summary>
        <div class="qa-acc-body">
          ${isis.erro ? `<p class="err-box on">A revisão parou: ${esc(isis.erro)}. Os itens sem revisão estão marcados como “Não verificado pela Ísis”.</p>` : ''}
          <div class="qa-tbl-wrap"><table class="qa-tbl">
            <tr><th>Etapa</th><th>Confirmados</th><th>Descartados</th><th>A verificar</th><th>Apontados pela Ísis</th><th>Situação</th></tr>
            ${etapas.map(e => `<tr><td>${esc(e.nome)}</td><td>${n(e.confirmados)}</td><td>${n(e.descartados)}</td><td>${n(e.verificar)}</td><td>${n(e.novos)}</td>
              <td>${e.naoVerificados || e.falhas?.length ? `<span class="tag pend" title="${esc((e.falhas || []).join(' | '))}">incompleta</span>` : '<span class="tag ok">verificada</span>'}</td></tr>`).join('')}
          </table></div>
          ${manuais.length ? `<p style="font-size:.76rem;color:var(--text-2);margin:8px 0 0">Manuais consultados: ${manuais.map(esc).join(', ')}.${parciais ? ` Em ${parciais} chamada(s) o modelo não comportou todas as regras; escolha um modelo maior para usar todas.` : ''}</p>` : ''}
          ${usoBiblioteca.length ? `<p style="font-size:.76rem;color:var(--text-2);margin:4px 0 0">Biblioteca da Ísis usada: ${usoBiblioteca.join(' · ')}.</p>` : ''}
          ${biblioteca.aviso ? `<p class="err-box on">${esc(biblioteca.aviso)}</p>` : ''}
          ${descartados.length ? `<details style="margin-top:8px"><summary style="font-size:.78rem">Descartados pela Ísis (${descartados.length}) — fora do resultado</summary>
            <ul style="font-size:.76rem;color:var(--text-2);margin:6px 0 0 18px">${descartados.map(a => `<li>${esc(a.mensagem)} <b>Ísis:</b> ${esc(a.isis?.motivo || '')} <button type="button" class="qa-corrigir qa-so-tela" data-corrigir="${esc(a.id)}">Ísis errou?</button></li>`).join('')}</ul></details>` : ''}
        </div>
      </details>`;
    }

function qaMostrarPilhaIdx(i) {
      if (!qaPilha.length) return;
      qaPilhaIdx = Math.max(0, Math.min(i, qaPilha.length - 1));
      const item = qaPilha[qaPilhaIdx];
      $('qaSvcNome').textContent = (item.svc && item.svc.nome) || '';

      const nav = $('qaNavPilha');
      if (qaPilha.length > 1) {
        nav.style.display = 'flex';
        $('qaNavLabel').textContent = `${qaPilhaIdx + 1} de ${qaPilha.length}`;
        $('qaNavSelect').innerHTML = qaPilha.map((r, idx) =>
          `<option value="${idx}" ${idx === qaPilhaIdx ? 'selected' : ''}>${idx + 1}. ${esc((r.svc && r.svc.nome) || '?')}${r.erro ? ' — falhou' : ''}</option>`).join('');
        $('qaNavPrev').disabled = qaPilhaIdx === 0;
        $('qaNavNext').disabled = qaPilhaIdx === qaPilha.length - 1;
      } else {
        nav.style.display = 'none';
      }

      if (item.erro) {
        qaAtual = null;
        $('qaBody').innerHTML = `<div class="err-box on">Falha ao rodar o QA deste fluxo: ${esc(item.erro)}</div>`;
      } else {
        qaAtual = item;
        $('qaBody').innerHTML = htmlRelatorioQA(qaAtual);
      }
    }

function qaNavAnterior() { qaMostrarPilhaIdx(qaPilhaIdx - 1); }

function qaNavProximo() { qaMostrarPilhaIdx(qaPilhaIdx + 1); }

function qaNavIrPara(sel) { qaMostrarPilhaIdx(parseInt(sel.value, 10) || 0); }

let todosServicosQA = [];

const servicosEscolhidosQA = new Map();

async function abrirQAAvulso() {
      if (activeClientIdx < 0) { alert('Selecione um cliente primeiro.'); return; }
      servicosEscolhidosQA.clear();
      atualizarContagemQA();
      $('buscaServicoQA').value = '';
      hideErr('qaAvulsoErr');
      $('modalQAAvulso').classList.add('on');

      if (!todosServicosQA.length) {
        $('listaServicosQA').innerHTML = '<div class="empty"><span class="mini-spin"></span> Carregando serviços...</div>';
        try {
          const r = await fetch(CATALOG_URL, { headers: { 'Accept': 'application/json' } });
          const j = await r.json();
          todosServicosQA = (j.data || []).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt-BR'));
        } catch (e) {
          $('listaServicosQA').innerHTML = '';
          showErr('qaAvulsoErr', 'Falha ao carregar os serviços do ACTO: ' + e.message);
          return;
        }
      }
      renderServicosQA();
    }

function renderServicosQA() {
      const q = $('buscaServicoQA').value.trim().toLowerCase();
      const lista = todosServicosQA
        .filter(s => !q || String(s.nome).toLowerCase().includes(q) || String(s.codCatalogo).includes(q))
        .slice(0, 200);
      $('listaServicosQA').innerHTML = lista.length
        ? '<div class="chk-list">' + lista.map(s => `
            <label class="chk">
              <input type="checkbox" value="${esc(String(s.codCatalogo))}" onchange="toggleServicoQA('${s.codCatalogo}', this.checked)"
                ${servicosEscolhidosQA.has(String(s.codCatalogo)) ? 'checked' : ''}>
              <span>${esc(s.nome)} <span class="mono" style="color:var(--text-3)">${esc(String(s.codCatalogo))}</span></span>
            </label>`).join('') + '</div>'
        : '<div class="empty">Nenhum serviço encontrado.</div>';
    }

function toggleServicoQA(cod, marcado) {
      if (marcado) {
        const s = todosServicosQA.find(x => String(x.codCatalogo) === String(cod));
        if (s) servicosEscolhidosQA.set(String(cod), s);
      } else {
        servicosEscolhidosQA.delete(String(cod));
      }
      atualizarContagemQA();
    }

function atualizarContagemQA() {
      const n = servicosEscolhidosQA.size;
      $('qaAvulsoContagem').textContent = n === 0 ? 'Nenhum selecionado.' : `${n} serviço(s) selecionado(s) — os relatórios rodam em sequência.`;
      $('btnRodarQAAvulso').disabled = n === 0;
    }

let qaMapaPorCatalogo = null;

let qaMapaPorNome = null;

let qaNomesAmbiguos = null;

let qaListaFluxosPrimeiros = null;

let qaFluxosVarridos = null;

const qaNomeServicoDoFluxo = f => f.nomeServico || f.servico || f.nomeCatalogo || f.catalogo || '';

function qaIndexarNome(nome, cod) {
      if (!nome) return;
      const jaTem = qaMapaPorNome.get(nome);
      if (jaTem === undefined) qaMapaPorNome.set(nome, cod);
      else if (jaTem !== cod) qaNomesAmbiguos.add(nome);
    }

async function qaGarantirMapaFluxos() {
      if (qaMapaPorCatalogo) return;
      qaMapaPorCatalogo = new Map();
      qaMapaPorNome = new Map();
      qaNomesAmbiguos = new Set();
      qaFluxosVarridos = new Set();

      try {
        const bruto = lista(await (await fetch(ACTO + '/api/Fluxo/PesquisarServicosFluxoPrimeiros',
          { headers: { 'Accept': 'application/json' } })).json());
        fluxoAchatarServicos(bruto).forEach(f => {
          // Indexa TODOS os serviços do fluxo, não só o primeiro — um fluxo
          // reaproveitado por N serviços precisa resolver os N, não só um.
          f.servicos.forEach(s => {
            if (!qaMapaPorCatalogo.has(String(s.catalogo))) qaMapaPorCatalogo.set(String(s.catalogo), f.codFluxo);
            qaIndexarNome(normTxt(s.nome), f.codFluxo);
          });
          // Nome do próprio fluxo entra no índice por nome também — é o que
          // ajuda um fluxo ainda sem nenhum serviço vinculado, se algum dia
          // o nome dele bater com o de um serviço pesquisado.
          qaIndexarNome(normTxt(f.nome || f.descricao), f.codFluxo);
        });
      } catch { /* segue com o que a outra lista der */ }

      try {
        qaListaFluxosPrimeiros = lista(await (await fetch(ACTO + '/api/Fluxo/PesquisarFluxoPrimeiros',
          { headers: { 'Accept': 'application/json' } })).json());
        qaListaFluxosPrimeiros.forEach(f => {
          const cod = parseInt(f.codFluxo ?? f.codigo, 10);
          if (!(cod > 0)) return;
          // NÃO lê f.codCatalogo aqui — é sempre 0 nesta lista (ver comentário
          // acima). Só o nome (campo `servico`, via qaNomeServicoDoFluxo) é
          // aproveitável desta chamada.
          qaIndexarNome(normTxt(qaNomeServicoDoFluxo(f)), cod);
        });
      } catch { qaListaFluxosPrimeiros = qaListaFluxosPrimeiros || []; }
    }

async function qaResolverFluxo(codCatalogo, nomeServico, aoVarrer) {
      await qaGarantirMapaFluxos();

      const chave = String(codCatalogo);
      const nome = normTxt(nomeServico || '');
      const porNome = () => (nome && !qaNomesAmbiguos.has(nome)) ? qaMapaPorNome.get(nome) : undefined;

      if (qaMapaPorCatalogo.has(chave)) return qaMapaPorCatalogo.get(chave);
      if (porNome() > 0) return porNome();

      const pendentes = (qaListaFluxosPrimeiros || [])
        .map(f => parseInt(f.codFluxo ?? f.codigo, 10))
        .filter(cod => cod > 0 && !qaFluxosVarridos.has(cod));

      for (let i = 0; i < pendentes.length; i++) {
        const cod = pendentes[i];
        qaFluxosVarridos.add(cod);
        if (aoVarrer) aoVarrer(i + 1, pendentes.length);
        try {
          const jd = await (await fetch(ACTO + '/api/Fluxo/Pesquisar?codFluxo=' + cod,
            { headers: { 'Accept': 'application/json' } })).json();
          const fx = (jd && (jd.data || jd)) || {};
          (fx.servicos || []).forEach(s => {
            if (s.codCatalogo != null && !qaMapaPorCatalogo.has(String(s.codCatalogo))) {
              qaMapaPorCatalogo.set(String(s.codCatalogo), cod);
            }
            qaIndexarNome(normTxt(s.nome || ''), cod);
          });
        } catch { /* fluxo ilegível — segue */ }
        if (qaMapaPorCatalogo.has(chave)) return qaMapaPorCatalogo.get(chave);
        if (porNome() > 0) return porNome();
      }
      return 0;
    }

async function rodarQAAvulso() {
      if (!servicosEscolhidosQA.size) return;
      const c = paramClientes[activeClientIdx];
      hideErr('qaAvulsoErr');
      const selecionados = [...servicosEscolhidosQA.values()];

      fechar('modalQAAvulso');
      qaPilha = [];

      // Resolve o fluxo de todos os serviços ANTES de começar os relatórios: o mapa
      // é montado uma vez só (2 requisições) e serve para a pilha inteira, em vez de
      // uma descoberta por serviço.
      showOv('QA — mapeando os fluxos dos serviços no ACTO...');
      const aResolver = [];
      for (const s of selecionados) {
        let codFluxo = parseInt(s.codFluxo, 10) || 0;
        if (!(codFluxo > 0)) {
          try {
            codFluxo = await qaResolverFluxo(s.codCatalogo, s.nome, (lidos, totalFluxos) =>
              showOv(`QA — procurando o fluxo de "${s.nome}" (${lidos}/${totalFluxos} fluxos)...`));
          } catch (e) {
            qaPilha.push({ svc: { nome: s.nome }, erro: 'Falha ao resolver o fluxo: ' + e.message });
            continue;
          }
          if (!(codFluxo > 0)) {
            qaPilha.push({ svc: { nome: s.nome }, erro: 'Não foi possível descobrir o fluxo deste serviço.' });
            continue;
          }
        }
        aResolver.push({ s, codFluxo });
      }

      for (let i = 0; i < aResolver.length; i++) {
        const { s, codFluxo } = aResolver[i];
        try {
          const relatorio = await qaColetarRelatorio({
            nome: s.nome, codFluxo, codCatalogo: s.codCatalogo, clientId: c.id || c.valor, clientLabel: c.chave || String(c.valor),
          }, i + 1, aResolver.length);
          qaPilha.push(relatorio);
        } catch (e) {
          qaPilha.push({ svc: { nome: s.nome }, erro: e.message });
        }
      }
      hideOv();

      if (!qaPilha.length) return;
      const primeiroOk = qaPilha.findIndex(r => !r.erro);
      qaMostrarPilhaIdx(primeiroOk < 0 ? 0 : primeiroOk);
      $('modalQA').classList.add('on');
    }

function qaFormatarCondicoes(regras) {
      if (!regras || !regras.length) return '';
      const secoes = {};
      regras.forEach(rg => {
        const s = String(rg.condicao ?? 1);
        (secoes[s] = secoes[s] || []).push(`${rg.formularioCampo?.nome || rg.campo || '?'} = ${rg.formularioCampo?.descValor ?? rg.descValor ?? rg.valor}`);
      });
      const partes = Object.values(secoes).map(rs => rs.join(' E '));
      return partes.length > 1 ? partes.map(p => `(${p})`).join(' OU ') : (partes[0] || '');
    }

const QA_ORDEM = [
      ['acoes',           'Ações'],
      ['condicoes',       'Condições'],
      ['estruturas',      'Estruturas'],
      ['integracoes',     'Integrações'],
      ['campos',          'Campos'],
      ['direcionamento',  'Direcionamento'],
      ['copias',          'Cópias de campo'],
      ['obrigatoriedade', 'Obrigatoriedade'],
      ['ambos',           'Parâmetro bidirecional'],
    ];

const QA_ROTULOS = Object.fromEntries(QA_ORDEM);

const QA_PILARES = {
      copias:         { cod: 'estado',     label: 'Persistência de estado' },
      acoes:          { cod: 'roteamento', label: 'Roteamento (ações e condições)' },
      condicoes:      { cod: 'roteamento', label: 'Roteamento (ações e condições)' },
      direcionamento: { cod: 'roteamento', label: 'Roteamento (ações e condições)' },
      integracoes:    { cod: 'integracao', label: 'Integrações (contrato de API)' },
      campos:         { cod: 'dados',      label: 'Dicionário de dados' },
      estruturas:     { cod: 'dados',      label: 'Dicionário de dados' },
      obrigatoriedade:{ cod: 'dados',      label: 'Dicionário de dados' },
      ambos:          { cod: 'bidirecional', label: 'Parâmetros bidirecionais' },
    };

const QA_SEVERIDADE_RASTREIO = {
      critica:    { cls: 'critica', label: 'Crítica', tag: 'err', descricao: 'Compromete o funcionamento do serviço, podendo impedir sua execução ou causar perda grave de dados.' },
      alta:       { cls: 'alta', label: 'Alta', tag: 'div', descricao: 'Problema importante que afeta etapas, direcionamentos, integrações ou dados essenciais.' },
      media:      { cls: 'media', label: 'Média', tag: 'med', descricao: 'Inconsistência que pode gerar falhas em determinadas situações, mas não compromete todo o fluxo.' },
      baixa:      { cls: 'baixa', label: 'Baixa', tag: 'ok', descricao: 'Problema pontual, com pouco impacto operacional.' },
      informativa:{ cls: 'informativa', label: 'Informativa', tag: 'info', descricao: 'Observação, melhoria recomendada ou configuração que merece atenção, mas não representa necessariamente um erro.' },
    };
const qaSeveridade = a => QA_SEVERIDADE_RASTREIO[a.severidade === 'err' ? 'critica' : a.severidade === 'warn' ? 'alta' : a.severidade]
  || { cls: 'nao-informada', label: 'Não informada', tag: 'pend' };

function qaLinkarEtapas(mensagem, refsEtapas) {
      let out = esc(mensagem);
      (refsEtapas || []).forEach(r => {
        if (!r || !r.nome) return;
        const alvo    = '&quot;' + esc(r.nome) + '&quot;';
        const linkado = '&quot;<a href="#qa-et-' + r.codEtapa + '" class="qa-link">' + esc(r.nome) + '</a>&quot;';
        out = out.split(alvo).join(linkado);
      });
      return out;
    }

function htmlRelatorioQA(qa) {
      const { svc, etapas, achados, copias } = qa;

      // Uma cor por etapa de origem de cópia, para diferenciar visualmente na
      // coluna "Recebe cópia de" quando um campo recebe de etapas diferentes.
      const QA_ORIGEM_N_CORES = 6;
      const coresPorEtapaOrigem = {};
      (copias || []).forEach(c => {
        const chave = normTxt(c.etapaFonte);
        if (chave && !(chave in coresPorEtapaOrigem)) {
          coresPorEtapaOrigem[chave] = Object.keys(coresPorEtapaOrigem).length % QA_ORIGEM_N_CORES;
        }
      });

      let h = `<p style="font-size:.8rem;color:var(--text-3);margin-bottom:14px">
          Fluxo <span class="mono">${esc(String(svc.codFluxo))}</span> ·
          Gerado em ${new Date(qa.geradoEm).toLocaleString('pt-BR')} ·
          ${etapas.length} etapa(s)
        </p>`;

      h += htmlRevisaoIsis(qa);

      h += htmlRastreioFalhas(achados);

      h += htmlRegrasQA();

      h += htmlCamposIgnorados(etapas, qa.camposIgnorados || []);

      const nomePorEtapa = {};
      etapas.forEach(e => { nomePorEtapa[e.codEtapa] = e.nome; });

      const errosPorEtapa = {};
      const recomendacoesPorEtapa = {};
      achados.forEach(a => (a.etapas || []).forEach(r => {
        if (!r || r.codEtapa == null) return;
        const alvo = ['critica', 'alta'].includes(qaSeveridade(a).cls) ? errosPorEtapa : recomendacoesPorEtapa;
        alvo[r.codEtapa] = (alvo[r.codEtapa] || 0) + 1;
      }));

      h += '<h3 style="font-size:.9rem;margin:20px 0 8px">Etapas, formulários, integrações e ações</h3>';
      h += etapas.map(et => htmlEtapaQA(et, nomePorEtapa, errosPorEtapa[et.codEtapa] || 0, recomendacoesPorEtapa[et.codEtapa] || 0, copias, coresPorEtapaOrigem)).join('');

      return h;
    }

function htmlRegrasQA() {
      const sevTag = Object.fromEntries(Object.entries(QA_SEVERIDADE_RASTREIO)
        .map(([id, s]) => [id, `<span class="tag ${s.tag}">${s.label}</span>`]));
      const regras = [
        { pilar: 'Roteamento (ações e condições)', sev: 'critica', titulo: 'Etapa sem ação',
          desc: 'A etapa não tem nenhuma ação configurada — o fluxo não avança a partir dela.' },
        { pilar: 'Roteamento (ações e condições)', sev: 'alta', titulo: 'Ações ambíguas',
          desc: 'Duas ou mais ações com o mesmo nome levam a destinos diferentes e nenhuma delas tem condição — o ACTO não tem como decidir qual disparar.' },
        { pilar: 'Roteamento (ações e condições)', sev: 'alta', titulo: 'Etapa inalcançável',
          desc: 'Nenhuma ação de outra etapa aponta para a etapa (exceto a primeira) — ela pode ficar inalcançável no fluxo.' },
        { pilar: 'Dicionário de dados', sev: 'alta', titulo: 'Estrutura de acesso ausente',
          desc: 'A etapa está sem estrutura de Administração ou de Execução (só acusa quando a chave existe na resposta do ACTO e vem vazia).' },
        { pilar: 'Dicionário de dados', sev: 'media', titulo: 'Entrada de integração sem obrigatoriedade',
          desc: 'Um campo usado <b>só como entrada</b> de integração não é obrigatório em ACTO nem Portal e não tem preenchimento garantido — a integração pode falhar se o campo chegar vazio.' },
        { pilar: 'Parâmetros bidirecionais', sev: 'informativa', titulo: 'Parâmetro “ambos” (entrada e saída na mesma linha)',
          desc: 'Um mesmo parâmetro é entrada <b>e</b> saída na mesma linha. A configuração merece revisão, mas não prova erro nem execução.' },
        { pilar: 'Integrações (contrato de API)', sev: 'media', titulo: 'Integração sem entrada e/ou saída',
          desc: 'A integração não tem parâmetro de entrada, de saída, ou de ambos.' },
        { pilar: 'Persistência de estado', sev: 'informativa', titulo: 'Cópia de campo a investigar',
          desc: 'Um campo existe em etapas encadeadas sem cópia direta. Não é apontado quando o destino tem um textbox “ID” ou “ID do serviço” (que preenche o formulário), preenchimento automático ou saída de integração. Campos LBL_ são ignorados.' },
        { pilar: 'Dicionário de dados', sev: 'media', titulo: 'Campo com tipo inconsistente',
          desc: 'O mesmo campo aparece com tipos diferentes entre as etapas.' },
        { pilar: 'Dicionário de dados', sev: 'baixa', titulo: 'Campo com grafia inconsistente',
          desc: 'O mesmo campo aparece com grafias diferentes, sem diferença de tipo identificada.' },
      ];
      // Condições que desconsideram o achado de "entrada de integração sem
      // obrigatoriedade" — o campo chega preenchido por outra via.
      const supressoes = [
        'O campo é obrigatório em ACTO ou Portal.',
        'O campo tem autopreenchimento — combo “Preencher automaticamente o campo com” (tipoObterValor), valor inicial/padrão, ou critério de data “Igual a” (campos Data).',
        'O campo recebe cópia de campo de outra etapa (é destino de uma cópia configurada).',
        'O campo é saída de outra integração da mesma etapa (integração em cascata) — o valor é entregue por ela em runtime.',
        'O campo é entrada numa linha e saída em outra linha da mesma integração — a própria integração o produz como saída.',
      ];

      const ordemSev = { critica: 0, alta: 1, media: 2, baixa: 3, informativa: 4 };
      const linhas = regras.slice().sort((a, b) => ordemSev[a.sev] - ordemSev[b.sev]).map(r => `
        <tr>
          <td style="white-space:nowrap">${sevTag[r.sev]}</td>
          <td><b>${r.titulo}</b><div style="font-size:.76rem;color:var(--text-2);margin-top:2px">${r.desc}</div></td>
          <td style="font-size:.74rem;color:var(--text-3);white-space:nowrap">${esc(r.pilar)}</td>
        </tr>`).join('');

      return `<details class="qa-acc qa-top">
          <summary>Regras aplicadas na avaliação (definições de erros e falhas)</summary>
          <div class="qa-acc-body">
            <div style="display:grid;gap:8px;font-size:.76rem;color:var(--text-2);margin-bottom:10px">
              ${Object.entries(QA_SEVERIDADE_RASTREIO).map(([id, s]) => `<div>${sevTag[id]} ${esc(s.descricao)}</div>`).join('')}
            </div>
            <p style="font-size:.76rem;color:var(--text-2)">A severidade é uma indicação inicial baseada na configuração observada; confirme o impacto e a execução antes de concluir.</p>
            <div class="qa-tbl-wrap"><table class="qa-tbl">
              <tr><th style="width:90px">Severidade</th><th>Regra</th><th>Pilar</th></tr>
              ${linhas}
            </table></div>
            <p style="font-size:.8rem;font-weight:600;margin:14px 0 6px">Quando a “Entrada de integração sem obrigatoriedade” é desconsiderada</p>
            <ul style="font-size:.76rem;color:var(--text-2);margin:0 0 4px 18px;line-height:1.6">
              ${supressoes.map(s => `<li>${s}</li>`).join('')}
            </ul>
          </div>
        </details>`;
    }

function htmlRastreioFalhas(achados) {
      const linhas = achados.map(a => {
        const pilar = QA_PILARES[a.tipo] || { cod: 'outros', label: QA_ROTULOS[a.tipo] || a.tipo };
        const sev = qaSeveridade(a);
        return { id: a.id, pilar, sev, etapas: a.etapas || [], mensagem: a.mensagem, relacionados: a.relacionados || [], correcao: a.correcao || null,
          revisado: Boolean(a.isis && a.isis.veredito !== 'nao-verificado') };
      });
      if (!linhas.length) {
        return `<details class="qa-acc qa-top" id="qa-achados" open>
          <summary>Rastreio de falhas (bug tracking)</summary>
          <div class="qa-acc-body"><p style="font-size:.84rem;color:var(--success);margin:2px 0">Nenhum achado para rastrear — as checagens não encontraram problemas.</p></div>
        </details>`;
      }

      const nCriticas = linhas.filter(l => l.sev.cls === 'critica').length;
      const nAltas = linhas.filter(l => l.sev.cls === 'alta').length;
      const nMedias = linhas.filter(l => l.sev.cls === 'media').length;
      const nBaixas = linhas.filter(l => l.sev.cls === 'baixa').length;
      const nInformativas = linhas.filter(l => l.sev.cls === 'informativa').length;
      const pilaresUnicos = [...new Map(linhas.map(l => [l.pilar.cod, l.pilar])).values()];

      const linhaHtml = l => `<tr id="rastreio-${esc(l.id)}" data-sev="${l.sev.cls}" data-pilar="${l.pilar.cod}">
          <td class="mono">${esc(l.id)}</td>
          <td><span class="tag ${l.sev.tag}">${esc(l.sev.label)}</span></td>
          <td>${esc(l.pilar.label)}</td>
          <td>${l.etapas.length
            ? l.etapas.map(e => `<a href="#qa-et-${e.codEtapa}" class="qa-link">${esc(e.nome)}</a>`).join(', ')
            : '<span class="snap-vazio">—</span>'}</td>
          <td>${qaLinkarEtapas(l.mensagem, l.etapas)}${l.revisado ? ` <button type="button" class="qa-corrigir qa-so-tela" data-corrigir="${esc(l.id)}">Ísis errou?</button>` : ''}</td>
          <td>${l.relacionados.length
            ? l.relacionados.map(rid => `<a href="#rastreio-${esc(rid)}" class="qa-link mono">${esc(rid)}</a>`).join(' ')
            : '<span class="snap-vazio">—</span>'}</td>
        </tr>`;

      return `<details class="qa-acc qa-top" id="qa-achados" open>
        <summary>Rastreio de falhas (bug tracking)<span class="qa-acc-count">${linhas.length} achado(s)</span></summary>
        <div class="qa-acc-body">
        <div style="display:flex;gap:12px;flex-wrap:wrap;margin-bottom:10px">
          <div style="flex:1;min-width:100px;padding:8px 12px;border-radius:8px;background:var(--surface-2)">
            <div style="font-size:.68rem;color:var(--text-3)">Total</div>
            <div style="font-size:1.1rem;font-weight:700">${linhas.length}</div>
          </div>
          <div style="flex:1;min-width:100px;padding:8px 12px;border-radius:8px;background:${nCriticas ? 'var(--danger-bg)' : 'var(--success-bg)'}">
            <div style="font-size:.68rem;color:var(--text-3)">Críticas</div>
            <div style="font-size:1.1rem;font-weight:700;color:${nCriticas ? 'var(--danger)' : 'var(--success)'}">${nCriticas}</div>
          </div>
          <div style="flex:1;min-width:100px;padding:8px 12px;border-radius:8px;background:${nAltas ? 'var(--warn-bg)' : 'var(--success-bg)'}">
            <div style="font-size:.68rem;color:var(--text-3)">Altas</div>
            <div style="font-size:1.1rem;font-weight:700;color:${nAltas ? 'var(--warn)' : 'var(--success)'}">${nAltas}</div>
          </div>
          <div style="flex:1;min-width:100px;padding:8px 12px;border-radius:8px;background:${nMedias ? 'var(--media-bg)' : 'var(--success-bg)'}">
            <div style="font-size:.68rem;color:var(--text-3)">Médias</div>
            <div style="font-size:1.1rem;font-weight:700;color:${nMedias ? 'var(--media)' : 'var(--success)'}">${nMedias}</div>
          </div>
          <div style="flex:1;min-width:100px;padding:8px 12px;border-radius:8px;background:var(--surface-2)">
            <div style="font-size:.68rem;color:var(--text-3)">Baixas</div>
            <div style="font-size:1.1rem;font-weight:700">${nBaixas}</div>
          </div>
          <div style="flex:1;min-width:100px;padding:8px 12px;border-radius:8px;background:var(--surface-2)">
            <div style="font-size:.68rem;color:var(--text-3)">Informativas</div>
            <div style="font-size:1.1rem;font-weight:700">${nInformativas}</div>
          </div>
        </div>
        <div class="qa-so-tela" style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:8px">
          <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button class="qa-rastreio-chip on" data-sev="" onclick="qaFiltrarRastreioSev(this)">Todas</button>
            <button class="qa-rastreio-chip" data-sev="critica" onclick="qaFiltrarRastreioSev(this)">Crítica</button>
            <button class="qa-rastreio-chip" data-sev="alta" onclick="qaFiltrarRastreioSev(this)">Alta</button>
            <button class="qa-rastreio-chip" data-sev="media" onclick="qaFiltrarRastreioSev(this)">Média</button>
            <button class="qa-rastreio-chip" data-sev="baixa" onclick="qaFiltrarRastreioSev(this)">Baixa</button>
            <button class="qa-rastreio-chip" data-sev="informativa" onclick="qaFiltrarRastreioSev(this)">Informativa</button>
          </div>
          <select onchange="qaRastreioAplicarFiltros()" style="font-size:.78rem;padding:5px 8px;border-radius:6px;border:1px solid var(--border)">
            <option value="">Todos os pilares</option>
            ${pilaresUnicos.map(p => `<option value="${esc(p.cod)}">${esc(p.label)}</option>`).join('')}
          </select>
          <input type="text" placeholder="Buscar campo, etapa, descrição..." oninput="qaRastreioAplicarFiltros()"
            style="flex:1;min-width:160px;padding:5px 10px;font-size:.78rem;border:1px solid var(--border);border-radius:6px">
        </div>
        <div class="qa-so-tela" style="display:flex;gap:10px;align-items:center;flex-wrap:wrap;margin-bottom:6px">
          <p style="font-size:.72rem;color:var(--text-3);margin:0">
            <span id="qaRastreioContagem">${linhas.length}</span> de ${linhas.length} achados exibidos</p>
        </div>
        <div class="qa-tbl-wrap"><table class="qa-tbl" id="qaRastreioTbl">
          <tr><th>ID</th><th>Severidade</th><th>Pilar</th><th>Etapas</th><th>Descrição técnica</th><th>Relacionados</th></tr>
          ${linhas.map(linhaHtml).join('')}
        </table></div>
        </div>
      </details>`;
    }

function zipCrc32(bytes) {
      let crc = 0xFFFFFFFF;
      for (let i = 0; i < bytes.length; i++) {
        crc ^= bytes[i];
        for (let j = 0; j < 8; j++) crc = (crc >>> 1) ^ (0xEDB88320 & -(crc & 1));
      }
      return (crc ^ 0xFFFFFFFF) >>> 0;
    }

function criarZipSemCompressao(arquivos) {
      const enc = new TextEncoder();
      const agora = new Date();
      const time = ((agora.getHours() & 0x1F) << 11) | ((agora.getMinutes() & 0x3F) << 5) | ((agora.getSeconds() >> 1) & 0x1F);
      const date = (((agora.getFullYear() - 1980) & 0x7F) << 9) | (((agora.getMonth() + 1) & 0xF) << 5) | (agora.getDate() & 0x1F);

      const partes = [];
      const centrais = [];
      let offset = 0;

      arquivos.forEach(({ nome, conteudo }) => {
        const nomeBytes = enc.encode(nome);
        // conteudo pode ser texto (XML dos .xlsx) ou binário puro (bytes do .pdf) —
        // string vira UTF-8 via TextEncoder, o resto é usado como já são bytes.
        const dadoBytes = typeof conteudo === 'string' ? enc.encode(conteudo)
          : (conteudo instanceof Uint8Array ? conteudo : new Uint8Array(conteudo));
        const crc = zipCrc32(dadoBytes);
        const tam = dadoBytes.length;

        const local = new Uint8Array(30 + nomeBytes.length);
        const dv = new DataView(local.buffer);
        dv.setUint32(0, 0x04034b50, true);
        dv.setUint16(4, 20, true);
        dv.setUint16(6, 0, true);
        dv.setUint16(8, 0, true);          // método 0 = sem compressão
        dv.setUint16(10, time, true);
        dv.setUint16(12, date, true);
        dv.setUint32(14, crc, true);
        dv.setUint32(18, tam, true);
        dv.setUint32(22, tam, true);
        dv.setUint16(26, nomeBytes.length, true);
        dv.setUint16(28, 0, true);
        local.set(nomeBytes, 30);
        partes.push(local, dadoBytes);

        const central = new Uint8Array(46 + nomeBytes.length);
        const dvc = new DataView(central.buffer);
        dvc.setUint32(0, 0x02014b50, true);
        dvc.setUint16(4, 20, true);
        dvc.setUint16(6, 20, true);
        dvc.setUint16(8, 0, true);
        dvc.setUint16(10, 0, true);
        dvc.setUint16(12, time, true);
        dvc.setUint16(14, date, true);
        dvc.setUint32(16, crc, true);
        dvc.setUint32(20, tam, true);
        dvc.setUint32(24, tam, true);
        dvc.setUint16(28, nomeBytes.length, true);
        dvc.setUint32(42, offset, true);
        central.set(nomeBytes, 46);
        centrais.push(central);

        offset += local.length + dadoBytes.length;
      });

      const centralOffset = offset;
      const centralSize = centrais.reduce((s, c) => s + c.length, 0);
      const end = new Uint8Array(22);
      const dve = new DataView(end.buffer);
      dve.setUint32(0, 0x06054b50, true);
      dve.setUint16(8, arquivos.length, true);
      dve.setUint16(10, arquivos.length, true);
      dve.setUint32(12, centralSize, true);
      dve.setUint32(16, centralOffset, true);

      return new Blob([...partes, ...centrais, end], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    }

function gerarPlanilhaRastreioXml(relatorio) {
      const achados = relatorio.achados || [];
      const txt = (ref, valor, style) => `<c r="${ref}"${style ? ` s="${style}"` : ''} t="inlineStr"><is><t>${esc(valor)}</t></is></c>`;

      if (!achados.length) {
        return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <sheetData><row r="1">${txt('A1', 'Nenhum achado para rastrear — as 8 checagens não encontraram problemas.', 1)}</row></sheetData>
</worksheet>`;
      }

      const linhas = achados.map(a => {
        const pilar = QA_PILARES[a.tipo] || { label: QA_ROTULOS[a.tipo] || a.tipo };
        const sev = qaSeveridade(a);
        return {
          id: a.id, severidade: sev.label, pilar: pilar.label,
          etapas: (a.etapas || []).map(e => e.nome).join(', '),
          descricao: a.mensagem,
          relacionados: (a.relacionados || []).join(', '),
        };
      });

      const PRIMEIRA_LINHA = 8;
      const ultimaLinha = PRIMEIRA_LINHA + linhas.length - 1;
      const faixaStatus = `H${PRIMEIRA_LINHA}:H${ultimaLinha}`;
      const colunas = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I'];

      const qtdStatus = (ref, status) => `<c r="${ref}"><f>COUNTIF(${faixaStatus},"${status}")</f></c>`;
      const pctStatus = (ref, status) => `<c r="${ref}" s="2"><f>COUNTIF(${faixaStatus},"${status}")/COUNTA(${faixaStatus})</f></c>`;

      const linhasResumo = [['Em Aberto', 2], ['Corrigido', 3], ['Contorno', 4], ['N/A', 5]]
        .map(([status, l]) => `<row r="${l}">${txt('A' + l, status)}${qtdStatus('B' + l, status)}${pctStatus('C' + l, status)}</row>`)
        .join('');

      const cabecalho = ['ID', 'Severidade', 'Pilar', 'Etapas', 'Descrição técnica', 'Relacionados', 'Responsável', 'Status do apontamento', 'Observações'];
      const linhaCabecalho = `<row r="7">${cabecalho.map((c, i) => txt(colunas[i] + '7', c, 1)).join('')}</row>`;

      const linhasDados = linhas.map((l, i) => {
        const r = PRIMEIRA_LINHA + i;
        const valores = [l.id, l.severidade, l.pilar, l.etapas, l.descricao, l.relacionados, '', 'Em Aberto', ''];
        // coluna E (Descrição técnica) usa o estilo 3: quebra de linha automática
        return `<row r="${r}">${colunas.map((c, ci) => txt(c + r, valores[ci], ci === 4 ? 3 : undefined)).join('')}</row>`;
      }).join('');

      return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <cols>
    <col min="1" max="1" width="10" customWidth="1"/>
    <col min="2" max="2" width="12" customWidth="1"/>
    <col min="3" max="3" width="24" customWidth="1"/>
    <col min="4" max="4" width="30" customWidth="1"/>
    <col min="5" max="5" width="60" customWidth="1"/>
    <col min="6" max="6" width="16" customWidth="1"/>
    <col min="7" max="7" width="16" customWidth="1"/>
    <col min="8" max="8" width="20" customWidth="1"/>
    <col min="9" max="9" width="30" customWidth="1"/>
  </cols>
  <sheetData>
    <row r="1">${txt('A1', 'Resumo por status do apontamento', 1)}</row>
${linhasResumo}
${linhaCabecalho}
${linhasDados}
  </sheetData>
  <dataValidations count="1">
    <dataValidation type="list" allowBlank="1" showInputMessage="1" showErrorMessage="1" sqref="${faixaStatus}">
      <formula1>"Em Aberto,Corrigido,Contorno,N/A"</formula1>
    </dataValidation>
  </dataValidations>
</worksheet>`;
    }

function nomeArquivoServico(nome) {
      return String(nome || 'servico').replace(/[^\w-]+/g, '_').slice(0, 60);
    }

function construirXlsxRelatorio(relatorio) {
      const sheetXml = gerarPlanilhaRastreioXml(relatorio);
      const contentTypes = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">
  <Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/>
  <Default Extension="xml" ContentType="application/xml"/>
  <Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/>
  <Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/>
  <Override PartName="/xl/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.styles+xml"/>
</Types>`;

      const relsRaiz = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/>
</Relationships>`;

      const relsWorkbook = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">
  <Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/>
  <Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>
</Relationships>`;

      const nomeAba = String(relatorio.svc.nome || 'Serviço').replace(/[\\/?*[\]:]/g, ' ').trim().slice(0, 31);
      const workbookXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"
  xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships">
  <sheets><sheet name="${esc(nomeAba)}" sheetId="1" r:id="rId1"/></sheets>
</workbook>`;

      const stylesXml = `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>
<styleSheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">
  <fonts count="2"><font><sz val="11"/><name val="Calibri"/></font><font><b/><sz val="11"/><name val="Calibri"/></font></fonts>
  <fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="gray125"/></fill></fills>
  <borders count="1"><border><left/><right/><top/><bottom/><diagonal/></border></borders>
  <cellStyleXfs count="1"><xf numFmtId="0" fontId="0" fillId="0" borderId="0"/></cellStyleXfs>
  <cellXfs count="4">
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0"/>
    <xf numFmtId="0" fontId="1" fillId="0" borderId="0" xfId="0" applyFont="1"/>
    <xf numFmtId="9" fontId="0" fillId="0" borderId="0" xfId="0" applyNumberFormat="1"/>
    <xf numFmtId="0" fontId="0" fillId="0" borderId="0" xfId="0" applyAlignment="1"><alignment wrapText="1" vertical="top"/></xf>
  </cellXfs>
</styleSheet>`;

      return criarZipSemCompressao([
        { nome: '[Content_Types].xml', conteudo: contentTypes },
        { nome: '_rels/.rels', conteudo: relsRaiz },
        { nome: 'xl/workbook.xml', conteudo: workbookXml },
        { nome: 'xl/_rels/workbook.xml.rels', conteudo: relsWorkbook },
        { nome: 'xl/styles.xml', conteudo: stylesXml },
        { nome: 'xl/worksheets/sheet1.xml', conteudo: sheetXml },
      ]);
    }

function gerarPdfRelatorio(relatorio) {
      const { jsPDF } = window.jspdf;
      const doc = new jsPDF({ unit: 'pt', format: 'a4', orientation: 'landscape' });
      const M = 40;
      const LARGURA_PAGINA = doc.internal.pageSize.getWidth();
      const ALTURA_PAGINA = doc.internal.pageSize.getHeight();
      // rodapé ocupa a faixa final da página — conteúdo e tabelas param antes
      const LIMITE_Y = ALTURA_PAGINA - 46;
      const MARGENS_TABELA = { left: M, right: M, top: 50, bottom: 46 };
      let y = 50;

      const garantirEspaco = necessario => {
        if (y + necessario > LIMITE_Y) { doc.addPage(); y = 50; }
      };

      const totaisSeveridade = Object.fromEntries(Object.keys(QA_SEVERIDADE_RASTREIO)
        .map(id => [id, relatorio.achados.filter(a => qaSeveridade(a).cls === id).length]));

      // Entradas do sumário: { titulo, nivel, pagina }. A página 2 fica
      // reservada e é preenchida ao final, quando as páginas já são conhecidas.
      const sumario = [];

      // Cores das origens de cópia de campo — mesma paleta e mesma ordem de
      // atribuição das pílulas da tela (.tag.origem-0..5): uma cor por etapa
      // de origem, na ordem em que aparecem nas cópias.
      const QA_PDF_CORES_ORIGEM = [
        [124, 58, 237], [13, 148, 136], [194, 98, 15],
        [190, 24, 93], [67, 56, 202], [14, 116, 144],
      ];
      const corPorEtapaOrigem = {};
      (relatorio.copias || []).forEach(c => {
        const chave = normTxt(c.etapaFonte);
        if (chave && !(chave in corPorEtapaOrigem)) {
          corPorEtapaOrigem[chave] = Object.keys(corPorEtapaOrigem).length % QA_PDF_CORES_ORIGEM.length;
        }
      });

      // ── Folha de rosto (página 1) ────────────────────────────────────
      const centro = LARGURA_PAGINA / 2;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(130);
      // O ambiente vai na capa: o PDF sai da tela e é lido dias depois, quando
      // nada mais diz de qual prefeitura ele veio — e as telas são idênticas.
      doc.text('ACTO AI — Auditoria' + (activeEnvKey === 'acto' ? '' : ' · ' + envCfg().label),
        centro, 80, { align: 'center' });
      doc.setDrawColor(26, 79, 168); doc.setLineWidth(2);
      doc.line(centro - 90, 96, centro + 90, 96);

      doc.setFont('helvetica', 'bold'); doc.setFontSize(26); doc.setTextColor(20);
      doc.text('Relatório de QA do Fluxo', centro, 190, { align: 'center' });

      doc.setFontSize(17); doc.setTextColor(26, 79, 168);
      const nomeLinhas = doc.splitTextToSize(relatorio.svc.nome, LARGURA_PAGINA - 240);
      doc.text(nomeLinhas, centro, 228, { align: 'center' });

      let yCapa = 228 + nomeLinhas.length * 20 + 26;
      doc.setFont('helvetica', 'normal'); doc.setFontSize(11); doc.setTextColor(90);
      doc.text(`Fluxo ${String(relatorio.svc.codFluxo)}  ·  ${relatorio.etapas.length} etapa(s)`, centro, yCapa, { align: 'center' });
      yCapa += 18;
      doc.text(`Críticas: ${totaisSeveridade.critica}  ·  Altas: ${totaisSeveridade.alta}  ·  Médias: ${totaisSeveridade.media}  ·  Baixas: ${totaisSeveridade.baixa}  ·  Informativas: ${totaisSeveridade.informativa}  ·  Achados: ${relatorio.achados.length}`, centro, yCapa, { align: 'center' });
      yCapa += 18;
      doc.text(`Gerado em ${new Date(relatorio.geradoEm).toLocaleString('pt-BR')}`, centro, yCapa, { align: 'center' });
      if (relatorio.isis) {
        yCapa += 18;
        const incompleta = relatorio.isis.erro || relatorio.isis.etapas?.some(e => e.naoVerificados || e.falhas?.length);
        doc.text(incompleta ? 'Revisão da Ísis incompleta' : 'Resultado oficial revisado pela Ísis, etapa por etapa', centro, yCapa, { align: 'center' });
        if (relatorio.isis.manuais?.nomes?.length) {
          yCapa += 18;
          doc.text('Referência: manuais ACTO da equipe', centro, yCapa, { align: 'center' });
        }
      }

      doc.setFontSize(8.5); doc.setTextColor(150);
      doc.text('ACTO AI — Sistema de Implantação e Gestão Automatizada', centro, ALTURA_PAGINA - 40, { align: 'center' });
      doc.setTextColor(20);

      // ── Página 2: reservada para o sumário (preenchida ao final) ─────
      doc.addPage();

      // ── Seção 1 — Rastreio de falhas (sempre em página nova) ─────────
      doc.addPage(); y = 50;
      sumario.push({ titulo: '1. Rastreio de falhas', nivel: 0, pagina: doc.internal.getNumberOfPages() });
      doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
      doc.text('1. Rastreio de falhas', M, y);
      y += 10;

      if (!relatorio.achados.length) {
        doc.setFont('helvetica', 'normal'); doc.setFontSize(9.5); doc.setTextColor(45, 122, 45);
        doc.text('Nenhum achado — as 8 checagens não encontraram problemas.', M, y + 10);
        doc.setTextColor(20);
        y += 26;
      } else {
        const linhasRastreio = relatorio.achados.map(a => {
          const pilar = QA_PILARES[a.tipo] || { label: QA_ROTULOS[a.tipo] || a.tipo };
          const sev = qaSeveridade(a);
          return [
            a.id, sev.label, pilar.label,
            (a.etapas || []).map(e => e.nome).join(', '),
            a.mensagem,
            (a.relacionados || []).join(', '),
          ];
        });
        doc.autoTable({
          startY: y + 6, margin: MARGENS_TABELA,
          head: [['ID', 'Severidade', 'Pilar', 'Etapas', 'Descrição técnica', 'Relacionados']],
          body: linhasRastreio,
          styles: { fontSize: 7.5, cellPadding: 3, overflow: 'linebreak', valign: 'top' },
          headStyles: { fillColor: [26, 27, 34], textColor: 255, fontSize: 7.5 },
          // larguras dimensionadas para a página paisagem: cabeçalho nunca quebra
          columnStyles: { 0: { cellWidth: 42 }, 1: { cellWidth: 58 }, 2: { cellWidth: 100 }, 3: { cellWidth: 110 }, 5: { cellWidth: 68 } },
          didParseCell: d => {
            if (d.section === 'body' && d.column.index === 1) {
              d.cell.styles.textColor = d.cell.raw === 'Crítica' ? [163, 39, 31]
                : d.cell.raw === 'Alta' ? [154, 86, 16]
                : d.cell.raw === 'Média' ? [47, 111, 176]
                : d.cell.raw === 'Baixa' ? [45, 122, 45] : [70, 90, 110];
              d.cell.styles.fontStyle = 'bold';
            }
          },
        });
        y = doc.lastAutoTable.finalY + 20;
      }

      // ── Seção 2 — Etapas (cada etapa começa em página nova) ──────────
      const nomePorEtapa = {};
      relatorio.etapas.forEach(e => { nomePorEtapa[e.codEtapa] = e.nome; });

      relatorio.etapas.forEach((et, idxEt) => {
        doc.addPage(); y = 50;
        const paginaEtapa = doc.internal.getNumberOfPages();
        if (idxEt === 0) {
          sumario.push({ titulo: '2. Etapas, formulários, integrações e ações', nivel: 0, pagina: paginaEtapa });
          doc.setFont('helvetica', 'bold'); doc.setFontSize(14);
          doc.text('2. Etapas, formulários, integrações e ações', M, y);
          y += 22;
        }
        sumario.push({ titulo: `2.${idxEt + 1}  ${et.nome}`, nivel: 1, pagina: paginaEtapa });
        doc.setFont('helvetica', 'bold'); doc.setFontSize(12);
        doc.text(`2.${idxEt + 1}  ${et.nome}  (etapa ${et.sequencia})`, M, y);
        y += 14;
        doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(120);
        doc.text(`Formulário: ${et.nomeFormulario || 'sem formulário'}${et.codFormulario ? ' #' + et.codFormulario : ''}`, M, y);
        doc.setTextColor(20);
        y += 12;

        // Estruturas de acesso e alertas/eventos: rótulo colorido por tipo
        // (mesmas cores dos chips em tela), texto com quebra automática dentro
        // da margem e cada linha mantida inteira na quebra de página.
        const infoEstrutura = info => !info.encontrada ? 'não verificável' : (info.vazia ? 'nenhuma' : info.nomes.join(', '));
        const linhaRotulada = (rotulo, texto, cor) => {
          doc.setFont('helvetica', 'bold'); doc.setFontSize(7.5);
          const rotTxt = rotulo + ': ';
          const rotW = doc.getTextWidth(rotTxt);
          doc.setFont('helvetica', 'normal');
          const linhas = doc.splitTextToSize(String(texto || ''), LARGURA_PAGINA - 2 * M - rotW - 4);
          garantirEspaco(linhas.length * 9.5 + 2);
          doc.setFont('helvetica', 'bold'); doc.setTextColor(cor[0], cor[1], cor[2]);
          doc.text(rotTxt, M, y);
          doc.setFont('helvetica', 'normal'); doc.setTextColor(75);
          doc.text(linhas, M + rotW + 2, y);
          y += linhas.length * 9.5 + 2;
        };
        linhaRotulada('Administração', infoEstrutura(et.estruturaAdm), [26, 79, 168]);
        linhaRotulada('Execução', infoEstrutura(et.estruturaExe), [45, 122, 45]);
        linhaRotulada('Acompanhamento', infoEstrutura(et.estruturaCon), [183, 121, 31]);
        linhaRotulada('Alertas cadastrados', et.alertas.length ? et.alertas.join(', ') : 'nenhum(a)', [90, 90, 90]);
        linhaRotulada('Eventos', et.eventos.length ? et.eventos.join(', ') : 'nenhum(a)', [90, 90, 90]);
        doc.setTextColor(20);
        y += 6;

        // Dicionário de dados
        if (et.campos.length) {
          garantirEspaco(20);
          doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
          doc.text(`Dicionário de dados (${et.campos.length})`, M, y);
          const origensPorLinha = [];
          const linhasCampos = et.campos.map(c => {
            const ob = qaObrigatorio(c);
            const obTxt = (ob.acto || ob.portal)
              ? [ob.acto && 'ACTO', ob.portal && 'Portal'].filter(Boolean).join(', ')
              : (qaTemPreenchimentoAutomatico(c) ? 'valor automático' : 'não');
            const origens = qaOrigensCopia(et.nome, c.nome, relatorio.copias)
              .map(o => ({ texto: `${o.etapaFonte} · ${o.nomeFonte}`, cor: corPorEtapaOrigem[normTxt(o.etapaFonte)] || 0 }));
            origensPorLinha.push(origens);
            return [String(c.codFormularioCampo ?? ''), c.nome, c.legenda || c.legendaPortal || '', c.tipo || qaTipoCampo(c.codCampo), obTxt, origens.map(o => o.texto).join('\n')];
          });
          const LARG_COL_ORIGEM = 130;
          doc.autoTable({
            startY: y + 6, margin: MARGENS_TABELA,
            head: [['ID', 'Campo', 'Legenda', 'Tipo', 'Obrigatório', 'Recebe cópia de']],
            body: linhasCampos,
            styles: { fontSize: 7, cellPadding: 2.5, overflow: 'linebreak', valign: 'top' },
            headStyles: { fillColor: [232, 238, 248], textColor: [26, 79, 168], fontSize: 7 },
            // larguras para a página paisagem: cabeçalho ("Obrigatório" etc.) em uma linha
            columnStyles: { 0: { cellWidth: 36 }, 3: { cellWidth: 60 }, 4: { cellWidth: 64 }, 5: { cellWidth: LARG_COL_ORIGEM } },
            // "Recebe cópia de" colorido por etapa de origem, como as pílulas em
            // tela: cada origem vira uma linha da célula, quebrada na largura da
            // coluna, e é desenhada manualmente na cor da sua etapa.
            didParseCell: d => {
              if (d.section !== 'body' || d.column.index !== 5) return;
              const meta = origensPorLinha[d.row.index];
              if (!meta || !meta.length) return;
              doc.setFontSize(7);
              const linhas = [], cores = [];
              meta.forEach(o => doc.splitTextToSize(o.texto, LARG_COL_ORIGEM - 6)
                .forEach(l => { linhas.push(l); cores.push(o.cor); }));
              d.cell.text = linhas;
              d.cell._coresOrigem = cores;
            },
            willDrawCell: d => {
              if (d.section === 'body' && d.column.index === 5 && d.cell._coresOrigem) {
                d.cell._linhasOrigem = d.cell.text;
                d.cell.text = [];
              }
            },
            didDrawCell: d => {
              if (d.section !== 'body' || d.column.index !== 5 || !d.cell._coresOrigem) return;
              doc.setFont('helvetica', 'normal'); doc.setFontSize(7);
              let ty = d.cell.y + 2.5 + 6;
              (d.cell._linhasOrigem || []).forEach((linha, i) => {
                const cor = QA_PDF_CORES_ORIGEM[(d.cell._coresOrigem[i] || 0) % QA_PDF_CORES_ORIGEM.length];
                doc.setTextColor(cor[0], cor[1], cor[2]);
                doc.text(linha, d.cell.x + 2.5, ty);
                ty += 7 * 1.15;
              });
              doc.setTextColor(20);
            },
          });
          y = doc.lastAutoTable.finalY + 14;
        } else {
          garantirEspaco(12);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(140);
          doc.text('Formulário sem campos.', M, y);
          doc.setTextColor(20);
          y += 14;
        }

        // Dicionário de integração
        const nomesIntegracoes = Object.keys(et.integracoes);
        garantirEspaco(20);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
        doc.text(`Dicionário de integração (${nomesIntegracoes.length})`, M, y);
        y += 10;
        if (nomesIntegracoes.length) {
          nomesIntegracoes.forEach(nomeInt => {
            const ig = et.integracoes[nomeInt];
            const temEntrada = ig.parametros.some(p => p.entrada);
            const temSaida = ig.parametros.some(p => p.saida);
            garantirEspaco(16);
            doc.setFont('helvetica', 'bold'); doc.setFontSize(8.5);
            doc.text(`${nomeInt}${!temEntrada ? ' [sem entrada]' : ''}${!temSaida ? ' [sem saída]' : ''}`, M, y);
            y += 4;
            if (ig.parametros.length) {
              const linhasParam = qaOrdenarParametros(ig.parametros).map(p => {
                const dir = qaDirecaoParam(p.entrada, p.saida);
                const destino = p.campo ? (p.campo + (p.campoNome && p.campoNome !== p.campo ? ` (${p.campoNome})` : '')) : (p.valorFixo ? `valor fixo: ${p.valorFixo}` : '—');
                return [p.parametro || '—', destino, dir];
              });
              doc.autoTable({
                startY: y + 4, margin: MARGENS_TABELA,
                head: [['Origem (campo no JSON)', 'Destino (campo no formulário)', 'Direção']],
                body: linhasParam,
                styles: { fontSize: 7, cellPadding: 2.5, overflow: 'linebreak' },
                headStyles: { fillColor: [255, 248, 230], textColor: [183, 121, 31], fontSize: 7 },
                columnStyles: { 2: { cellWidth: 52 } },
              });
              y = doc.lastAutoTable.finalY + 10;
            } else {
              garantirEspaco(10);
              doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(140);
              doc.text('sem parâmetros mapeados', M, y);
              doc.setTextColor(20);
              y += 12;
            }
          });
        } else {
          garantirEspaco(12);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(140);
          doc.text('Nenhuma integração.', M, y);
          doc.setTextColor(20);
          y += 14;
        }

        // Ações
        garantirEspaco(20);
        doc.setFont('helvetica', 'bold'); doc.setFontSize(9.5);
        doc.text(`Ações (${et.acoes.length})`, M, y);
        if (et.acoes.length) {
          const linhasAcoes = et.acoes.map(a => {
            const destinoTxt = a.etapaSeguinteFim ? 'fim do fluxo' : (a.destinos.length ? a.destinos.map(d => nomePorEtapa[d] || ('etapa ' + d)).join(', ') : '—');
            return [a.nome, destinoTxt, a.regras.length ? qaFormatarCondicoes(a.regras) : 'sem condição'];
          });
          doc.autoTable({
            startY: y + 6, margin: MARGENS_TABELA,
            head: [['Ação', 'Destino', 'Condição']],
            body: linhasAcoes,
            styles: { fontSize: 7, cellPadding: 2.5, overflow: 'linebreak' },
            headStyles: { fillColor: [240, 247, 240], textColor: [45, 122, 45], fontSize: 7 },
          });
          y = doc.lastAutoTable.finalY + 18;
        } else {
          garantirEspaco(12);
          doc.setFont('helvetica', 'normal'); doc.setFontSize(8); doc.setTextColor(140);
          doc.text('Nenhuma ação configurada.', M, y);
          doc.setTextColor(20);
          y += 18;
        }
      });

      // ── Sumário (preenche a página 2, reservada no início) ───────────
      doc.setPage(2);
      doc.setFont('helvetica', 'bold'); doc.setFontSize(16); doc.setTextColor(20);
      doc.text('Sumário', M, 56);
      doc.setDrawColor(26, 79, 168); doc.setLineWidth(1.5);
      doc.line(M, 64, M + 70, 64);

      // duas colunas — fluxos com muitas etapas continuam cabendo na página
      const ESPACO_COLUNAS = 40;
      const larguraColuna = (LARGURA_PAGINA - 2 * M - ESPACO_COLUNAS) / 2;
      let sx = M, sy = 92, transbordou = false;
      sumario.forEach(item => {
        if (transbordou) return;
        if (sy > LIMITE_Y) {
          if (sx === M) { sx = M + larguraColuna + ESPACO_COLUNAS; sy = 92; }
          else { transbordou = true; return; }
        }
        const recuo = item.nivel * 16;
        doc.setFont('helvetica', item.nivel ? 'normal' : 'bold');
        doc.setFontSize(item.nivel ? 9.5 : 10.5);
        doc.setTextColor(item.nivel ? 70 : 20);
        const pagTxt = String(item.pagina);
        const tituloCurto = doc.splitTextToSize(item.titulo, larguraColuna - recuo - doc.getTextWidth(pagTxt) - 18)[0];
        doc.text(tituloCurto, sx + recuo, sy);
        doc.text(pagTxt, sx + larguraColuna, sy, { align: 'right' });
        const inicioPonteado = sx + recuo + doc.getTextWidth(tituloCurto) + 6;
        const fimPonteado = sx + larguraColuna - doc.getTextWidth(pagTxt) - 8;
        if (fimPonteado > inicioPonteado) {
          doc.setLineDashPattern([1, 2], 0); doc.setDrawColor(175); doc.setLineWidth(.6);
          doc.line(inicioPonteado, sy - 2.5, fimPonteado, sy - 2.5);
          doc.setLineDashPattern([], 0);
        }
        // a linha inteira do sumário (título + pontilhado + nº) é clicável e
        // leva à página da seção
        doc.link(sx + recuo, sy - 9, larguraColuna - recuo, 12, { pageNumber: item.pagina });
        sy += item.nivel ? 16 : 20;
      });
      if (transbordou) {
        doc.setFont('helvetica', 'italic'); doc.setFontSize(8.5); doc.setTextColor(140);
        doc.text('… demais etapas seguem na ordem do relatório.', M, LIMITE_Y + 14);
      }
      doc.setTextColor(20);

      // ── Rodapé com numeração (todas as páginas, exceto a capa) ───────
      const totalPaginas = doc.internal.getNumberOfPages();
      for (let p = 2; p <= totalPaginas; p++) {
        doc.setPage(p);
        doc.setFont('helvetica', 'normal'); doc.setFontSize(7.5); doc.setTextColor(150);
        doc.text(`QA do fluxo — ${relatorio.svc.nome}`, M, ALTURA_PAGINA - 22);
        doc.text(`Página ${p} de ${totalPaginas}`, LARGURA_PAGINA - M, ALTURA_PAGINA - 22, { align: 'right' });
      }
      doc.setTextColor(20);

      return doc.output('arraybuffer');
    }

async function baixarRelatorios() {
      if (!qaPilha.length) return;
      const relatoriosOk = qaPilha.filter(r => !r.erro);
      if (!relatoriosOk.length) { alert('Não há relatórios gerados com sucesso para baixar.'); return; }

      const arquivosZip = [];
      for (let i = 0; i < relatoriosOk.length; i++) {
        const r = relatoriosOk[i];
        // Prefixo numérico evita colisão de nome de arquivo quando dois serviços
        // empilhados têm nomes iguais/parecidos (ou o mesmo nome sanitizado).
        const nomeBase = `${String(i + 1).padStart(2, '0')}_${nomeArquivoServico(r.svc.nome)}`;
        const xlsxBlob = construirXlsxRelatorio(r);
        arquivosZip.push({ nome: `${nomeBase}.xlsx`, conteudo: new Uint8Array(await xlsxBlob.arrayBuffer()) });
        arquivosZip.push({ nome: `${nomeBase}.pdf`, conteudo: new Uint8Array(gerarPdfRelatorio(r)) });
      }

      const zipFinal = criarZipSemCompressao(arquivosZip);
      const dataArq = new Date().toISOString().slice(0, 10);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(zipFinal);
      a.download = `relatorios_qa_${dataArq}.zip`;
      a.click();
      URL.revokeObjectURL(a.href);
    }

async function qaReauditar() {
      if (!qaAtual || !qaAtual.svc) { alert('Nenhum relatório aberto para reauditar.'); return; }
      const svc = qaAtual.svc;
      if (!svc.codFluxo) { alert('Este relatório não guarda o fluxo (foi carregado de um JSON sem codFluxo) — não é possível reauditar ao vivo.'); return; }
      const idx = qaPilhaIdx;
      try {
        const novo = await qaColetarRelatorio(svc, 1, 1);
        qaPilha[idx] = novo;
        qaMostrarPilhaIdx(idx);
      } catch (e) {
        alert('Falha ao reauditar: ' + e.message);
      } finally {
        hideOv();
      }
    }

function qaSalvarJson() {
      if (!qaPilha.length) { alert('Nada para salvar.'); return; }
      const dump = { tipo: 'siga-qa', versao: 1, geradoEm: new Date().toISOString(), relatorios: qaPilha };
      const base = (qaAtual && qaAtual.svc && qaAtual.svc.nome) ? nomeArquivoServico(qaAtual.svc.nome) : 'relatorio';
      const blob = new Blob([JSON.stringify(dump)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `qa_${base}_${new Date().toISOString().slice(0, 10)}.json`;
      a.click();
      URL.revokeObjectURL(a.href);
    }

function qaCarregarJson(input) {
      const file = input && input.files && input.files[0];
      if (!file) return;
      const reader = new FileReader();
      reader.onerror = () => alert('Falha ao ler o arquivo JSON do QA.');
      reader.onload = () => {
        try {
          const data = JSON.parse(reader.result);
          const rels = Array.isArray(data) ? data
            : (Array.isArray(data.relatorios) ? data.relatorios : (data.svc ? [data] : null));
          if (!rels || !rels.length) throw new Error('JSON sem relatórios de QA.');
          rels.forEach(r => {
            if (!r || !r.svc || typeof r.svc.nome !== 'string' || (!r.erro &&
              (!Array.isArray(r.etapas) || r.etapas.some(et => !et || !Number.isSafeInteger(et.codEtapa) ||
                typeof et.nome !== 'string' || !Array.isArray(et.campos) || !Array.isArray(et.acoes) ||
                !et.integracoes || typeof et.integracoes !== 'object' || et.acoes.some(a => !a ||
                  !Array.isArray(a.destinos) || !Array.isArray(a.regras)))))) throw new Error('Relatório fora do formato do QA.');
            if (!r.erro && Array.isArray(r.etapas)) {
              r.achados = qaAnalisar(r.etapas, r.copias || [], r.camposIgnorados || []);
              aplicarRevisaoSalva(r);
            }
          });
          qaPilha = rels;
          qaPilhaIdx = 0;
          qaMostrarPilhaIdx(0);
          $('modalQA').classList.add('on');
        } catch (e) {
          alert('Não foi possível carregar o JSON: ' + e.message);
        }
      };
      reader.readAsText(file);
      input.value = '';
    }

async function qaAplicarCorrecoes() {
      if (!qaAtual) return;
      const marcados = [...document.querySelectorAll('#qaBody .qa-corr-chk:checked')].map(chk => chk.value);
      if (!marcados.length) { alert('Marque ao menos uma correção para aplicar.'); return; }
      const corrs = marcados
        .map(id => (qaAtual.achados.find(a => a.id === id) || {}).correcao)
        .filter(Boolean);
      if (!corrs.length) return;
      if (!confirm(`Aplicar ${corrs.length} correção(ões) diretamente na configuração do serviço no ACTO?\n\n`
        + `Isso ALTERA o formulário/fluxo em produção. As correções são enviadas uma a uma.`)) return;

      const resultados = [];
      for (let i = 0; i < corrs.length; i++) {
        const cor = corrs[i];
        showOv(`Aplicando correção ${i + 1}/${corrs.length}: ${cor.rotulo || cor.tipo}...`);
        try {
          if (cor.tipo === 'obrig') await qaCorrigirObrigatoriedade(cor);
          else if (cor.tipo === 'copia') await qaCorrigirCopia(cor);
          else throw new Error('Tipo de correção desconhecido.');
          resultados.push({ ok: true, cor });
        } catch (e) {
          resultados.push({ ok: false, cor, erro: e.message });
        }
      }
      hideOv();

      const ok = resultados.filter(r => r.ok).length;
      const falhas = resultados.filter(r => !r.ok);
      let msg = `${ok} de ${corrs.length} correção(ões) aplicada(s) no ACTO.`;
      if (falhas.length) msg += '\n\nFalhas:\n' + falhas.map(f => `• ${f.cor.rotulo || f.cor.tipo}: ${f.erro}`).join('\n');
      if (ok > 0) {
        if (confirm(msg + '\n\nReauditar agora para atualizar o relatório?')) await qaReauditar();
      } else {
        alert(msg);
      }
    }

async function qaCorrigirObrigatoriedade(cor) {
      if (!cor.codFormulario || !cor.codFormularioCampo) throw new Error('Campo/formulário não identificado no achado.');
      const jm = await (await fetch(ACTO + '/api/Formulario/PesquisarFormularioCodigo?codFormulario=' + cor.codFormulario,
        { headers: { 'Accept': 'application/json' } })).json();
      const formulario = (jm && (jm.data || jm)) || {};
      const campos = lista(await (await fetch(ACTO + '/api/Formulario/PesquisarCampos?codFormulario=' + cor.codFormulario + '&configMode=true',
        { headers: { 'Accept': 'application/json' } })).json());
      if (!campos.length) throw new Error('Não foi possível ler os campos do formulário (configMode vazio).');
      let achou = false;
      campos.forEach(c => {
        if (!c.codFormulario) c.codFormulario = cor.codFormulario;
        if (String(c.codFormularioCampo) === String(cor.codFormularioCampo)) {
          c.mandatoryActo = 1; c.mandatoryPortal = 1; c.mandatory = '3'; c.campoAlterado = true; achou = true;
        }
        // mesma normalização do editor: propriedade vazia vira null p/ não quebrar o Atualizar
        let prop = c.propriedade;
        if (prop && typeof prop === 'object') prop = JSON.stringify(prop);
        if (prop === '{}' || prop === '[]' || !prop) prop = null;
        c.propriedade = prop;
      });
      if (!achou) throw new Error('O campo não foi encontrado no formulário atual (pode ter sido removido).');
      const r = await fetch(ACTO + '/api/Formulario/Atualizar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ formulario, campos }),
      });
      const txt = await r.text();
      let resp; try { resp = JSON.parse(txt); } catch (_) { resp = { message: txt }; }
      if (!r.ok || (resp && resp.result === false)) throw new Error((resp && (resp.message || resp.error)) || ('HTTP ' + r.status));
    }

async function qaCorrigirCopia(cor) {
      if (!cor.idFonte || !cor.idDestino) throw new Error('IDs dos campos de origem/destino não identificados.');
      const tpl = (qaAtual.copias || [])[0];
      if (!tpl) throw new Error('O fluxo não tem nenhuma cópia existente para servir de modelo de catálogo — crie a primeira cópia manualmente no ACTO.');
      if (tpl.codCatalogoFonte == null || tpl.codFluxoFonte == null) throw new Error('A cópia-modelo do fluxo não expõe os códigos de catálogo/fluxo — esta correção precisa ser feita manualmente por ora.');
      const obj = {
        codCatalogoDestino: tpl.codCatalogoDestino, codCatalogoFonte: tpl.codCatalogoFonte,
        codClienteFonte: tpl.codClienteFonte, codClienteDestino: tpl.codClienteDestino,
        nomeCatalogoDestino: tpl.nomeCatalogoDestino, nomeCatalogoFonte: tpl.nomeCatalogoFonte,
        codFluxoFonte: tpl.codFluxoFonte, codFluxoDestino: tpl.codFluxoDestino,
        codEtapa: cor.paraCod, codEtapaFonte: cor.deCod,
        codFormularioCampoDestino: cor.idDestino, codFormularioCampoFonte: cor.idFonte,
        etapaDestino: cor.paraNome, etapaFonte: cor.deNome,
        nomeDestino: cor.campo, nomeFonte: cor.campo,
      };
      const r = await fetch(ACTO + '/api/Fluxo/InserirCopiaCampo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(obj),
      });
      const txt = await r.text();
      let resp; try { resp = JSON.parse(txt); } catch (_) { resp = { message: txt }; }
      if (!r.ok || (resp && resp.result === false)) throw new Error((resp && (resp.message || resp.error)) || ('HTTP ' + r.status));
    }

let qaEsDetalheCache = {};

let qaEsDisponiveisCache = null;

let qaEsCtx = null;

const qaEsCodDe = e => String((e && (e.codEstrutura ?? e.codigo ?? e.cod ?? e.nome)) ?? '');

const qaEsNomeDe = e => (e && (e.nome || e.descricao)) || ('estrutura ' + qaEsCodDe(e));

const qaEsChaveCon = det => Object.prototype.hasOwnProperty.call(det || {}, 'estruturasInteiroTeor')
      ? 'estruturasInteiroTeor'
      : (Object.prototype.hasOwnProperty.call(det || {}, 'estruturasCon') ? 'estruturasCon' : 'estruturasInteiroTeor');

async function qaEsCarregarDetalhe(codEtapa, sequencia, force) {
      const codFluxo = qaAtual && qaAtual.svc && qaAtual.svc.codFluxo;
      if (force || !qaEsDetalheCache[codEtapa]) {
        const jd = await (await fetch(ACTO + `/api/Etapa/Carregar?codEtapa=${codEtapa}&codFluxo=${codFluxo}&sequencia=${sequencia || 1}`,
          { headers: { 'Accept': 'application/json' } })).json();
        qaEsDetalheCache[codEtapa] = (jd && (jd.data || jd)) || {};
      }
      return qaEsDetalheCache[codEtapa];
    }

async function qaEsDisponiveis(etapas) {
      if (qaEsDisponiveisCache) return qaEsDisponiveisCache;
      const vistos = new Map();
      // 1) união das estruturas já usadas nas etapas do fluxo (fonte confiável)
      for (const et of (etapas || [])) {
        try {
          const det = await qaEsCarregarDetalhe(et.codEtapa, et.sequencia);
          [det.estruturasAdm, det.estruturasExe, det[qaEsChaveCon(det)]].forEach(arr =>
            (arr || []).forEach(e => { const k = qaEsCodDe(e); if (k && !vistos.has(k)) vistos.set(k, e); }));
        } catch (_) { /* segue com o que tem */ }
        await new Promise(res => setTimeout(res, 80));
      }
      // 2) enriquece com o catálogo global do ACTO. Endpoint correto = o mesmo que a
      //    função listar() do ACTO: Estrutura/Pesquisar?estrutura= (vazio devolve todas).
      //    Sem o ?estrutura= o endpoint não lista — por isso antes apareciam só as
      //    estruturas já usadas no fluxo. PesquisarEstruturas fica como alternativa.
      const candidatos = ['/api/Estrutura/Pesquisar?estrutura=', '/api/Estrutura/PesquisarEstruturas?estrutura='];
      for (const ep of candidatos) {
        try {
          const r = await fetch(ACTO + ep, { headers: { 'Accept': 'application/json' } });
          if (!r.ok) continue;
          const arr = lista(await r.json());
          // só aceita se parecer estrutura (tem codEstrutura/nome) — evita poluir o pool
          const validas = arr.filter(e => e && (e.codEstrutura != null || e.nome));
          if (validas.length) { validas.forEach(e => { const k = qaEsCodDe(e); if (k && !vistos.has(k)) vistos.set(k, e); }); break; }
        } catch (_) { /* tenta o próximo */ }
      }
      qaEsDisponiveisCache = [...vistos.values()].sort((a, b) => qaEsNomeDe(a).localeCompare(qaEsNomeDe(b), 'pt-BR'));
      return qaEsDisponiveisCache;
    }

function qaEsListaHtml(listaId, disponiveis, selecionadas) {
      const marcados = new Set((selecionadas || []).map(qaEsCodDe));
      const extras = (selecionadas || []).filter(e => !disponiveis.some(d => qaEsCodDe(d) === qaEsCodDe(e)));
      const todos = [...extras, ...disponiveis];
      const corpo = todos.length
        ? todos.map(e => `<label><input type="checkbox" data-cod="${esc(qaEsCodDe(e))}" ${marcados.has(qaEsCodDe(e)) ? 'checked' : ''}> ${esc(qaEsNomeDe(e))}</label>`).join('')
        : '<div class="qa-es-vazio">Nenhuma estrutura disponível.</div>';
      return `<div class="qa-es-lista" id="${listaId}" data-itens="${esc(JSON.stringify(todos))}">${corpo}</div>`;
    }

function qaEsColetar(listaId) {
      const el = $(listaId);
      if (!el) return [];
      let todos = [];
      try { todos = JSON.parse(el.dataset.itens || '[]'); } catch (_) { todos = []; }
      const marcados = new Set([...el.querySelectorAll('input:checked')].map(i => i.dataset.cod));
      return todos.filter(e => marcados.has(qaEsCodDe(e)));
    }

async function qaAbrirEstruturasModal() {
      if (!qaAtual || !qaAtual.svc || !qaAtual.svc.codFluxo) {
        alert('O fluxo deste relatório não está identificado (relatório carregado de JSON antigo?). Reaudite o serviço ao vivo antes de corrigir estruturas.');
        return;
      }
      const afetadas = (qaAtual.etapas || []).map(et => ({
        codEtapa: et.codEtapa, nome: et.nome, sequencia: et.sequencia || 1,
        faltaAdm: !!(et.estruturaAdm && et.estruturaAdm.encontrada && et.estruturaAdm.vazia),
        faltaExe: !!(et.estruturaExe && et.estruturaExe.encontrada && et.estruturaExe.vazia),
      })).filter(e => e.faltaAdm || e.faltaExe);
      if (!afetadas.length) { alert('Nenhuma etapa com estrutura ausente para corrigir.'); return; }

      qaEsDetalheCache = {};
      qaEsDisponiveisCache = null;
      qaEsCtx = afetadas;
      $('qaEsSalvarBtn').disabled = true;
      $('qaEsStatus').textContent = '';
      $('qaEsBody').innerHTML = '<p style="font-size:.82rem;color:var(--text-3)">Carregando estruturas das etapas…</p>';
      $('qaEstruturasModal').classList.add('on');

      try {
        const disponiveis = await qaEsDisponiveis(qaAtual.etapas);
        const cards = [];
        for (let i = 0; i < afetadas.length; i++) {
          const et = afetadas[i];
          $('qaEsStatus').textContent = `Carregando ${i + 1}/${afetadas.length}…`;
          const det = await qaEsCarregarDetalhe(et.codEtapa, et.sequencia, true);
          cards.push(`
            <div class="qa-es-card" data-cod="${esc(et.codEtapa)}" data-seq="${esc(et.sequencia)}" data-nome="${esc(et.nome)}">
              <div class="qa-es-card-hd">
                <label style="display:flex;align-items:center;gap:8px;cursor:pointer;font-weight:600" title="Marque para gravar as estruturas desta etapa">
                  <input type="checkbox" class="qa-es-aplicar-chk" checked>
                  ${esc(et.nome)} <span class="mono" style="color:var(--text-3);font-weight:400">#${esc(et.codEtapa)}</span>
                </label>
              </div>
              <div class="qa-es-cols">
                <div><div class="qa-es-grp ${et.faltaAdm ? 'falta' : ''}">Administração${et.faltaAdm ? ' — ausente' : ''}</div>
                  ${qaEsListaHtml('qaEsAdm-' + et.codEtapa, disponiveis, det.estruturasAdm)}</div>
                <div><div class="qa-es-grp ${et.faltaExe ? 'falta' : ''}">Execução${et.faltaExe ? ' — ausente' : ''}</div>
                  ${qaEsListaHtml('qaEsExe-' + et.codEtapa, disponiveis, det.estruturasExe)}</div>
                <div><div class="qa-es-grp">Acompanhamento</div>
                  ${qaEsListaHtml('qaEsCon-' + et.codEtapa, disponiveis, det[qaEsChaveCon(det)])}</div>
              </div>
            </div>`);
          await new Promise(res => setTimeout(res, 100));
        }
        const avisoPool = disponiveis.length ? '' :
          '<p style="font-size:.78rem;color:var(--danger);background:var(--danger-bg);border-radius:6px;padding:8px 10px;margin-bottom:12px">'
          + 'Nenhuma estrutura foi encontrada no fluxo nem no catálogo do ACTO — não há opções para marcar. '
          + 'Verifique se alguma outra etapa do fluxo possui estruturas cadastradas ou cadastre-as antes no ACTO.</p>';
        $('qaEsBody').innerHTML =
          '<p style="font-size:.8rem;color:var(--text-2);margin-bottom:10px">Marque as <b>etapas</b> que quer corrigir e, em cada uma, as estruturas que atuam nela. '
          + 'As alterações são gravadas no ACTO <b>uma etapa por vez</b> (Etapa/Carregar → Etapa/Atualizar).</p>'
          + avisoPool
          + (disponiveis.length
              ? '<input type="text" id="qaEsBusca" oninput="qaEsFiltrar(this.value)" placeholder="Pesquisar estrutura..." '
                + 'style="width:100%;padding:6px 10px;font-size:.82rem;border:1px solid var(--border);border-radius:6px;margin-bottom:10px">'
              : '')
          + '<div style="display:flex;gap:8px;align-items:center;margin-bottom:12px">'
          + '<button class="btn-s" onclick="qaEsMarcarTodas(true)" style="padding:3px 10px">Marcar todas as etapas</button>'
          + '<button class="btn-s" onclick="qaEsMarcarTodas(false)" style="padding:3px 10px">Desmarcar todas</button></div>'
          + cards.join('');
        $('qaEsStatus').textContent = '';
        $('qaEsSalvarBtn').disabled = false;
      } catch (e) {
        $('qaEsBody').innerHTML = `<p style="font-size:.82rem;color:var(--danger)">Erro ao carregar: ${esc(e.message)}</p>`;
      }
    }

function qaEsMarcarTodas(estado) {
      document.querySelectorAll('#qaEsBody .qa-es-aplicar-chk').forEach(chk => { chk.checked = estado; });
    }

function qaEsFiltrar(termo) {
      const t = normTxt(termo || '');
      document.querySelectorAll('#qaEsBody .qa-es-lista label').forEach(lab => {
        const marcado = lab.querySelector('input')?.checked;
        const casa = !t || normTxt(lab.textContent).includes(t);
        lab.style.display = (casa || marcado) ? '' : 'none';
      });
    }

async function qaEsSalvarTodas() {
      const cards = [...document.querySelectorAll('#qaEsBody .qa-es-card')]
        .filter(c => c.querySelector('.qa-es-aplicar-chk')?.checked);
      if (!cards.length) { alert('Marque ao menos uma etapa para gravar.'); return; }
      if (!confirm(`Gravar as estruturas de ${cards.length} etapa(s) marcada(s) no ACTO?\n\n`
        + `Isso ALTERA a configuração do fluxo em produção. As etapas são salvas uma a uma.`)) return;
      $('qaEsSalvarBtn').disabled = true;

      const resultados = [];
      for (let i = 0; i < cards.length; i++) {
        const card = cards[i];
        const codEtapa = card.dataset.cod;
        const sequencia = card.dataset.seq;
        const nome = card.dataset.nome || ('etapa ' + codEtapa);
        showOv(`Salvando estruturas ${i + 1}/${cards.length}: ${nome}…`);
        try {
          const det = await qaEsCarregarDetalhe(codEtapa, sequencia, true);
          det.estruturasAdm = qaEsColetar('qaEsAdm-' + codEtapa);
          det.estruturasExe = qaEsColetar('qaEsExe-' + codEtapa);
          det[qaEsChaveCon(det)] = qaEsColetar('qaEsCon-' + codEtapa);
          const r = await fetch(ACTO + '/api/Etapa/Atualizar', {
            method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(det),
          });
          const txt = await r.text();
          let resp; try { resp = JSON.parse(txt); } catch (_) { resp = { message: txt }; }
          if (!r.ok || (resp && resp.result === false)) throw new Error((resp && (resp.message || resp.error)) || ('HTTP ' + r.status));
          delete qaEsDetalheCache[codEtapa];
          resultados.push({ ok: true, nome });
        } catch (e) {
          resultados.push({ ok: false, nome, erro: e.message });
        }
      }
      hideOv();

      const ok = resultados.filter(r => r.ok).length;
      const falhas = resultados.filter(r => !r.ok);
      let msg = `${ok} de ${cards.length} etapa(s) atualizada(s) no ACTO.`;
      if (falhas.length) msg += '\n\nFalhas:\n' + falhas.map(f => `• ${f.nome}: ${f.erro}`).join('\n');
      fechar('qaEstruturasModal');
      if (ok > 0) {
        if (confirm(msg + '\n\nReauditar agora para atualizar o relatório?')) await qaReauditar();
      } else {
        alert(msg);
        $('qaEsSalvarBtn').disabled = false;
      }
    }

let qaAcTipos = [];

let qaAcGrupos = [];

let qaAcCondCampos = {};

const qaAcNomeEtapa = cod => {
      const e = (qaAtual.etapas || []).find(x => String(x.codEtapa) === String(cod));
      return e ? e.nome : ('etapa ' + cod);
    };

async function qaAbrirAcoesModal() {
      if (!qaAtual || !qaAtual.svc || !qaAtual.svc.codFluxo) {
        alert('O fluxo deste relatório não está identificado (relatório carregado de JSON antigo?). Reaudite o serviço ao vivo antes de editar ações.');
        return;
      }
      const etapas = (qaAtual.etapas || []);
      $('qaAcEtapaSel').innerHTML = etapas.map(e =>
        `<option value="${esc(e.codEtapa)}">${esc(e.nome)}</option>`).join('');
      $('qaAcStatus').textContent = '';
      $('qaAcBody').innerHTML = '';
      $('qaAcoesModal').classList.add('on');
      try {
        if (!qaAcTipos.length) {
          qaAcTipos = lista(await (await fetch(ACTO + '/api/Fluxo/ObterAcoes?codFluxo=' + qaAtual.svc.codFluxo,
            { headers: { 'Accept': 'application/json' } })).json());
        }
      } catch (_) { qaAcTipos = []; }
      await qaAcCarregarLista();
    }

async function qaAcCarregarLista() {
      const codEtapa = parseInt($('qaAcEtapaSel').value, 10);
      const codFluxo = qaAtual.svc.codFluxo;
      qaAcCondCampos = {};
      $('qaAcBody').innerHTML = '<p style="font-size:.82rem;color:var(--text-3)">Carregando ações…</p>';
      let linhas = [];
      try {
        linhas = lista(await (await fetch(ACTO + `/api/Etapa/ObterEtapaAcoes?codEtapa=${codEtapa}&codFluxo=${codFluxo}`,
          { headers: { 'Accept': 'application/json' } })).json());
      } catch (e) {
        $('qaAcBody').innerHTML = `<p style="color:var(--danger);font-size:.82rem">Erro ao ler ações: ${esc(e.message)}</p>`;
        return;
      }
      // multi-destino: agrupa as linhas pelo codGrupoRegra (como no editor/ACTO)
      const grupos = {};
      linhas.forEach(ln => {
        const g = String(ln.codGrupoRegra || ('sg-' + ln.codAcao + '-' + ln.ordem));
        if (!grupos[g]) grupos[g] = { acao: ln, destinos: [], regras: [], vistas: new Set() };
        if (ln.codEtapaDestino) grupos[g].destinos.push(ln.codEtapaDestino);
        (Array.isArray(ln.regras) ? ln.regras : []).forEach(rg => {
          const k = String(rg.codRegra || (rg.codFormularioCampo + '|' + rg.valor));
          if (grupos[g].vistas.has(k)) return;
          grupos[g].vistas.add(k);
          grupos[g].regras.push(rg);
        });
      });
      qaAcGrupos = Object.values(grupos);
      const listaHtml = qaAcGrupos.length
        ? qaAcGrupos.map((g, i) => qaAcCardHtml(g, i, codEtapa)).join('')
        : '<p style="font-size:.82rem;color:var(--text-3)">Esta etapa ainda não tem ações configuradas.</p>';
      $('qaAcBody').innerHTML = qaAcNovaAcaoHtml(codEtapa) + listaHtml;
      // carrega os campos do form de condição (etapa da condição já vem pré-selecionada)
      qaAcGrupos.forEach((g, i) => { if (g.acao.codGrupoRegra) qaAcCondEtapaChange(i); });
    }

function qaAcCardHtml(g, i, codEtapaAtual) {
      const a = g.acao;
      const fim = !!a.etapaSeguinteFim;
      const destSet = new Set(g.destinos.map(String));
      const resumoDest = fim ? '→ fim do fluxo'
        : (g.destinos.length ? '→ ' + esc([...new Set(g.destinos)].map(qaAcNomeEtapa).join(' / ')) : 'sem destino');

      const destChecks = (qaAtual.etapas || [])
        .filter(e => String(e.codEtapa) !== String(codEtapaAtual))
        .map(e => `<label><input type="checkbox" data-cod="${esc(e.codEtapa)}" ${destSet.has(String(e.codEtapa)) ? 'checked' : ''}> ${esc(e.nome)}</label>`)
        .join('') || '<span class="qa-es-vazio">Sem outras etapas.</span>';

      // condições agrupadas por seção (E dentro da seção, OU entre seções)
      const secoesMap = {};
      g.regras.forEach(rg => { const s = String(rg.condicao ?? 1); (secoesMap[s] = secoesMap[s] || []).push(rg); });
      const secKeys = Object.keys(secoesMap).sort((x, y) => x - y);
      const regrasHtml = secKeys.length ? secKeys.map((sk, idx) => {
        const rows = secoesMap[sk].map(rg =>
          `<div class="qa-ac-regra"><span style="flex:1">⚖ ${esc(rg.formularioCampo?.nome || rg.campo || '?')} = ${esc(rg.formularioCampo?.descValor ?? rg.descValor ?? rg.valor)}</span>`
          + `<span class="sec">seção ${esc(sk)}</span>`
          + (rg.codRegra ? `<button class="x-btn" style="font-size:1rem;line-height:1" title="Excluir condição" onclick="qaAcExcluirCondicao(${rg.codRegra}, ${i})">&times;</button>` : '')
          + `</div>`).join('');
        return (idx > 0 ? '<div class="qa-ac-or">OU</div>' : '') + rows;
      }).join('') : '<p style="font-size:.76rem;color:var(--text-3);margin:2px 0">Sem condições — a ação fica sempre disponível.</p>';

      const secoes = [...new Set(g.regras.map(rg => parseInt(rg.condicao, 10) || 1))].sort((x, y) => x - y);
      const secOptions = secoes.map(s => `<option value="${s}">Seção ${s} (E)</option>`).join('')
        + '<option value="nova">Nova seção (OU)</option>';

      const etapasComForm = (qaAtual.etapas || []).filter(e => e.codFormulario);
      const addForm = a.codGrupoRegra ? `
        <div class="qa-ac-form">
          <select id="qaAcEtapaCond-${i}" onchange="qaAcCondEtapaChange(${i})">
            <option value="">Etapa da condição…</option>
            ${etapasComForm.map(e => `<option value="${esc(e.codEtapa)}" data-form="${esc(e.codFormulario)}" ${String(e.codEtapa) === String(codEtapaAtual) ? 'selected' : ''}>${esc(e.nome)}</option>`).join('')}
          </select>
          <select id="qaAcCampo-${i}" onchange="qaAcCondCampoChange(${i})"><option value="">Campo…</option></select>
          <span id="qaAcValorWrap-${i}"></span>
          <select id="qaAcSecao-${i}">${secOptions}</select>
          <button class="btn-s" onclick="qaAcAddCondicao(${i})" style="border-color:var(--blue);color:var(--blue);padding:4px 10px">+ Condição</button>
        </div>`
        : '<p style="font-size:.74rem;color:var(--text-3)">Ação sem grupo de regra — não é possível adicionar condições.</p>';

      return `<div class="qa-ac-card">
        <div class="qa-ac-hd"><b>${esc(a.nome || '?')}</b> <span style="color:var(--text-2);font-weight:400">${resumoDest}</span>
          <button class="btn-s" title="Excluir ação (e suas condições)" onclick="qaAcExcluirAcao(${i})" style="margin-left:auto;border-color:var(--danger);color:var(--danger);padding:2px 9px">Excluir ação</button></div>
        <div class="qa-ac-sub">Destino</div>
        <label style="display:flex;align-items:center;gap:6px;font-size:.78rem;margin-bottom:5px;cursor:pointer">
          <input type="checkbox" id="qaAcFim-${i}" ${fim ? 'checked' : ''} onchange="qaAcFimToggle(${i})"> Encerra o fluxo (sem etapa de destino)</label>
        <div class="qa-ac-dest" id="qaAcDest-${i}" ${fim ? 'style="display:none"' : ''}>${destChecks}</div>
        <div style="margin-top:6px"><button class="btn-s" onclick="qaAcSalvarDestino(${i})" style="border-color:var(--blue);color:var(--blue);padding:4px 12px">Salvar destino</button></div>
        <div class="qa-ac-sub">Condições${secoes.length > 1 ? ' (seções em OU; campos da mesma seção em E)' : ''}</div>
        ${regrasHtml}
        ${addForm}
      </div>`;
    }

function qaAcFimToggle(i) {
      const d = $('qaAcDest-' + i);
      if (d) d.style.display = $('qaAcFim-' + i).checked ? 'none' : '';
    }

function qaAcNovaAcaoHtml(codEtapaAtual) {
      const tipos = (qaAcTipos || []).map(t =>
        `<option value="${esc(t.codAcao)}">${esc(t.nome || '?')}</option>`).join('');
      const destChecks = (qaAtual.etapas || [])
        .filter(e => String(e.codEtapa) !== String(codEtapaAtual))
        .map(e => `<label><input type="checkbox" data-cod="${esc(e.codEtapa)}"> ${esc(e.nome)}</label>`)
        .join('') || '<span class="qa-es-vazio">Sem outras etapas.</span>';
      return `<div class="qa-ac-card" style="border-style:dashed">
        <div class="qa-ac-hd"><b>Nova ação</b></div>
        <div class="qa-ac-form" style="margin-top:0;margin-bottom:8px">
          <select id="qaAcNovoTipo">${tipos ? '<option value="">Tipo de ação…</option>' + tipos : '<option value="">(tipos indisponíveis)</option>'}</select>
          <label style="display:flex;align-items:center;gap:6px;font-size:.78rem;cursor:pointer">
            <input type="checkbox" id="qaAcNovoFim" onchange="qaAcNovoFimToggle()"> Encerra o fluxo</label>
          <label style="display:flex;align-items:center;gap:4px;font-size:.78rem">Ordem
            <input id="qaAcNovoOrdem" type="number" value="0" style="width:60px"></label>
          <button class="btn-s" onclick="qaAcCriarAcao()" style="border-color:var(--blue);color:var(--blue);padding:4px 12px">Criar ação</button>
        </div>
        <div class="qa-ac-sub">Destino</div>
        <div class="qa-ac-dest" id="qaAcNovoDest">${destChecks}</div>
        <p style="font-size:.72rem;color:var(--text-3);margin:6px 0 0">Após criar, a ação aparece na lista abaixo — use o campo "+ Condição" do card dela para adicionar condições.</p>
      </div>`;
    }

function qaAcNovoFimToggle() {
      const d = $('qaAcNovoDest');
      if (d) d.style.display = $('qaAcNovoFim').checked ? 'none' : '';
    }

async function qaAcCriarAcao() {
      const codAcao = parseInt($('qaAcNovoTipo').value, 10);
      if (!codAcao) { alert('Selecione o tipo da ação.'); return; }
      const fim = $('qaAcNovoFim').checked ? 1 : 0;
      const destinos = fim ? []
        : [...document.querySelectorAll('#qaAcNovoDest input[data-cod]:checked')].map(c => parseInt(c.dataset.cod, 10));
      if (!fim && !destinos.length && codAcao !== 5) {
        alert('Selecione ao menos uma etapa de destino ou marque "Encerra o fluxo".');
        return;
      }
      const tipo = (qaAcTipos || []).find(t => String(t.codAcao) === String(codAcao));
      if (!confirm(`Criar a ação "${tipo?.nome || codAcao}" nesta etapa no ACTO?\n\nIsso ALTERA o fluxo em produção.`)) return;
      const payload = {
        codFluxo: String(qaAtual.svc.codFluxo),
        codEtapa: String($('qaAcEtapaSel').value),
        seqReprovacao: 0,
        codCliente: 0,
        codAcao,
        codEtapaSeguinte: 0,
        codGrupoRegra: 0,
        nome: tipo?.nome || '',
        etapaSeguinteFim: fim,
        regras: [],
        ordem: parseInt($('qaAcNovoOrdem').value, 10) || 0,
        criterio: 0,
        nomeEtapaSeguinte: '',
        etapasDestino: fim ? [] : destinos,
        confirmacao: 0,
        textoConfirmacao: '',
        textoEtapaNaoEncontrada: '',
        etapaAcoesIntegracao: []
      };
      showOv('Criando ação…');
      try {
        const r = await fetch(ACTO + '/api/Etapa/AtualizarEtapaAcao', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        });
        const txt = await r.text();
        let d; try { d = JSON.parse(txt); } catch (_) { d = { message: txt }; }
        if (!r.ok || (d && d.result === false)) throw new Error((d && (d.message || d.error)) || ('HTTP ' + r.status));
        hideOv();
        $('qaAcStatus').textContent = '✓ Ação criada.';
        await qaAcCarregarLista();
      } catch (e) {
        hideOv();
        $('qaAcStatus').textContent = 'Erro ao criar ação: ' + e.message;
        alert('Erro ao criar ação: ' + e.message);
      }
    }

async function qaAcExcluirAcao(i) {
      const g = qaAcGrupos[i];
      if (!g) return;
      const a = g.acao;
      if (!confirm(`Excluir a ação "${a.nome || '?'}" e todas as suas condições no ACTO?\n\nIsso ALTERA o fluxo em produção.`)) return;
      const destinos = g.destinos.length ? [...new Set(g.destinos)] : [a.codEtapaDestino || 0];
      showOv('Excluindo ação…');
      const falhas = [];
      for (const dest of destinos) {
        try {
          const r = await fetch(ACTO + '/api/Etapa/ExcluirEtapaAcao?codGrupoRegra=' + (a.codGrupoRegra || 0) + '&codEtapaDestino=' + (dest || 0),
            { method: 'DELETE', headers: { 'Accept': 'application/json' } });
          const txt = await r.text();
          let d; try { d = JSON.parse(txt); } catch (_) { d = { message: txt }; }
          if (!r.ok || (d && d.result === false)) throw new Error((d && (d.message || d.error)) || ('HTTP ' + r.status));
        } catch (e) {
          falhas.push(e.message);
        }
        await new Promise(res => setTimeout(res, 120));
      }
      hideOv();
      if (falhas.length) {
        $('qaAcStatus').textContent = 'Erro ao excluir ação: ' + falhas[0];
        alert('Erro ao excluir ação:\n' + falhas.join('\n'));
      } else {
        $('qaAcStatus').textContent = '✓ Ação excluída.';
      }
      await qaAcCarregarLista();
    }

async function qaAcSalvarDestino(i) {
      const g = qaAcGrupos[i];
      if (!g) return;
      const a = g.acao;
      const fim = $('qaAcFim-' + i).checked ? 1 : 0;
      const destinos = fim ? []
        : [...document.querySelectorAll('#qaAcDest-' + i + ' input[data-cod]:checked')].map(c => parseInt(c.dataset.cod, 10));
      if (!fim && !destinos.length && a.codAcao !== 5) {
        alert('Selecione ao menos uma etapa de destino ou marque "Encerra o fluxo".');
        return;
      }
      if (!confirm(`Salvar o destino da ação "${a.nome || ''}" no ACTO?\n\nIsso ALTERA o fluxo em produção.`)) return;
      const tipo = qaAcTipos.find(t => String(t.codAcao) === String(a.codAcao));
      const payload = {
        codFluxo: String(qaAtual.svc.codFluxo),
        codEtapa: String($('qaAcEtapaSel').value),
        seqReprovacao: a.seqReprovacao || 0,
        codCliente: 0,
        codAcao: a.codAcao,
        codEtapaSeguinte: 0,
        codGrupoRegra: a.codGrupoRegra || 0,
        nome: a.nome || tipo?.nome || '',
        etapaSeguinteFim: fim,
        regras: [],
        ordem: a.ordem || 0,
        criterio: 0,
        nomeEtapaSeguinte: '',
        etapasDestino: fim ? [] : destinos,
        confirmacao: a.confirmacao ? 1 : 0,
        textoConfirmacao: a.confirmacao ? (a.textoConfirmacao || '') : '',
        textoEtapaNaoEncontrada: a.textoEtapaNaoEncontrada || '',
        etapaAcoesIntegracao: []
      };
      showOv('Salvando destino da ação…');
      try {
        const r = await fetch(ACTO + '/api/Etapa/AtualizarEtapaAcao', {
          method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        });
        const txt = await r.text();
        let d; try { d = JSON.parse(txt); } catch (_) { d = { message: txt }; }
        if (!r.ok || (d && d.result === false)) throw new Error((d && (d.message || d.error)) || ('HTTP ' + r.status));
        hideOv();
        $('qaAcStatus').textContent = '✓ Destino salvo.';
        await qaAcCarregarLista();
      } catch (e) {
        hideOv();
        $('qaAcStatus').textContent = 'Erro ao salvar destino: ' + e.message;
        alert('Erro ao salvar destino: ' + e.message);
      }
    }

async function qaAcCondEtapaChange(i) {
      const sel = $('qaAcEtapaCond-' + i);
      if (!sel) return;
      const campoSel = $('qaAcCampo-' + i);
      const wrap = $('qaAcValorWrap-' + i);
      if (wrap) wrap.innerHTML = '';
      if (campoSel) campoSel.innerHTML = '<option value="">Carregando…</option>';
      const opt = sel.selectedOptions[0];
      const codForm = opt ? parseInt(opt.getAttribute('data-form'), 10) : 0;
      if (!codForm) { if (campoSel) campoSel.innerHTML = '<option value="">Campo…</option>'; return; }
      try {
        const campos = lista(await (await fetch(ACTO + '/api/Formulario/PesquisarCamposComValor?codFormulario=' + codForm,
          { headers: { 'Accept': 'application/json' } })).json())
          .filter(c => [2, 3, 4, 5, 7, 28, 29].includes(c.codCampo));
        qaAcCondCampos[i] = campos;
        campoSel.innerHTML = '<option value="">Campo…</option>' + campos.map((c, ci) =>
          `<option value="${ci}">${esc(c.nome || c.legenda || '?')} (${esc(qaTipoCampo(c.codCampo))})</option>`).join('');
      } catch (e) {
        if (campoSel) campoSel.innerHTML = '<option value="">erro ao ler campos</option>';
      }
    }

async function qaAcCondCampoChange(i) {
      const wrap = $('qaAcValorWrap-' + i);
      if (!wrap) return;
      const campos = qaAcCondCampos[i] || [];
      const c = campos[parseInt($('qaAcCampo-' + i).value, 10)];
      if (!c) { wrap.innerHTML = ''; return; }
      if (c.codCampo === 4) {   // checkbox: valores fixos, como no ACTO
        wrap.innerHTML = `<select id="qaAcValor-${i}"><option value="0">Não Selecionado</option><option value="1">Selecionado</option></select>`;
        return;
      }
      wrap.innerHTML = `<select id="qaAcValor-${i}"><option value="">Carregando…</option></select>`;
      try {
        const r = await fetch(ACTO + '/api/Formulario/ObterValorComponete?codFormularioCampo=' + c.codFormularioCampo,
          { headers: { 'Accept': 'application/json' } });
        const d = await r.json().catch(() => ({}));
        const dominios = (d && d.data && Array.isArray(d.data.dominios)) ? d.data.dominios : lista(d);
        if (dominios.length) {
          $('qaAcValor-' + i).innerHTML = dominios.map(v =>
            `<option value="${esc(String(v.id ?? v.valor ?? ''))}">${esc(v.descricao || String(v.valor ?? '?'))}</option>`).join('');
        } else {
          wrap.innerHTML = `<input id="qaAcValor-${i}" type="text" placeholder="Valor…" style="min-width:120px">`;
        }
      } catch (e) {
        wrap.innerHTML = `<input id="qaAcValor-${i}" type="text" placeholder="Valor…" style="min-width:120px">`;
      }
    }

async function qaAcAddCondicao(i) {
      const g = qaAcGrupos[i];
      if (!g || !g.acao.codGrupoRegra) { alert('Ação sem grupo de regra — não é possível adicionar condições.'); return; }
      const opt = $('qaAcEtapaCond-' + i).selectedOptions[0];
      const codEtapaCampo = opt ? parseInt(opt.value, 10) : 0;
      const codForm = opt ? parseInt(opt.getAttribute('data-form'), 10) : 0;
      const c = (qaAcCondCampos[i] || [])[parseInt($('qaAcCampo-' + i).value, 10)];
      const valorEl = $('qaAcValor-' + i);
      const valor = valorEl ? valorEl.value : '';
      if (!codEtapaCampo || !c || valor === '' || valor == null) { alert('Selecione etapa, campo e valor da condição.'); return; }
      let secao = $('qaAcSecao-' + i).value;
      if (secao === 'nova') {
        const secoes = g.regras.map(rg => parseInt(rg.condicao, 10) || 1);
        secao = (secoes.length ? Math.max(...secoes) : 0) + 1;
      }
      const payload = {
        codRegra: 0,
        codGrupoRegra: g.acao.codGrupoRegra,
        codFluxo: 0,
        codEtapa: codEtapaCampo,
        codCliente: 0,
        codAcao: 0,
        codFormularioCampo: c.codFormularioCampo,
        codFormulario: codForm,
        valor: String(valor),
        codEtapaSeguinte: 0,
        condicao: parseInt(secao, 10) || 1
      };
      showOv('Adicionando condição…');
      try {
        const r = await fetch(ACTO + '/api/Etapa/InserirEtapaAcoesRegra', {
          method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload),
        });
        const txt = await r.text();
        let d; try { d = JSON.parse(txt); } catch (_) { d = { message: txt }; }
        if (!r.ok || (d && d.result === false)) throw new Error((d && (d.message || d.error)) || ('HTTP ' + r.status));
        hideOv();
        $('qaAcStatus').textContent = '✓ Condição adicionada.';
        await qaAcCarregarLista();
      } catch (e) {
        hideOv();
        $('qaAcStatus').textContent = 'Erro ao adicionar condição: ' + e.message;
        alert('Erro ao adicionar condição: ' + e.message);
      }
    }

async function qaAcExcluirCondicao(codRegra, i) {
      if (!codRegra) return;
      if (!confirm('Excluir esta condição no ACTO (fluxo em produção)?')) return;
      showOv('Excluindo condição…');
      try {
        const r = await fetch(ACTO + '/api/Etapa/ExcluirEtapaAcoesRegra?codRegra=' + codRegra,
          { method: 'DELETE', headers: { 'Accept': 'application/json' } });
        const txt = await r.text();
        let d; try { d = JSON.parse(txt); } catch (_) { d = { message: txt }; }
        if (!r.ok || (d && d.result === false)) throw new Error((d && (d.message || d.error)) || ('HTTP ' + r.status));
        hideOv();
        $('qaAcStatus').textContent = '✓ Condição excluída.';
        await qaAcCarregarLista();
      } catch (e) {
        hideOv();
        $('qaAcStatus').textContent = 'Erro ao excluir condição: ' + e.message;
        alert('Erro ao excluir condição: ' + e.message);
      }
    }

function qaRastreioAplicarFiltros() {
      const tbl = $('qaRastreioTbl');
      if (!tbl) return;
      const painel = tbl.closest('.qa-acc, .snap-sec');
      const sev = painel.querySelector('.qa-rastreio-chip.on')?.dataset.sev || '';
      const pilar = painel.querySelector('select')?.value || '';
      const busca = normTxt(painel.querySelector('input[type="text"]')?.value || '');
      let visiveis = 0;
      tbl.querySelectorAll('tr[data-sev]').forEach(tr => {
        const ok = (!sev || tr.dataset.sev === sev) && (!pilar || tr.dataset.pilar === pilar) &&
          (!busca || normTxt(tr.textContent).includes(busca));
        tr.style.display = ok ? '' : 'none';
        if (ok) visiveis++;
      });
      const contagem = $('qaRastreioContagem');
      if (contagem) contagem.textContent = visiveis;
    }

function qaFiltrarRastreioSev(btn) {
      btn.parentElement.querySelectorAll('.qa-rastreio-chip').forEach(b => b.classList.remove('on'));
      btn.classList.add('on');
      qaRastreioAplicarFiltros();
    }

function qaCorrMarcarTodos(estado) {
      document.querySelectorAll('#qaRastreioTbl tr[data-sev]').forEach(tr => {
        if (tr.style.display === 'none') return;
        const chk = tr.querySelector('.qa-corr-chk');
        if (chk) chk.checked = estado;
      });
    }

function qaCorrSincronizarTodos() {
      const mestre = $('qaCorrTodos');
      if (!mestre) return;
      const visiveis = [...document.querySelectorAll('#qaRastreioTbl tr[data-sev]')]
        .filter(tr => tr.style.display !== 'none')
        .map(tr => tr.querySelector('.qa-corr-chk'))
        .filter(Boolean);
      const marcados = visiveis.filter(c => c.checked).length;
      mestre.checked = visiveis.length > 0 && marcados === visiveis.length;
      mestre.indeterminate = marcados > 0 && marcados < visiveis.length;
    }

function htmlCamposIgnorados(etapas, ignoradosAtuais) {
      const ign = new Set((ignoradosAtuais || []).map(x => normTxt(x)));
      const nomePorChave = {};
      etapas.forEach(et => et.campos.forEach(c => {
        const chave = normTxt(c.nome);
        if (!chave || chave.startsWith('lbl_')) return;   // LBL_ já é ignorado por padrão
        if (!nomePorChave[chave]) nomePorChave[chave] = c.nome;
      }));
      const chaves = Object.keys(nomePorChave).sort((a, b) => a.localeCompare(b, 'pt-BR'));
      if (!chaves.length) return '';

      const marcados = chaves.filter(k => ign.has(k)).length;
      return `<details class="qa-acc qa-so-tela" style="margin-bottom:16px" ${marcados ? 'open' : ''}>
        <summary>Campos ignorados na checagem de cópia
          <span class="qa-acc-count">${marcados} selecionado(s)</span></summary>
        <div class="qa-acc-body">
          <p style="font-size:.74rem;color:var(--text-3);margin-bottom:8px">
            Marque os campos que <b>não</b> devem gerar recomendação de cópia (além dos LBL_, já ignorados). Depois clique em Aplicar.</p>
          <input type="text" class="qa-ign-busca" placeholder="Pesquisar campo..." oninput="qaFiltrarCamposIgnorar(this)"
            style="width:100%;max-width:320px;margin-bottom:10px;padding:6px 10px;font-size:.78rem;border:1px solid var(--border);border-radius:6px">
          <div class="qa-ign-lista" style="display:flex;flex-wrap:wrap;gap:4px 16px;margin-bottom:10px">
            ${chaves.map(k => `<label class="qa-ign-item" data-busca="${esc(k)}" style="font-size:.76rem;display:inline-flex;align-items:center;gap:5px;cursor:pointer">
              <input type="checkbox" class="qa-ign-chk" value="${esc(k)}" ${ign.has(k) ? 'checked' : ''}> ${esc(nomePorChave[k])}</label>`).join('')}
          </div>
          <button class="btn-s" onclick="qaReavaliarIgnorados()">Aplicar</button>
        </div>
      </details>`;
    }

function qaFiltrarCamposIgnorar(input) {
      const q = normTxt(input.value.trim());
      input.closest('.qa-acc-body').querySelectorAll('.qa-ign-item').forEach(lab => {
        const alvo = normTxt(lab.getAttribute('data-busca') + ' ' + lab.textContent);
        lab.style.display = (!q || alvo.includes(q)) ? '' : 'none';
      });
    }

function qaReavaliarIgnorados() {
      if (!qaAtual) return;
      qaCamposIgnorados.clear();
      document.querySelectorAll('#qaBody .qa-ign-chk:checked').forEach(chk => qaCamposIgnorados.add(chk.value));
      qaAtual.camposIgnorados = [...qaCamposIgnorados];
      qaAtual.achados = qaAnalisar(qaAtual.etapas, qaAtual.copias, qaCamposIgnorados);
      aplicarRevisaoSalva(qaAtual);
      $('qaBody').innerHTML = htmlRelatorioQA(qaAtual);
    }

function qaOrigensCopia(nomeEtapaDestino, nomeCampo, copias) {
      const vistos = new Set();
      const resultado = [];
      (copias || [])
        .filter(c => normTxt(c.etapaDestino) === normTxt(nomeEtapaDestino) && normTxt(c.nomeDestino) === normTxt(nomeCampo))
        .forEach(c => {
          const chave = normTxt(c.etapaFonte) + '|' + normTxt(c.nomeFonte);
          if (vistos.has(chave)) return;
          vistos.add(chave);
          resultado.push({ etapaFonte: c.etapaFonte, nomeFonte: c.nomeFonte });
        });
      return resultado;
    }

function htmlEtapaQA(et, nomePorEtapa, nErros, nRecomendacoes, copias, coresPorEtapaOrigem) {
      const nC = et.campos.length;
      const nI = Object.keys(et.integracoes).length;

      // Cada etapa de origem tem uma cor própria (coresPorEtapaOrigem) para diferenciá-las.
      const origensCopia = nomeCampo => qaOrigensCopia(et.nome, nomeCampo, copias)
        .map(o => ({ texto: `${o.etapaFonte} · ${o.nomeFonte}`, cor: coresPorEtapaOrigem[normTxt(o.etapaFonte)] || 0 }));

      // Linha de estrutura: mostra os nomes das estruturas envolvidas; se a chave existe
      // mas veio vazia, "nenhuma"; se a chave nem veio na resposta, "não verificável".
      const linhaEstrutura = (label, info) => {
        let val;
        if (!info.encontrada) val = '<span class="tag pend">não verificável</span>';
        else if (info.vazia) val = '<span class="tag err">nenhuma</span>';
        else val = info.nomes.map(n => `<span class="tag ok">${esc(n)}</span>`).join(' ');
        return `<div class="qa-estr-linha"><span class="qa-estr-lbl">${esc(label)}:</span> ${val}</div>`;
      };
      const listaBadge = (arr, cls) => (arr && arr.length)
        ? arr.map(n => `<span class="tag ${cls}">${esc(n)}</span>`).join(' ')
        : '<span class="snap-vazio">nenhum(a)</span>';

      let b = `<details class="qa-acc qa-et-acc" id="qa-et-${et.codEtapa}">
        <summary><span style="font-weight:700">${esc(et.sequencia)}. ${esc(et.nome)}</span>
          ${nErros ? `<a href="#qa-achados" class="qa-link" title="Ver na lista de achados" onclick="event.stopPropagation()"><span class="tag err">${nErros} crítica(s) ou alta(s)</span></a>` : ''}
          ${nRecomendacoes ? `<a href="#qa-achados" class="qa-link" title="Ver na lista de achados" onclick="event.stopPropagation()"><span class="tag div">${nRecomendacoes} outro(s) apontamento(s)</span></a>` : ''}
          ${(!nErros && !nRecomendacoes) ? '<span class="tag ok">sem apontamentos</span>' : ''}
        </summary>
        <div class="qa-acc-body">
        <div class="qa-et-head">
          <span class="sub">Formulário: ${et.nomeFormulario ? esc(et.nomeFormulario) : '<i>sem formulário</i>'}
            ${et.codFormulario ? ` <span class="mono">#${esc(String(et.codFormulario))}</span>` : ''}
          </span>
          <div class="qa-et-meta">
            ${linhaEstrutura('Administração', et.estruturaAdm)}
            ${linhaEstrutura('Execução', et.estruturaExe)}
            ${linhaEstrutura('Acompanhamento', et.estruturaCon)}
            <div class="qa-estr-linha"><span class="qa-estr-lbl">Alertas cadastrados:</span> ${listaBadge(et.alertas, 'div')}</div>
            <div class="qa-estr-linha"><span class="qa-estr-lbl">Eventos:</span> ${listaBadge(et.eventos, 'info')}</div>
          </div>
        </div>`;

      // Dicionário de dados
      b += `<div class="snap-sec"><span class="qa-sec-head dados">Dicionário de dados (${nC})</span>` + (nC ? `<div class="qa-tbl-wrap"><table class="qa-tbl">
          <tr><th>ID</th><th>Campo</th><th class="qa-col-legenda">Legenda</th><th>Tipo</th><th>Obrigatório</th><th class="qa-col-origem">Recebe cópia de</th></tr>
          ${et.campos.map(c => {
            const ob = qaObrigatorio(c);
            const obTxt = (ob.acto || ob.portal)
              ? `${ob.acto ? '<span class="tag div">ACTO</span>' : ''}${ob.portal ? '<span class="tag div">Portal</span>' : ''}`
              : (qaTemPreenchimentoAutomatico(c) ? '<span class="tag info">valor automático</span>' : '<span class="tag pend">não</span>');
            const origens = origensCopia(c.nome);
            return `<tr>
              <td class="mono">${esc(String(c.codFormularioCampo ?? ''))}</td>
              <td class="mono">${esc(c.nome)}</td>
              <td class="qa-col-legenda">${esc(c.legenda || c.legendaPortal || '')}</td>
              <td>${esc(c.tipo || qaTipoCampo(c.codCampo))}</td>
              <td>${obTxt}</td>
              <td class="qa-col-origem">${origens.length ? origens.map(o => `<span class="tag origem-${o.cor}">${esc(o.texto)}</span>`).join('') : '<span class="snap-vazio">—</span>'}</td>
            </tr>`;
          }).join('')}
        </table></div>` : '<p class="snap-vazio">Formulário sem campos.</p>') + '</div>';

      // Dicionário de integração
      b += `<div class="snap-sec"><span class="qa-sec-head integ">Dicionário de integração (${nI})</span>` + (nI ? Object.entries(et.integracoes).map(([nome, ig]) => {
          const temEntrada = ig.parametros.some(p => p.entrada);
          const temSaida   = ig.parametros.some(p => p.saida);
          return `
          <div class="qa-card ${(!temEntrada || !temSaida) ? 'warn' : ''}" style="border-left-color:var(--border)">
            <div style="font-size:.84rem;font-weight:700;margin-bottom:2px">${esc(nome)}
              <span style="color:var(--text-3);font-weight:400">· cód. ${esc(ig.codIntegracao)}</span>
              ${!temEntrada ? ' <span class="tag err">sem entrada</span>' : ''}
              ${!temSaida ? ' <span class="tag err">sem saída</span>' : ''}
            </div>
            ${ig.parametros.length ? `<div class="qa-tbl-wrap"><table class="qa-tbl" style="margin-top:6px">
                <tr><th>Origem (campo no JSON)</th><th>Destino (campo no formulário)</th><th>Direção</th></tr>
                ${qaOrdenarParametros(ig.parametros).map(p => {
                  const dir = qaDirecaoParam(p.entrada, p.saida);
                  const destino = p.campo
                    ? esc(p.campo) + (p.campoNome && p.campoNome !== p.campo ? ` <span style="color:var(--text-3)">(${esc(p.campoNome)})</span>` : '')
                    : (p.valorFixo ? `<span style="color:var(--text-3)">valor fixo: ${esc(p.valorFixo)}</span>` : '<span class="snap-vazio">—</span>');
                  return `<tr>
                    <td class="mono">${p.parametro ? esc(p.parametro) : '<span class="snap-vazio">—</span>'}</td>
                    <td>${destino}</td>
                    <td><span class="tag ${dir === 'entrada' ? 'ok' : (dir === 'saída' ? 'div' : 'pend')}">${dir}</span></td>
                  </tr>`;
                }).join('')}
              </table></div>` : '<p class="snap-vazio" style="margin-top:4px">sem parâmetros mapeados</p>'}
          </div>`;
        }).join('') : '<p class="snap-vazio">Nenhuma integração.</p>') + '</div>';

      // Ações e condições
      b += `<div class="snap-sec"><span class="qa-sec-head acoes">Ações (${et.acoes.length})</span>` + (et.acoes.length ? `<div class="qa-tbl-wrap"><table class="qa-tbl">
          <tr><th>Ação</th><th>Destino</th><th>Condição</th></tr>
          ${et.acoes.map(a => {
            const destinoTxt = a.etapaSeguinteFim
              ? '<i>fim do fluxo</i>'
              : (a.destinos.length ? esc(a.destinos.map(d => nomePorEtapa[d] || ('etapa ' + d)).join(', ')) : '<span class="snap-vazio">—</span>');
            return `<tr>
              <td>${esc(a.nome)}</td>
              <td>${destinoTxt}</td>
              <td>${a.regras.length ? esc(qaFormatarCondicoes(a.regras)) : '<span class="tag div">sem condição</span>'}</td>
            </tr>`;
          }).join('')}
        </table></div>` : '<p class="snap-vazio">Nenhuma ação configurada.</p>') + '</div>';

      b += '</div></details>';
      return b;
    }

function qaAbrirAlvoDeHash() {
      const hash = location.hash;
      if (!hash || hash.length < 2) return;
      let alvo; try { alvo = document.querySelector(hash); } catch { return; }
      if (!alvo) return;
      let n = alvo;
      while (n) { if (n.tagName === 'DETAILS') n.open = true; n = n.parentElement; }
      alvo.scrollIntoView({ block: 'start' });
    }
return { handlers: { showErr, hideErr, fechar, lista, qaObrigatorio, qaCriterioDataIgualA, qaColetarRelatorio, qaMostrarPilhaIdx, qaNavAnterior, qaNavProximo, qaNavIrPara, abrirQAAvulso, renderServicosQA, toggleServicoQA, atualizarContagemQA, qaIndexarNome, fluxoAchatarServicos, qaGarantirMapaFluxos, qaResolverFluxo, rodarQAAvulso, qaObterEtapasFluxo, qaCarregarEtapa, qaLerEstrutura, qaOrdenarParametros, qaLerIntegracoes, qaFormatarCondicoes, qaAnalisar, qaLinkarEtapas, htmlRelatorioQA, htmlRegrasQA, htmlRastreioFalhas, zipCrc32, criarZipSemCompressao, gerarPlanilhaRastreioXml, nomeArquivoServico, construirXlsxRelatorio, gerarPdfRelatorio, baixarRelatorios, qaReauditar, qaSalvarJson, qaCarregarJson, qaRastreioAplicarFiltros, qaFiltrarRastreioSev, htmlCamposIgnorados, qaFiltrarCamposIgnorar, qaReavaliarIgnorados, qaOrigensCopia, htmlEtapaQA, qaAbrirAlvoDeHash }, relatorio:()=>qaAtual };
}

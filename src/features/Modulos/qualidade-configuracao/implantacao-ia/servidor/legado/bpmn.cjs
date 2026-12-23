'use strict';
// BPMN de um fluxo (XML ou PDF), usado pela ação "gerar BPMN" da Ísis (/api/auditoria/bpmn).
// Trecho portado do servidor do IACTO (Monitoração de API). As dependências chegam por parâmetro.
module.exports = function montar(deps) {
  const { app, auth, actoFetch, auditBearer, normEnv, addLog, escHtml, abrirNavegador, coletarFormulario, coletarGrid, ACTO_PARALELO_MAX } = deps;

  function lista(json) {
    const d = (json && json.data !== undefined) ? json.data : json;
    if (Array.isArray(d)) return d;
    if (d && typeof d === 'object') return Object.values(d).find(v => Array.isArray(v)) || [];
    return [];
  }

  const VOLATEIS = new Set(['ok', 'selecionado', 'selected', '$$hashKey', 'campoAlterado', '_id']);

  function limpar(v) {
    if (Array.isArray(v)) return v.map(limpar);
    if (v && typeof v === 'object') {
      const o = {};
      Object.keys(v).sort().forEach(k => { if (!VOLATEIS.has(k)) o[k] = limpar(v[k]); });
      return o;
    }
    return v;
  }

  // Diff de array por índice mente: inserir um item no meio "muda" todos os
  // seguintes. Indexa cada coleção por uma chave natural para o diff casar
  // item a item, e não posição a posição.
  const CHAVES = ['nome', 'Nome', 'codEstrutura', 'codGrupo', 'codEtapaAcao', 'codFormularioCampo',
                  'codMapeamentoIntegracao', 'codIntegracao', 'descricao', 'id'];

  function chaveNatural(item, i) {
    if (!item || typeof item !== 'object') return String(item);
    for (const k of CHAVES) {
      const v = item[k];
      if (v !== undefined && v !== null && String(v).trim() !== '') return String(v).trim();
    }
    return '#' + i;
  }

  function porChave(arr) {
    const o = {};
    (arr || []).forEach((item, i) => {
      let k = chaveNatural(item, i);
      while (o[k] !== undefined) k += ' *';    // homônimos convivem sem se sobrescrever
      o[k] = limpar(item);
    });
    return o;
  }

  // ────────────────────────────────────────────────────────────────
  //  COLETA
  // ────────────────────────────────────────────────────────────────
  // Coleções da etapa que o ACTO devolve como array e que viram mapa no snapshot.
  // "estruturasInteiroTeor"/"acompanhamento" cobrem a estrutura de Acompanhamento —
  // o objeto INTEIRO da etapa é guardado de todo jeito, então mesmo que o ACTO
  // renomeie ou acrescente uma coleção, ela entra no snapshot e no diff.
  const COLECOES_ETAPA = ['estruturasAdm', 'estruturasExe', 'estruturasInteiroTeor',
                          'GruposAdm', 'GruposExe', 'EtapaAcoes'];

  async function coletarEtapa(bearer, codFluxo, et) {
    const j = await actoFetch(bearer,
      `/api/Etapa/Carregar?codEtapa=${et.codEtapa}&codFluxo=${codFluxo}&sequencia=${et.sequencia || 1}`);
    const bruta = (j && (j.data || j)) || {};
    const etapa = limpar(bruta);
    COLECOES_ETAPA.forEach(k => { if (Array.isArray(bruta[k])) etapa[k] = porChave(bruta[k]); });
    return etapa;
  }

  async function coletar(bearer, svc, opts = {}) {
    const jf = await actoFetch(bearer, '/api/Fluxo/Pesquisar?codFluxo=' + svc.codFluxo);
    const fx = (jf && (jf.data || jf)) || {};

    const etapasFluxo = (Array.isArray(fx.etapas) ? fx.etapas : [])
      .map(e => ({
        codEtapa:      parseInt(e.codEtapa ?? 0, 10) || 0,
        nome:          e.nome || '',
        sequencia:     e.sequencia || 0,
        codFormulario: parseInt(e.codFormulario, 10) || 0,
      }))
      .filter(e => e.nome)
      .sort((a, b) => a.sequencia - b.sequencia);

    // Etapa a etapa, em série — nunca em Promise.all. (As chamadas já passam pela
    // fila do actoFetch; manter o laço sequencial também mantém o log legível.)
    const etapas = {};
    for (const et of etapasFluxo) {
      // somenteEtapas: o desenho (BPMN) só usa nome/sequência/codEtapa, que já
      // vêm em Fluxo/Pesquisar. Um Etapa/Carregar por etapa, em série, num
      // fluxo de 77 etapas estourava os 120 s do nginx (504).
      const detalhe = (et.codEtapa > 0 && !opts.somenteEtapas) ? await coletarEtapa(bearer, svc.codFluxo, et) : {};

      // O vínculo etapa↔formulário mora na ETAPA, não no fluxo: o ACTO grava esse
      // laço por Etapa/Atualizar, e o codFormulario que vem em Fluxo/Pesquisar pode
      // estar zerado ou defasado. Lendo o do fluxo, um serviço parametrizado pela
      // tela da etapa era auditado como "formulário 0" — sem campos e sem integrações.
      const codForm = parseInt(detalhe.codFormulario, 10) || et.codFormulario || 0;
      // semFormularios: quem só quer desenhar o fluxo (BPMN/PDF) não precisa
      // dos campos — e um formulário que o ACTO não consegue listar (HTTP 500
      // em PesquisarCamposComValor) não pode derrubar o diagrama inteiro.
      // Na auditoria a falha continua dura: 500 gravado como "sem campos"
      // viraria alerta falso de mudança.
      const form    = opts.semFormularios
        ? { campos: {}, integracoes: {} }
        : await coletarFormulario(bearer, codForm, et.nome);

      etapas[et.nome] = {
        sequencia: et.sequencia,
        ...detalhe,
        // codEtapa garantido no snapshot: o relatório precisa dele para casar
        // as ações de etapa (destino de retorno/pulo) com a etapa certa.
        codEtapa: parseInt(detalhe.codEtapa, 10) || et.codEtapa || 0,
        codFormulario: codForm,
        campos:      form.campos,
        integracoes: form.integracoes,
        ...(form.erroIntegracoes ? { erroIntegracoes: form.erroIntegracoes } : {}),
      };
    }

    // semGrid: o relatório "Documentação e Processo" não precisa do grid (métrica
    // de auditoria, e a chamada mais lenta do ACTO) — a varredura continua com ele.
    const grid = opts.semGrid
      ? { total: 0, colunas: [], colunasObrig: [], porColuna: {}, totalVazios: 0, ocorrencias: [] }
      : await coletarGrid(bearer, svc.codCatalogo, svc.colunasObrig);

    return {
      time:  new Date().toISOString(),
      fluxo: { codFluxo: svc.codFluxo, nome: fx.nome || '', descricao: fx.descricao || '', ativo: fx.ativo ?? null },
      etapas,
      grid,
    };
  }

  async function resolverFluxo(bearer, codCatalogo) {
    try {
      const hit = lista(await actoFetch(bearer, '/api/Fluxo/PesquisarServicosFluxoPrimeiros'))
        .find(s => String(s.codCatalogo ?? s.codigo) === String(codCatalogo));
      const cod = parseInt(hit && hit.codFluxo, 10);
      if (cod > 0) return cod;
    } catch { /* cai na varredura dos fluxos */ }

    for (const f of lista(await actoFetch(bearer, '/api/Fluxo/PesquisarFluxoPrimeiros'))) {
      const cod = parseInt(f.codFluxo ?? f.codigo, 10);
      if (!(cod > 0)) continue;
      try {
        const jd = await actoFetch(bearer, '/api/Fluxo/Pesquisar?codFluxo=' + cod);
        const fx = (jd && (jd.data || jd)) || {};
        if ((fx.servicos || []).some(s => String(s.codCatalogo) === String(codCatalogo))) return cod;
      } catch { /* fluxo ilegível — segue */ }
    }
    return 0;
  }

  function etapasOrdenadas(dados) {
    return Object.entries((dados && dados.etapas) || {})
      .map(([nome, et]) => ({ nome, sequencia: (et && et.sequencia) || 0, codEtapa: (et && et.codEtapa) || 0 }))
      .sort((a, b) => a.sequencia - b.sequencia);
  }

  // Texto da condição de um grupo de regra: só o VALOR que dispara aquele
  // caminho (ex.: "Aprovado"), sem o nome do campo — seções AND dentro
  // (mesma `condicao`) juntadas com "E", seções OR (condicao diferente)
  // juntadas com "OU". Rótulo no mapa já fica ao lado do desvio/bloqueio da
  // ação em questão, então "Situação = Aprovado" era redundante: o que
  // importa pra quem lê o mapa é a RESPOSTA que leva por ali, não repetir o
  // campo. Mesma fonte de dado do Editor de Formulários com IA
  // (carregarAcoesDoPicker/formatarCondicoes), só que sem o campo.
  function formatarCondicoesEtapa(regras) {
    const secoes = {};
    (regras || []).forEach(rg => {
      const sec = String(rg.condicao ?? 1);
      const valor = rg.formularioCampo?.descValor ?? rg.descValor ?? rg.valor;
      if (valor === undefined || valor === null || valor === '') return;
      (secoes[sec] = secoes[sec] || []).push(String(valor));
    });
    const partes = Object.keys(secoes).sort().map(k => secoes[k].join(' E '));
    return partes.length > 1 ? '(' + partes.join(') OU (') + ')' : (partes[0] || '');
  }

  // Ações de cada etapa: cada GRUPO de regra (codGrupoRegra) é um gateway —
  // mas só quando o grupo tem de fato REGRAS DE CONDIÇÃO configuradas
  // (`ln.regras`). Nem toda etapa condiciona o caminho: uma ação sem
  // nenhuma condição (avançar direto, ou terminar o fluxo sem ramificação)
  // não é uma decisão — é só o fim natural daquele caminho, e não deve virar
  // losango no mapa. Só grupo COM regra vira gateway: destino diferente da
  // etapa seguinte vira aresta extra (retorno ou pulo), rotulada com a
  // CONDIÇÃO (a resposta/valor que leva por ali — ver `formatarCondicoesEtapa`),
  // não mais o nome cru da ação. Grupo com regra mas SEM destino, ou cujo
  // destino não está entre as etapas do fluxo (etapa de outro fluxo, ou
  // removida), vira BLOQUEIO (`bloqueio: true`, `para: null`): a condição
  // pode disparar, mas não leva a lugar nenhum dentro deste desenho —
  // precisa aparecer no mapa (senão o gateway parece só ter uma saída), não
  // pode ser descartada como se não existisse. `sinal` é opcional — sem ele
  // o laço roda até o fim (é o caso de quem não tem teto de tempo).
  async function lerTransicoes(bearer, codFluxo, etapasFluxo, sinal, rotulo) {
    const transicoes = [];
    try {
      const idxPorCodEtapa = {};
      etapasFluxo.forEach((e, i) => { if (e.codEtapa) idxPorCodEtapa[String(e.codEtapa)] = i; });
      // Uma ida ao ACTO por etapa: num fluxo grande é justamente aqui que o
      // tempo estoura. Leitura idempotente → vazão paralela (até
      // ACTO_PARALELO_MAX em voo), resultado guardado por índice e processado
      // na ordem das etapas. O sinal é conferido antes de cada chamada, para
      // não seguir rodando depois de a requisição já ter desistido.
      let falhas = 0, proxima = 0;
      const acoesPorEtapa = new Array(etapasFluxo.length).fill(null);
      const trabalhador = async () => {
        while (proxima < etapasFluxo.length) {
          const i = proxima++;
          const e = etapasFluxo[i];
          if (sinal && sinal.cancelado) return;
          if (!(e.codEtapa > 0)) continue;
          try {
            acoesPorEtapa[i] = lista(await actoFetch(bearer,
              `/api/Etapa/ObterEtapaAcoes?codEtapa=${e.codEtapa}&codFluxo=${codFluxo}`, { paralelo: true }));
          } catch (e3) {
            if (!falhas++) addLog('warn', `Auditoria: falha ao ler ações de etapa de "${rotulo || codFluxo}": ${e3.message}`);
          }
        }
      };
      await Promise.all(Array.from({ length: Math.min(ACTO_PARALELO_MAX, etapasFluxo.length) }, trabalhador));
      if (falhas > 1) addLog('warn', `Auditoria: ${falhas} etapa(s) de "${rotulo || codFluxo}" sem ações lidas — desenho parcial.`);
      for (let i = 0; i < etapasFluxo.length; i++) {
        if (sinal && sinal.cancelado) break;
        const linhas = acoesPorEtapa[i];
        if (!linhas) continue;
        const grupos = {};
        linhas.forEach(ln => {
          const g = String(ln.codGrupoRegra || ((ln.codAcao || 0) + '-' + (ln.ordem || 0)));
          if (!grupos[g]) grupos[g] = { nome: ln.nome || '', destinos: new Set(), regras: [], regrasVistas: new Set() };
          if (ln.codEtapaDestino) grupos[g].destinos.add(String(parseInt(ln.codEtapaDestino, 10) || 0));
          (Array.isArray(ln.regras) ? ln.regras : []).forEach(rg => {
            const k = String(rg.codRegra || (rg.codFormularioCampo + '|' + rg.valor + '|' + rg.condicao));
            if (grupos[g].regrasVistas.has(k)) return;
            grupos[g].regrasVistas.add(k);
            grupos[g].regras.push(rg);
          });
        });
        const marcaBloqueio = (nome) => {
          if (!transicoes.some(t => t.de === i && t.bloqueio && t.nome === nome)) {
            transicoes.push({ de: i, para: null, nome, bloqueio: true });
          }
        };
        for (const g of Object.values(grupos)) {
          if (!g.regras.length) continue;  // sem condição: não é decisão, sem gateway
          const condTxt = formatarCondicoesEtapa(g.regras) || g.nome;
          if (!g.destinos.size) { marcaBloqueio(condTxt); continue; }  // condição sem destino: encerra/trava aqui
          for (const d of g.destinos) {
            const j = idxPorCodEtapa[d];
            if (j === i + 1) continue;               // fluxo normal já desenhado
            if (j === undefined) { marcaBloqueio(condTxt); continue; }  // destino fora do fluxo mapeado
            if (!transicoes.some(t => t.de === i && t.para === j && t.nome === condTxt)) {
              transicoes.push({ de: i, para: j, nome: condTxt });
            }
          }
        }
      }
    } catch (e2) {
      addLog('warn', `Auditoria: falha ao ler ações de etapa de "${rotulo || codFluxo}": ${e2.message}`);
    }
    return transicoes;
  }

  // Bundle do bpmn-js usado dentro do navegador headless. O nome do arquivo
  // muda entre versões, daí a lista de candidatos e o fallback.
  function acharBundleBpmnJs() {
    const path = require('path');
    const fs = require('fs');
    const distDir = path.join(path.dirname(require.resolve('bpmn-js/package.json')), 'dist');
    const candidatos = [
      path.join(distDir, 'bpmn-viewer.production.min.js'),
      path.join(distDir, 'bpmn-viewer.development.js'),
      path.join(distDir, 'bpmn-navigated-viewer.production.min.js'),
    ];
    const achado = candidatos.find(p => fs.existsSync(p));
    if (achado) return achado;
    const arqs = fs.existsSync(distDir) ? fs.readdirSync(distDir).filter(f => f.endsWith('.js')) : [];
    return arqs.length ? path.join(distDir, arqs[0]) : null;
  }

  // O nome do binário muda entre versões do pacote chromium do Alpine
  // (chromium-browser → chromium): tenta a env e os dois nomes conhecidos.
  function acharChromium() {
    const fs = require('fs');
    return [process.env.PUPPETEER_EXECUTABLE_PATH, '/usr/bin/chromium', '/usr/bin/chromium-browser']
      .find(p => p && fs.existsSync(p));
  }

  // XML → SVG, renderizado pelo bpmn-js no navegador headless. `largura` e
  // `altura` dimensionam a viewport: com o layout em linha única o diagrama é
  // largo, e uma viewport pequena faria o `fit-viewport` encolher tudo.
  async function renderizarBpmnSvg(browser, bpmnJsPath, bpmnXml, largura, altura) {
    const fs = require('fs');
    const page = await browser.newPage();
    try {
      const bundle = fs.readFileSync(bpmnJsPath, 'utf8');
      const html = `<!DOCTYPE html><html><head><style>
        html,body{margin:0;padding:0;width:${largura}px;height:${altura}px;overflow:hidden}
        #canvas{width:${largura}px;height:${altura}px}
      </style></head><body>
      <div id="canvas"></div>
      <script>${bundle}<\/script>
      <script>window._bpmnXml = ${JSON.stringify(bpmnXml)};<\/script>
      </body></html>`;
      await page.setContent(html, { waitUntil: 'domcontentloaded' });
      return await page.evaluate(async () => {
        const BpmnViewer = window.BpmnJS || window.bpmnjs || (typeof BpmnJS !== 'undefined' ? BpmnJS : null);
        if (!BpmnViewer) return '';
        const viewer = new BpmnViewer({ container: '#canvas' });
        try {
          await viewer.importXML(window._bpmnXml);
          viewer.get('canvas').zoom('fit-viewport');
          const { svg } = await viewer.saveSVG();
          return svg;
        } catch (e) { return '<!-- erro BPMN: ' + e.message + ' -->'; }
      });
    } finally { await page.close(); }
  }

  // Só o BPMN, como arquivo. Ao contrário do relatório completo, não precisa de
  // Puppeteer (o navegador só existe lá para rasterizar o diagrama em SVG):
  // aqui é coleta + XML, então responde em segundos e não usa o semáforo de
  // `tentarOcuparSlot`/`liberarSlot`.
  app.post('/api/auditoria/bpmn', auth, async (req, res) => {
    const svc = (req.body && req.body.servico) || {};
    const formato = String((req.body && req.body.formato) || 'bpmn').toLowerCase();
    if (!svc.codCatalogo && !svc.codFluxo) {
      return res.status(400).json({ error: 'Informe "servico" com codCatalogo (ou codFluxo).' });
    }
    try {
      const bpmnModdleMod = require('bpmn-moddle');
      const BpmnModdle = bpmnModdleMod.BpmnModdle || bpmnModdleMod.default || bpmnModdleMod;
      const moddle = new BpmnModdle();

      const bearer = await auditBearer(svc.clientId, normEnv(svc.envKey));
      let codFluxo = parseInt(svc.codFluxo, 10) || 0;
      if (!(codFluxo > 0)) codFluxo = await resolverFluxo(bearer, svc.codCatalogo);
      if (!(codFluxo > 0)) throw new Error('Serviço sem fluxo associado no ACTO.');

      const dados = await coletar(bearer, { codFluxo, codCatalogo: svc.codCatalogo, colunasObrig: [] }, { semGrid: true, semFormularios: true, somenteEtapas: true });
      const etapasFluxo = etapasOrdenadas(dados);
      if (!etapasFluxo.length) throw new Error('Fluxo sem etapas para desenhar.');
      const transicoes = await lerTransicoes(bearer, codFluxo, etapasFluxo, null, svc.nome);

      const defs = gerarBpmnXml(moddle, etapasFluxo, svc.nome || 'Processo', transicoes);
      const xml = defs ? await serializarBpmn(moddle, defs) : null;
      if (!xml) throw new Error('Não foi possível gerar o XML do BPMN.');

      const nomeArq = String(svc.nome || ('fluxo-' + codFluxo)).replace(/[^a-zA-Z0-9À-ÿ _-]/g, '_');
      addLog('info', `Auditoria: BPMN gerado para "${svc.nome || codFluxo}" (${etapasFluxo.length} etapa(s), ${transicoes.length} transição(ões) extra, formato ${formato}).`);

      if (formato !== 'pdf') {
        res.set({
          'Content-Type': 'application/xml; charset=utf-8',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(nomeArq)}.bpmn"`,
        });
        return res.send(xml);
      }

      // PDF: página dimensionada ao diagrama, não A4. Com o layout em linha
      // única um fluxo de 20 etapas passa de 3 metros de largura — em A4 fixo
      // ele sairia ilegível ou cortado.
      const dim = dimensoesBpmn(defs);
      const larguraDiagrama = Math.max(900, dim.largura);
      const alturaDiagrama = Math.max(300, dim.altura);
      const bpmnJsPath = acharBundleBpmnJs();
      if (!bpmnJsPath) throw new Error('Bundle bpmn-js não encontrado em node_modules.');
      

      let browser = null;
      try {
        browser = await abrirNavegador();
        const svg = await renderizarBpmnSvg(browser, bpmnJsPath, xml, larguraDiagrama, alturaDiagrama);
        if (!svg) throw new Error('bpmn-js não devolveu o diagrama.');
        const pagina = await browser.newPage();
        await pagina.setContent(
          `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
            body{margin:0;padding:16px;font-family:system-ui,sans-serif}
            h1{font-size:16px;margin:0 0 12px}
            svg{max-width:100%;height:auto}
          </style></head><body>
          <h1>${escHtml(svc.nome || ('Fluxo ' + codFluxo))}</h1>
          ${svg}
          </body></html>`,
          // HTML 100% inline (sem <img>/<script> externo) — `networkidle0`
          // não tem rede nenhuma para esperar, só some se o layout do SVG
          // demorar a estabilizar. `domcontentloaded` + timeout folgado evita
          // o "Timed out after waiting 30000ms" em diagramas grandes.
          { waitUntil: 'domcontentloaded', timeout: 60000 });
        const pdf = await pagina.pdf({
          printBackground: true,
          width: (larguraDiagrama + 60) + 'px',
          height: (alturaDiagrama + 120) + 'px',
          margin: { top: '10mm', bottom: '10mm', left: '10mm', right: '10mm' },
          timeout: 60000,
        });
        await pagina.close();
        res.set({
          'Content-Type': 'application/pdf',
          'Content-Disposition': `attachment; filename="${encodeURIComponent(nomeArq)}.pdf"`,
        });
        // `page.pdf()` devolve Uint8Array (não Buffer) no Puppeteer 25+, e o
        // Express serializa isso como JSON — o arquivo chega corrompido.
        res.send(Buffer.from(pdf));
      } finally {
        if (browser) await browser.close().catch(() => {});
      }
    } catch (e) {
      addLog('warn', `Auditoria: falha ao gerar BPMN — ${e.message}`);
      res.status(502).json({ error: e.message });
    }
  });

  const BPMN_ROT_MAX = 42, BPMN_CHAR_W = 6.4, BPMN_ROT_H = 14;
  const BPMN_FAIXA_H = 22, BPMN_FOLGA = 26;
  // Cores das saídas condicionais: legíveis em fundo branco (PDF) e escuro.
  const BPMN_CORES = ['#d62839', '#2e9e44', '#3a6fd8', '#e8751a', '#8e3fbf',
    '#0e9aa7', '#d6338f', '#9a6324', '#6b8e23', '#b8860b'];

  function rotuloCurtoBpmn(nomes) {
    if (!nomes || !nomes.length) return '';
    const suf = nomes.length > 1 ? ` (+${nomes.length - 1})` : '';
    let base = nomes[0];
    const max = BPMN_ROT_MAX - suf.length;
    if (base.length > max) base = base.slice(0, max - 1).trimEnd() + '…';
    return base + suf;
  }

  // Tamanho real do desenho (formas, pontos e rótulos) — a página do PDF é
  // dimensionada por ele; com faixas de arcos a altura varia por fluxo.
  function dimensoesBpmn(defs) {
    let largura = 0, altura = 0;
    const plane = defs && defs.diagrams && defs.diagrams[0] && defs.diagrams[0].plane;
    ((plane && plane.planeElement) || []).forEach(el => {
      const bs = [el.bounds, el.label && el.label.bounds].filter(Boolean);
      bs.forEach(b => { largura = Math.max(largura, b.x + b.width); altura = Math.max(altura, b.y + b.height); });
      (el.waypoint || []).forEach(p => { largura = Math.max(largura, p.x); altura = Math.max(altura, p.y); });
    });
    return { largura: Math.ceil(largura + 40), altura: Math.ceil(altura + 40) };
  }

  // Constrói BPMN XML (start → task1 → … → end) via bpmn-moddle. Layout em
  // LINHA ÚNICA: o diagrama cresce para a direita e nunca quebra. Antes ele
  // quebrava a cada 6 elementos para caber no A4 paisagem, o que picotava o
  // fluxo em faixas e dificultava a leitura — quem consome é um modelador (que
  // rola) ou um PDF com página dimensionada ao diagrama.
  // `transicoes` = ações de etapa com destino fora da sequência (retorno/pulo):
  // [{ de, para, nome }] com índices de etapa (0-based) — viram arestas extras
  // rotuladas com a condição: pulos em faixas acima da linha, retornos abaixo.
  function gerarBpmnXml(moddle, etapas, nomeProcesso, transicoes = []) {
    if (!etapas || etapas.length === 0) return null;

    const TASK_W = 120, TASK_H = 80, EVENT_R = 18;
    const SLOT_W = 170, X0 = 40;

    // IDs únicos
    const procId = 'Process_1';
    const startId = 'StartEvent_1';
    const endId = 'EndEvent_1';
    const taskIds = etapas.map((_, i) => `Task_${i + 1}`);
    const flowIds = [];

    // Montar sequência: start → task0 → task1 → … → end
    const allNodes = [startId, ...taskIds, endId];
    for (let i = 0; i < allNodes.length - 1; i++) {
      flowIds.push(`Flow_${i + 1}`);
    }

    // Construir XML manualmente com bpmn-moddle (cria instâncias tipadas)
    const defs = moddle.create('bpmn:Definitions', {
      id: 'Definitions_1',
      targetNamespace: 'http://bpmn.io/schema/bpmn',
    });

    const process = moddle.create('bpmn:Process', { id: procId, isExecutable: false });
    const startEvent = moddle.create('bpmn:StartEvent', { id: startId, name: 'Início' });
    const endEvent = moddle.create('bpmn:EndEvent', { id: endId, name: 'Fim' });

    const tasks = etapas.map((et, i) => moddle.create('bpmn:Task', { id: taskIds[i], name: et.nome }));

    // Sequence flows
    const flows = [];
    for (let i = 0; i < allNodes.length - 1; i++) {
      const sf = moddle.create('bpmn:SequenceFlow', { id: flowIds[i] });
      flows.push(sf);
    }

    // Atribuir sourceRef/targetRef nos flows
    const allElements = [startEvent, ...tasks, endEvent];
    for (let i = 0; i < flows.length; i++) {
      flows[i].sourceRef = allElements[i];
      flows[i].targetRef = allElements[i + 1];
    }

    // outgoing/incoming
    for (let i = 0; i < allElements.length; i++) {
      if (i > 0) allElements[i].incoming = [flows[i - 1]];
      if (i < flows.length) allElements[i].outgoing = [flows[i]];
    }

    // Ações com destino fora da sequência: retorno ou pulo de etapa. Várias
    // condições entre o MESMO par de etapas viram UM arco só — num fluxo de
    // 77 etapas eram 365 setas, a maioria repetindo o mesmo trajeto. O rótulo
    // mostra a primeira condição e "(+n)"; a lista inteira vai na
    // documentação do fluxo (visível em qualquer modelador).
    const porPar = new Map();
    (transicoes || []).forEach(t => {
      if (!tasks[t.de] || !tasks[t.para]) return;   // bloqueio (para null) não tem destino no desenho
      const k = t.de + '>' + t.para;
      if (!porPar.has(k)) porPar.set(k, { de: t.de, para: t.para, nomes: [] });
      const n = String(t.nome || '').trim();
      if (n && !porPar.get(k).nomes.includes(n)) porPar.get(k).nomes.push(n);
    });
    const paresTransicao = [...porPar.values()].map((t, k) => {
      const src = tasks[t.de], tgt = tasks[t.para];
      const sf = moddle.create('bpmn:SequenceFlow', { id: 'FlowAcao_' + (k + 1), name: rotuloCurtoBpmn(t.nomes) });
      if (t.nomes.length > 1 || (t.nomes[0] || '').length > BPMN_ROT_MAX) {
        sf.documentation = [moddle.create('bpmn:Documentation', { text: t.nomes.join('\n') })];
      }
      sf.sourceRef = src; sf.targetRef = tgt;
      src.outgoing = [...(src.outgoing || []), sf];
      tgt.incoming = [...(tgt.incoming || []), sf];
      return { sf, t };
    });

    process.flowElements = [startEvent, ...tasks, endEvent, ...flows, ...paresTransicao.map(p => p.sf)];
    defs.rootElements = [process];

    // BPMNDI — etapas numa linha só; pulos (para a frente) correm em faixas
    // ACIMA da linha, retornos em faixas ABAIXO. Cada arco ganha a primeira
    // faixa em que nem a linha nem o rótulo encostam em outro, e um ponto de
    // encaixe próprio na borda da etapa — antes todos saíam do mesmo ponto e
    // dividiam 4 faixas, virando um borrão ilegível em fluxo grande.
    const diagram = moddle.create('bpmndi:BPMNDiagram', { id: 'BPMNDiagram_1' });
    const plane = moddle.create('bpmndi:BPMNPlane', { id: 'BPMNPlane_1', bpmnElement: process });

    const cxDe = i => X0 + i * SLOT_W + SLOT_W / 2;   // i = posição em allElements
    const cxEtapa = e => cxDe(e + 1);

    // Pontos de encaixe por (etapa, lado). Ordem que minimiza cruzamento:
    // arcos para a esquerda do mais perto ao mais longe, depois auto-retorno,
    // depois arcos para a direita do mais longe ao mais perto — assim o arco
    // mais longo (faixa mais externa) sai pelo ponto mais interno.
    const encaixes = {};
    const arcos = paresTransicao.map(({ sf, t }) => {
      const lado = t.para > t.de ? 'cima' : 'baixo';
      const a = { sf, t, lado, sx: 0, tx: 0 };
      [[t.de, t.para, 'sx'], [t.para, t.de, 'tx']].forEach(([aqui, outro, campo]) => {
        const k = aqui + '|' + lado;
        (encaixes[k] = encaixes[k] || []).push({ a, campo, outroX: cxEtapa(outro), aquiX: cxEtapa(aqui) });
      });
      return a;
    });
    Object.values(encaixes).forEach(lst => {
      const cx = lst[0].aquiX;
      const esq = lst.filter(p => p.outroX < cx).sort((p, q) => q.outroX - p.outroX);
      const mesmo = lst.filter(p => p.outroX === cx);
      const dir = lst.filter(p => p.outroX > cx).sort((p, q) => q.outroX - p.outroX);
      const ordem = [...esq, ...mesmo, ...dir];
      const util = TASK_W * 0.84;
      ordem.forEach((p, k) => { p.a[p.campo] = Math.round(cx - util / 2 + (k + 1) * util / (ordem.length + 1)); });
    });

    // Faixas: arcos curtos perto da linha, longos por fora. A ocupação
    // horizontal inclui o rótulo (numa linha, de largura estimada), que pode
    // ser mais largo que o próprio trecho entre etapas vizinhas.
    const faixas = { cima: [], baixo: [] };
    arcos
      .map(a => {
        const x1 = Math.min(a.sx, a.tx), x2 = Math.max(a.sx, a.tx);
        a.rotW = a.sf.name ? Math.ceil(a.sf.name.length * BPMN_CHAR_W) + 8 : 0;
        a.meio = (x1 + x2) / 2;
        a.ocupa = [Math.min(x1, a.meio - a.rotW / 2) - 8, Math.max(x2, a.meio + a.rotW / 2) + 8];
        return a;
      })
      .sort((a, b) => (Math.abs(a.tx - a.sx) - Math.abs(b.tx - b.sx)) || (a.ocupa[0] - b.ocupa[0]))
      .forEach(a => {
        const lst = faixas[a.lado];
        let n = lst.findIndex(f => f.every(([i1, i2]) => a.ocupa[1] <= i1 || a.ocupa[0] >= i2));
        if (n < 0) { n = lst.length; lst.push([]); }
        lst[n].push(a.ocupa);
        a.faixa = n;
      });

    // Cor por saída, contada dentro da etapa de origem. O deslocamento por
    // etapa faz etapas vizinhas começarem em cores diferentes.
    const saidasPorEtapa = {};
    arcos
      .slice()
      .sort((a, b) => (a.t.de - b.t.de) || (a.t.para - b.t.para))
      .forEach(a => {
        const k = (saidasPorEtapa[a.t.de] = (saidasPorEtapa[a.t.de] || 0) + 1) - 1;
        a.cor = BPMN_CORES[(a.t.de * 3 + k) % BPMN_CORES.length];
      });

    const Y0 = 40 + (faixas.cima.length ? BPMN_FOLGA + faixas.cima.length * BPMN_FAIXA_H : 0) + TASK_H / 2;
    const centro = i => ({ cx: cxDe(i), cy: Y0 });

    const shapes = allElements.map((el, i) => {
      const { cx, cy } = centro(i);
      const ehEvento = el === startEvent || el === endEvent;
      const w = ehEvento ? EVENT_R * 2 : TASK_W;
      const h = ehEvento ? EVENT_R * 2 : TASK_H;
      return moddle.create('bpmndi:BPMNShape', {
        id: el.id + '_di', bpmnElement: el,
        bounds: moddle.create('dc:Bounds', { x: cx - w / 2, y: cy - h / 2, width: w, height: h }),
      });
    });

    // Linha única: toda seta da sequência é horizontal.
    const edges = [];
    for (let i = 0; i < flows.length; i++) {
      const sb = shapes[i].bounds, tb = shapes[i + 1].bounds;
      edges.push(moddle.create('bpmndi:BPMNEdge', {
        id: flowIds[i] + '_di', bpmnElement: flows[i],
        waypoint: [
          moddle.create('dc:Point', { x: sb.x + sb.width, y: centro(i).cy }),
          moddle.create('dc:Point', { x: tb.x, y: centro(i + 1).cy }),
        ],
      }));
    }

    // Rótulo acima da própria linha, dentro da faixa, numa linha só: sem
    // `label.bounds` o bpmn-js quebra o texto numa caixa de 90 px perto do
    // meio da seta, e rótulos vizinhos se empilham.
    const acaoEdges = arcos.map(a => {
      const topoEtapa = Y0 - TASK_H / 2, baseEtapa = Y0 + TASK_H / 2;
      const y0 = a.lado === 'cima' ? topoEtapa : baseEtapa;
      const faixaY = a.lado === 'cima'
        ? topoEtapa - BPMN_FOLGA - a.faixa * BPMN_FAIXA_H
        : baseEtapa + BPMN_FOLGA + a.faixa * BPMN_FAIXA_H;
      const edge = moddle.create('bpmndi:BPMNEdge', {
        id: a.sf.id + '_di', bpmnElement: a.sf,
        waypoint: [
          moddle.create('dc:Point', { x: a.sx, y: y0 }),
          moddle.create('dc:Point', { x: a.sx, y: faixaY }),
          moddle.create('dc:Point', { x: a.tx, y: faixaY }),
          moddle.create('dc:Point', { x: a.tx, y: y0 }),
        ],
      });
      if (a.rotW) {
        edge.label = moddle.create('bpmndi:BPMNLabel', {
          bounds: moddle.create('dc:Bounds', {
            x: Math.round(a.meio - a.rotW / 2), y: faixaY - BPMN_ROT_H - 1, width: a.rotW, height: BPMN_ROT_H,
          }),
        });
      }
      // Etapa com saída condicional tem mais de uma saída (a sequência
      // continua sendo a outra): cada saída ganha uma cor, e rótulo e linha
      // usam a mesma para se ler qual condição leva aonde.
      if (a.cor) {
        edge.set('color:border-color', a.cor);
        edge.set('bioc:stroke', a.cor);
        if (edge.label) edge.label.set('color:color', a.cor);
      }
      return edge;
    });

    plane.planeElement = [...shapes, ...edges, ...acaoEdges];
    diagram.plane = plane;
    defs.diagrams = [diagram];

    // Serializar — retorna as definições para serialização async pelo chamador
    try {
      return defs;
    } catch (_) { return null; }
  }

  // Serializa definições BPMN para XML (async)
  async function serializarBpmn(moddle, defs) {
    try {
      const { xml } = await moddle.toXML(defs, { format: true });
      return xml;
    } catch (e) {
      addLog('warn', 'Auditoria relatório: falha ao serializar BPMN — ' + e.message);
      return null;
    }
  }

  // Quebra um texto em linhas de no máximo `maxChars`, sem cortar palavra ao
  // meio — usado para caber o nome da etapa dentro da caixa de tarefa sem
  // estourar a largura. Não mede a fonte de verdade (SVG não tem medida de
  // texto síncrona fora do navegador): `maxChars` é um número calibrado para a
  // largura/tamanho de fonte fixos deste diagrama, não um cálculo genérico.
  function quebrarLinhas(texto, maxChars, maxLinhas) {
    const palavras = String(texto || '').trim().split(/\s+/);
    const linhas = [];
    let atual = '';
    for (const p of palavras) {
      const tentativa = atual ? `${atual} ${p}` : p;
      if (tentativa.length > maxChars && atual) {
        linhas.push(atual);
        atual = p;
      } else {
        atual = tentativa;
      }
      if (linhas.length >= maxLinhas) break;
    }
    if (atual && linhas.length < maxLinhas) linhas.push(atual);
    // Linha final reticenciada se sobrou texto além do que coube.
    if (linhas.length === maxLinhas) {
      const usado = linhas.join(' ').length;
      if (usado < texto.trim().length) {
        linhas[maxLinhas - 1] = linhas[maxLinhas - 1].replace(/.{0,3}$/, '') + '...';
      }
    }
    return linhas;
  }


  return {  };
};

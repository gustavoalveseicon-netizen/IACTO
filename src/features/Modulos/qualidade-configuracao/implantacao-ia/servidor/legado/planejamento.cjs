// Portado do servidor do IACTO: plano de implantação em Word.
'use strict';
// ── Documento de arquitetura e planejamento de implantação (Ísis) ──────────
// A Ísis (Implantação IA) devolve um plano em JSON; aqui ele vira um .docx no
// molde dos planos da governança (PLANO_PG + PLANO_SRV): capa com objetivo,
// contrato e histórico; arquitetura (serviços, domínios BD, integrações,
// agrupamentos); EAP e cronograma; um plano de configuração por serviço
// (especificação por etapa, BPMN, layout do formulário e protótipo de tela);
// anexos de monitoramento, pendências e levantamento. Os desenhos vêm de
// planoDiagramas.js; o pacote .zip leva também os .bpmn editáveis.
//
// O JSON vem de um modelo de linguagem: é conteúdo não confiável. Nada dele
// vira marcação — todo texto passa por `xmlTexto`, e os tamanhos são podados
// antes de montar (um plano gigante não pode segurar o processo do hub).
const JSZip = require('jszip');
const { diagramaBpmn, prototipoTela } = require('./planoDiagramas.cjs');

const LIM = {
  texto: 4000, curto: 300, lista: 60, servicos: 30, etapas: 25, abas: 25,
  campos: 80, eap: 40, acoes: 40, total: 400000,
};

const CTRL_INVALIDO = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\uFFFE\uFFFF]/g;
function txt(v, max = LIM.texto) {
  if (v == null) return '';
  const s = (typeof v === 'string' ? v : (typeof v === 'number' || typeof v === 'boolean') ? String(v) : '')
    .replace(CTRL_INVALIDO, '').trim();
  return s.length > max ? s.slice(0, max - 1) + '…' : s;
}
const lista = (v, max = LIM.lista) => (Array.isArray(v) ? v.slice(0, max) : []);
const listaTxt = (v, max = LIM.lista, tam = LIM.texto) => lista(v, max).map(x => txt(x, tam)).filter(Boolean);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

function xmlTexto(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// Normaliza e poda o plano inteiro. Campo ausente vira vazio; o documento
// mostra "a definir" onde a informação faltou em vez de inventar.
function normalizarPlano(bruto) {
  const p = obj(bruto);
  const prog = obj(p.programa);
  const arq = obj(p.arquitetura);
  const tipos = new Set(['externo', 'interno', 'agrupado', 'bd', 'painel', 'integracao']);
  return {
    programa: {
      nome: txt(prog.nome, LIM.curto) || 'Projeto de implantação',
      sigla: txt(prog.sigla, 40),
      objetivo: txt(prog.objetivo),
      contextualizacao: listaTxt(prog.contextualizacao, 20),
      publicoAlvo: txt(prog.publicoAlvo, LIM.curto),
    },
    arquitetura: {
      visao: listaTxt(arq.visao, 20),
      dominios: lista(arq.dominios).map(d => ({
        nome: txt(obj(d).nome, LIM.curto), descricao: txt(obj(d).descricao), chave: txt(obj(d).chave, LIM.curto),
        alimentadoPor: txt(obj(d).alimentadoPor, LIM.curto),
      })).filter(d => d.nome),
      integracoes: lista(arq.integracoes).map(i => ({
        nome: txt(obj(i).nome, LIM.curto), sentido: txt(obj(i).sentido, 80), uso: txt(obj(i).uso),
        servicos: txt(obj(i).servicos, LIM.curto),
      })).filter(i => i.nome),
      agrupamentos: lista(arq.agrupamentos).map(a => ({
        origem: txt(obj(a).origem, LIM.curto), destino: txt(obj(a).destino, LIM.curto),
        etapa: txt(obj(a).etapa, LIM.curto), regra: txt(obj(a).regra),
      })).filter(a => a.origem && a.destino),
    },
    eap: lista(p.eap, LIM.eap).map(ini => ({
      id: txt(obj(ini).id, 20), nome: txt(obj(ini).nome, LIM.curto),
      acoes: lista(obj(ini).acoes, LIM.acoes).map(a => ({
        id: txt(obj(a).id, 20), nome: txt(obj(a).nome, LIM.curto), responsavel: txt(obj(a).responsavel, 80),
        status: txt(obj(a).status, 40) || 'a realizar', prazo: txt(obj(a).prazo, 40), comentario: txt(obj(a).comentario, 600),
      })).filter(a => a.nome),
    })).filter(i => i.nome),
    servicos: lista(p.servicos, LIM.servicos).map(s0 => {
      const s = obj(s0);
      const tipo = txt(s.tipo, 20).toLowerCase();
      return {
        nome: txt(s.nome, LIM.curto) || 'Serviço sem nome',
        tipo: tipos.has(tipo) ? tipo : 'interno',
        publico: txt(s.publico, LIM.curto),
        contextualizacao: txt(s.contextualizacao),
        macrofluxo: txt(s.macrofluxo),
        especificacao: listaTxt(s.especificacao, 20),
        etapas: lista(s.etapas, LIM.etapas).map(e0 => {
          const e = obj(e0);
          return {
            nome: txt(e.nome, 120).toUpperCase() || 'ETAPA',
            executores: txt(e.executores, 600),
            regras: listaTxt(e.regras, 30, 1200),
            encaminhamentos: listaTxt(e.encaminhamentos, 15, 400),
            sigilosa: e.sigilosa === true,
          };
        }),
        formulario: lista(s.formulario, LIM.abas).map(a => ({
          aba: txt(obj(a).aba, 120).toUpperCase(),
          campos: listaTxt(obj(a).campos, LIM.campos, 200),
        })).filter(a => a.aba),
        dominiosIntegracoes: listaTxt(s.dominiosIntegracoes, 20, 800),
      };
    }),
    apontamentos: lista(p.apontamentos).map(a => ({
      servico: txt(obj(a).servico, LIM.curto), descricao: txt(obj(a).descricao, 800), responsavel: txt(obj(a).responsavel, 80),
    })).filter(a => a.descricao),
    pendencias: listaTxt(p.pendencias, 40, 800),
    riscos: lista(p.riscos, 30).map(r => ({ risco: txt(obj(r).risco, 600), mitigacao: txt(obj(r).mitigacao, 600) }))
      .filter(r => r.risco),
  };
}

const TIPO_ROTULO = {
  externo: 'Externo (portal do cidadão/empresa)', interno: 'Interno (agente público)',
  agrupado: 'Agrupado (aberto a partir de outro serviço)', bd: 'Serviço BD (cadastro/domínio)',
  painel: 'Painel de indicadores', integracao: 'Integração',
};

// ── Primitivas WordprocessingML ────────────────────────────────────────────
const COR_CAB = '1F3864';
const COR_ZEBRA = 'EEF2F8';

function run(t, o = {}) {
  const rpr = [o.b ? '<w:b/>' : '', o.i ? '<w:i/>' : '', o.cor ? `<w:color w:val="${o.cor}"/>` : '',
    o.sz ? `<w:sz w:val="${o.sz}"/><w:szCs w:val="${o.sz}"/>` : ''].join('');
  const partes = String(t).split('\n');
  return partes.map((pt, i) => (i ? '<w:r><w:br/></w:r>' : '')
    + `<w:r>${rpr ? `<w:rPr>${rpr}</w:rPr>` : ''}<w:t xml:space="preserve">${xmlTexto(pt)}</w:t></w:r>`).join('');
}
function par(conteudo, o = {}) {
  const ppr = [o.estilo ? `<w:pStyle w:val="${o.estilo}"/>` : '', o.quebra ? '<w:pageBreakBefore/>' : '',
    o.alinhar ? `<w:jc w:val="${o.alinhar}"/>` : '', o.antes != null ? `<w:spacing w:before="${o.antes}" w:after="${o.depois || 120}"/>` : ''].join('');
  const corpo = typeof conteudo === 'string' ? run(conteudo, o) : (conteudo || []).join('');
  return `<w:p>${ppr ? `<w:pPr>${ppr}</w:pPr>` : ''}${corpo}</w:p>`;
}
const titulo = (n, t, quebra) => par(t, { estilo: 'Titulo' + n, quebra });
const marcador = (t) => par(t, { estilo: 'Marcador' });
const vazioOu = (t, alt = 'A definir.') => t || alt;

function celula(conteudo, largura, o = {}) {
  const sombra = o.cab ? `<w:shd w:val="clear" w:color="auto" w:fill="${COR_CAB}"/>`
    : o.zebra ? `<w:shd w:val="clear" w:color="auto" w:fill="${COR_ZEBRA}"/>` : '';
  const pars = Array.isArray(conteudo) ? conteudo : [conteudo];
  // Só objeto `{xml}` (montado aqui) entra cru; string é SEMPRE texto — um
  // texto da IA que comece com "<w:p" não pode virar marcação.
  const corpo = pars.map(c => (c && typeof c === 'object' && typeof c.xml === 'string' ? c.xml
    : par(String(c), { b: o.cab || o.b, cor: o.cab ? 'FFFFFF' : undefined, sz: 18, estilo: 'Tabela' }))).join('') || '<w:p/>';
  return `<w:tc><w:tcPr><w:tcW w:w="${largura}" w:type="dxa"/>${sombra}</w:tcPr>${corpo}</w:tc>`;
}
// `cabecalho` nulo = tabela de rótulos (capa): a primeira coluna faz o papel
// do cabeçalho, como no molde dos planos.
function tabela(cabecalho, linhas, larguras) {
  const grid = larguras.map(w => `<w:gridCol w:w="${w}"/>`).join('');
  const borda = (l) => `<w:${l} w:val="single" w:sz="4" w:space="0" w:color="A6B3C9"/>`;
  const cab = cabecalho
    ? `<w:tr><w:trPr><w:tblHeader/></w:trPr>${cabecalho.map((c, i) => celula(c, larguras[i], { cab: true })).join('')}</w:tr>` : '';
  const corpo = linhas.map((l, n) => `<w:tr><w:trPr><w:cantSplit/></w:trPr>${l.map((c, i) => celula(c, larguras[i],
    { cab: !cabecalho && i === 0, zebra: !!cabecalho && n % 2 === 1 })).join('')}</w:tr>`).join('');
  return `<w:tbl><w:tblPr><w:tblW w:w="${larguras.reduce((a, b) => a + b, 0)}" w:type="dxa"/>`
    + `<w:tblBorders>${['top', 'left', 'bottom', 'right', 'insideH', 'insideV'].map(borda).join('')}</w:tblBorders>`
    + `<w:tblCellMar><w:left w:w="80" w:type="dxa"/><w:right w:w="80" w:type="dxa"/></w:tblCellMar></w:tblPr>`
    + `<w:tblGrid>${grid}</w:tblGrid>${cab}${corpo}</w:tbl>` + par('');
}

// ── Documento ──────────────────────────────────────────────────────────────
function siglaCliente(nome) {
  const ignorar = new Set(['de', 'da', 'do', 'das', 'dos', 'e']);
  const s = String(nome || '').split(/\s+/).filter(w => w && !ignorar.has(w.toLowerCase()))
    .map(w => w[0]).join('').toUpperCase().replace(/[^A-Z0-9]/g, '');
  return s.slice(0, 8);
}
function nomeArquivo(plano, meta, hoje) {
  const d = `${hoje.getFullYear()}_${String(hoje.getMonth() + 1).padStart(2, '0')}_${String(hoje.getDate()).padStart(2, '0')}`;
  const base = `PLANO_PG ${plano.programa.nome}` + (siglaCliente(meta.cliente) ? `_${siglaCliente(meta.cliente)}` : '') + `_${d}`;
  return base.replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_').replace(/\s+/g, ' ').slice(0, 150) + '.docx';
}

// Imagem inline: PNG como principal (todo leitor de .docx entende) e o SVG na
// extensão svgBlip, que o Word 365 usa para desenhar nítido em qualquer zoom.
const EMU_PX = 9525, EMU_LARG_MAX = 6120000, EMU_ALT_MAX = 8200000;
function imagemInline(f, n, descr) {
  let cx = f.w * EMU_PX, cy = f.h * EMU_PX;
  const k = Math.min(1, EMU_LARG_MAX / cx, EMU_ALT_MAX / cy);
  cx = Math.round(cx * k); cy = Math.round(cy * k);
  const svg = f.ridSvg ? `<a:extLst><a:ext uri="{96DAC541-7B7A-43D3-8B79-37D633B846F1}"><asvg:svgBlip xmlns:asvg="http://schemas.microsoft.com/office/drawing/2016/SVG/main" r:embed="${f.ridSvg}"/></a:ext></a:extLst>` : '';
  return `<w:p><w:pPr><w:keepNext/><w:jc w:val="center"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">`
    + `<wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${n}" name="Figura ${n}" descr="${xmlTexto(descr)}"/>`
    + '<wp:cNvGraphicFramePr><a:graphicFrameLocks xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main" noChangeAspect="1"/></wp:cNvGraphicFramePr>'
    + '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'
    + `<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="${n}" name="figura${n}.png"/><pic:cNvPicPr/></pic:nvPicPr>`
    + `<pic:blipFill><a:blip r:embed="${f.ridPng}">${svg}</a:blip><a:stretch><a:fillRect/></a:stretch></pic:blipFill>`
    + `<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>`
    + '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
}

function montarCorpo(plano, meta, hoje, figuras = []) {
  const dataBr = hoje.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const P = plano.programa;
  const A = plano.arquitetura;
  const out = [];
  const W = 9638; // largura útil A4 com margens de 2 cm, em dxa

  // Capa
  out.push(par(vazioOu(meta.cliente, ''), { alinhar: 'center', b: true, sz: 24, antes: 1800 }));
  out.push(par(P.nome.toUpperCase(), { alinhar: 'center', b: true, sz: 40, cor: COR_CAB, antes: 600 }));
  out.push(par('PLANO DE ARQUITETURA E IMPLANTAÇÃO', { alinhar: 'center', b: true, sz: 28, antes: 200 }));
  out.push(par(''));
  out.push(tabela(null, [
    ['Objetivo', 'O objetivo deste documento é apresentar a arquitetura e o plano de implantação de: ' + P.nome
      + (P.objetivo ? '\n' + P.objetivo : '')],
    // Contrato/contratada saíram do formulário; planos antigos salvos em .json
    // ainda os trazem e continuam aparecendo.
    ...(meta.contrato || meta.contratada ? [['Contrato', vazioOu(meta.contrato, 'A informar')
      + (meta.cliente ? '\nContratante: ' + meta.cliente : '') + (meta.contratada ? '\nContratada: ' + meta.contratada : '')]]
      : meta.cliente ? [['Contratante', meta.cliente]] : []),
    ...(meta.lei || meta.carta ? [['Referências', [meta.lei ? 'Lei municipal: ' + (meta.leiTitulo ? meta.leiTitulo + ' — ' : '') + meta.lei : '',
      meta.carta ? 'Carta de serviço: ' + meta.carta : ''].filter(Boolean).join('\n')]] : []),
    ['Público-alvo', vazioOu(P.publicoAlvo, 'Gestores e técnicos da contratada e da contratante')],
  ], [2000, W - 2000]));
  out.push(par('Histórico de Revisões', { b: true, antes: 240 }));
  // V.100 é a elaboração; cada ajuste pedido depois vira V.101, V.102…
  const revs = [{ data: meta.criadoEm || dataBr, descricao: 'Elaboração do documento (rascunho gerado pela Ísis a partir do levantamento)',
    responsavel: meta.criadoPor }, ...meta.revisoes];
  out.push(tabela(['Versão - Data', 'Descrição', 'Responsável', 'Status'], revs.map((r, i) => [
    `V.${100 + i} – ${r.data || dataBr}`, r.descricao || 'Ajuste do planejamento',
    vazioOu(r.responsavel || meta.responsavel, 'A definir'), i === revs.length - 1 ? 'Em construção' : 'Revisada',
  ]), [1900, 4000, 2138, 1600]));

  // Sumário: campo TOC — o Word pergunta se atualiza ao abrir (updateFields).
  out.push(par('Sumário', { b: true, sz: 28, quebra: true }));
  out.push('<w:p><w:r><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:instrText xml:space="preserve"> TOC \\o "1-3" \\h \\z \\u </w:instrText></w:r>'
    + '<w:r><w:fldChar w:fldCharType="separate"/></w:r>' + run('Clique com o botão direito e escolha "Atualizar campo" para montar o sumário.', { i: true })
    + '<w:r><w:fldChar w:fldCharType="end"/></w:r></w:p>');

  // 1. Introdução
  out.push(titulo(1, '1. INTRODUÇÃO', true));
  out.push(titulo(2, '1.1. CONTEXTUALIZAÇÃO'));
  if (P.contextualizacao.length) P.contextualizacao.forEach((t, i) => out.push(par(`${i + 1}. ${t}`)));
  else out.push(par('A definir com os gestores da área demandante.'));

  // 2. Arquitetura
  out.push(titulo(1, '2. ARQUITETURA DE IMPLANTAÇÃO', true));
  out.push(titulo(2, '2.1. VISÃO GERAL'));
  if (A.visao.length) A.visao.forEach(t => out.push(par(t)));
  else out.push(par('A definir.'));
  out.push(titulo(2, '2.2. MAPA DE SERVIÇOS'));
  out.push(plano.servicos.length ? tabela(['#', 'Serviço', 'Tipo', 'Executores / público', 'Etapas'],
    plano.servicos.map((s, i) => [String(i + 1).padStart(2, '0'), s.nome, TIPO_ROTULO[s.tipo], vazioOu(s.publico),
      s.etapas.map(e => e.nome).join(' → ') || 'A definir']), [500, 2500, 1700, 2200, 2738]) : par('Nenhum serviço definido.'));
  out.push(titulo(2, '2.3. DOMÍNIOS DE DADOS (SERVIÇOS BD)'));
  out.push(A.dominios.length ? tabela(['Domínio / BD', 'Conteúdo', 'Chave', 'Alimentado por'],
    A.dominios.map(d => [d.nome, vazioOu(d.descricao), vazioOu(d.chave, '—'), vazioOu(d.alimentadoPor, '—')]),
    [2200, 3900, 1400, 2138]) : par('Não há domínio próprio previsto.'));
  out.push(titulo(2, '2.4. INTEGRAÇÕES'));
  out.push(A.integracoes.length ? tabela(['Integração', 'Sentido', 'Uso', 'Serviços'],
    A.integracoes.map(i => [i.nome, vazioOu(i.sentido, '—'), vazioOu(i.uso), vazioOu(i.servicos, '—')]),
    [2000, 1300, 4000, 2338]) : par('Não há integração prevista.'));
  out.push(titulo(2, '2.5. AGRUPAMENTO DE SERVIÇOS'));
  out.push(A.agrupamentos.length ? tabela(['Serviço de origem (pai)', 'Serviço aberto (filho)', 'Etapa', 'Regra'],
    A.agrupamentos.map(a => [a.origem, a.destino, vazioOu(a.etapa, '—'), vazioOu(a.regra)]),
    [2300, 2300, 1500, 3538]) : par('Não há serviço agrupado previsto.'));

  // 3. Plano estratégico
  out.push(titulo(1, '3. PLANO ESTRATÉGICO', true));
  out.push(titulo(2, '3.1. ESTRUTURA ANALÍTICA DO PROJETO (EAP)'));
  out.push(par(`OBJETIVO: ${P.nome}` + (P.objetivo ? ' — ' + P.objetivo : ''), { b: true }));
  if (plano.eap.length) {
    plano.eap.forEach(ini => {
      out.push(par(`${ini.id ? ini.id + ' ' : ''}${ini.nome}`, { b: true, estilo: 'Marcador' }));
      ini.acoes.forEach(a => out.push(par(`${a.id ? a.id + ' ' : ''}${a.nome}`, { estilo: 'Marcador2' })));
    });
  } else out.push(par('A definir.'));
  out.push(titulo(2, '3.2. CRONOGRAMA'));
  const linhasCron = [];
  plano.eap.forEach(ini => {
    linhasCron.push(['INI', ini.id, ini.nome, '', '', '', '']);
    ini.acoes.forEach(a => linhasCron.push(['AÇÃO', a.id, a.nome, a.status, vazioOu(a.prazo, '—'), vazioOu(a.responsavel, '—'), a.comentario]));
  });
  out.push(linhasCron.length ? tabela(['Tópico', 'ID', 'Iniciativas e ações', 'Status', 'Data', 'Responsável', 'Comentários'],
    linhasCron, [700, 800, 2900, 1000, 1000, 1200, 2038]) : par('A definir.'));

  // 4. Plano de configuração por serviço
  out.push(titulo(1, '4. PLANO DE CONFIGURAÇÃO DOS SERVIÇOS', true));
  out.push(par(plano.servicos.length
    ? `A implantação está dividida em ${plano.servicos.length} serviço(s) digital(is), detalhados a seguir no molde do plano de configuração de serviço (PLANO_SRV).`
    : 'Nenhum serviço definido.'));
  plano.servicos.forEach((s, n) => {
    const num = String(n + 1).padStart(2, '0');
    out.push(titulo(2, `4.${num}. SRV ${s.nome.toUpperCase()}`, n > 0));
    out.push(par(`Tipo: ${TIPO_ROTULO[s.tipo]}` + (s.publico ? ` · Executores/público: ${s.publico}` : ''), { i: true }));
    out.push(titulo(3, '01. CONTEXTUALIZAÇÃO'));
    out.push(par(vazioOu(s.contextualizacao)));
    out.push(titulo(3, '02. MACROFLUXO'));
    out.push(par(vazioOu(s.macrofluxo)));
    if (s.etapas.length) out.push(par('Etapas: ' + s.etapas.map(e => e.nome).join(' → '), { b: true }));
    const fig = figuras[n] || {};
    if (fig.bpmn && fig.bpmn.ridPng) {
      out.push(imagemInline(fig.bpmn, fig.bpmn.docId, 'BPMN do serviço ' + s.nome));
      out.push(par(`Figura – BPMN do serviço ${s.nome}. O arquivo editável (.bpmn) acompanha o pacote do planejamento.`, { i: true, sz: 18, alinhar: 'center' }));
    } else if (fig.bpmn) {
      out.push(par('O diagrama BPMN deste serviço não pôde ser desenhado nesta geração; o arquivo .bpmn está no pacote do planejamento (.zip).', { i: true }));
    }
    out.push(titulo(3, '03. ESPECIFICAÇÃO'));
    const linhas = [];
    let id = 1;
    const prox = () => String(id++).padStart(2, '0') + '.';
    s.especificacao.forEach(t => linhas.push([prox(), t, '']));
    s.etapas.forEach((e, i) => {
      const pt = (t, o = {}) => ({ xml: par(t, { sz: 18, estilo: 'Tabela', ...o }) });
      const blocos = [pt(`ETAPA ${i + 1} – ${e.nome}`, { b: true })];
      const letras = 'abcdefghijklmnopqrstuvwxyz';
      let k = 0;
      const item = (t) => blocos.push(pt(`${letras[k++ % 26]}) ${t}`));
      if (e.executores) item('Executores: ' + e.executores);
      e.regras.forEach(item);
      if (e.encaminhamentos.length) item('Encaminhamentos: ' + e.encaminhamentos.join('; '));
      if (e.sigilosa) item('Configurar etapa como SIGILOSA: não deve ser visualizada por quem abriu a OS.');
      linhas.push([prox(), blocos, '']);
    });
    if (s.dominiosIntegracoes.length) {
      linhas.push([prox(), [{ xml: par('DOMÍNIOS E INTEGRAÇÕES:', { b: true, sz: 18, estilo: 'Tabela' }) },
        ...s.dominiosIntegracoes.map(t => ({ xml: par(t, { sz: 18, estilo: 'Tabela' }) }))], '']);
    }
    out.push(linhas.length ? tabela(['ID', 'DESCRIÇÃO', 'STATUS'], linhas, [700, 7438, 1500]) : par('A definir.'));
    out.push(titulo(3, '04. LAYOUT DO FORMULÁRIO'));
    if (s.formulario.length) {
      out.push(par('O formulário do serviço deverá ser estruturado com as seguintes abas e campos:'));
      out.push(tabela(['Aba', 'Campos'], s.formulario.map(a => [a.aba, a.campos.join(', ') || 'A definir']), [2600, 7038]));
    } else out.push(par('A definir.'));
    out.push(titulo(3, '05. PROTÓTIPO DE TELA'));
    if (fig.proto && fig.proto.ridPng) {
      out.push(imagemInline(fig.proto, fig.proto.docId, 'Protótipo da tela do serviço ' + s.nome));
      out.push(par(`Figura – Protótipo ilustrativo do formulário de ${s.nome}, a validar com os gestores.`, { i: true, sz: 18, alinhar: 'center' }));
    } else if (fig.proto) {
      out.push(par('O protótipo não pôde ser desenhado nesta geração; a imagem (.svg) está no pacote do planejamento (.zip).', { i: true }));
    } else out.push(par('A definir: o formulário ainda não tem campos.'));
  });

  // Anexos
  out.push(titulo(1, 'ANEXO | MONITORAMENTO', true));
  out.push(titulo(2, '01. APONTAMENTOS'));
  const aps = plano.apontamentos.length ? plano.apontamentos
    : plano.servicos.map(s => ({ servico: s.nome, descricao: 'Construir o serviço e validar com os gestores', responsavel: '' }));
  out.push(aps.length ? tabela(['ID', 'Serviço', 'Descrição', 'Status'],
    aps.map((a, i) => [`AP${String(i + 1).padStart(2, '0')}`, vazioOu(a.servico, '—'), a.descricao,
      `Responsável: ${vazioOu(a.responsavel, 'a definir')}\nSolicitado – ${dataBr}\nConcluído – `]),
    [700, 2400, 4238, 2300]) : par('Sem apontamentos.'));

  out.push(titulo(1, 'ANEXO | PENDÊNCIAS E RISCOS', true));
  out.push(titulo(2, '01. PONTOS A VALIDAR COM OS GESTORES'));
  if (plano.pendencias.length) plano.pendencias.forEach(t => out.push(marcador(t)));
  else out.push(par('Nenhum ponto em aberto registrado.'));
  out.push(titulo(2, '02. RISCOS'));
  out.push(plano.riscos.length ? tabela(['Risco', 'Mitigação'], plano.riscos.map(r => [r.risco, vazioOu(r.mitigacao)]), [4819, 4819])
    : par('Nenhum risco registrado.'));

  out.push(titulo(1, 'ANEXO | LEVANTAMENTO', true));
  out.push(par(`Material de origem usado pela Ísis em ${dataBr}` + (meta.fontes.length ? ': ' + meta.fontes.join('; ') + '.' : '.')));
  if (meta.lei) out.push(par('Lei municipal de referência: ' + (meta.leiTitulo ? meta.leiTitulo + ' — ' : '') + meta.lei));
  if (meta.carta) out.push(par('Carta de serviço de referência: ' + meta.carta));
  if (meta.demanda) meta.demanda.split(/\n{2,}/).slice(0, 40).forEach(t => out.push(par(t)));
  return out.join('');
}

const XML = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const NS_W = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';

function estilos() {
  const tit = (n, sz, cor, antes) => `<w:style w:type="paragraph" w:styleId="Titulo${n}"><w:name w:val="heading ${n}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:uiPriority w:val="9"/><w:qFormat/>`
    + `<w:pPr><w:keepNext/><w:spacing w:before="${antes}" w:after="120"/><w:outlineLvl w:val="${n - 1}"/></w:pPr><w:rPr><w:b/><w:color w:val="${cor}"/><w:sz w:val="${sz}"/><w:szCs w:val="${sz}"/></w:rPr></w:style>`;
  return XML + `<w:styles ${NS_W}>`
    + '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="21"/><w:szCs w:val="21"/><w:lang w:val="pt-BR"/></w:rPr></w:rPrDefault>'
    + '<w:pPrDefault><w:pPr><w:spacing w:after="120" w:line="264" w:lineRule="auto"/><w:jc w:val="both"/></w:pPr></w:pPrDefault></w:docDefaults>'
    + '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>'
    + tit(1, 28, COR_CAB, 240) + tit(2, 24, '2F5496', 200) + tit(3, 22, '2F5496', 160)
    + '<w:style w:type="paragraph" w:styleId="Tabela"><w:name w:val="Texto de tabela"/><w:basedOn w:val="Normal"/><w:pPr><w:spacing w:before="40" w:after="40" w:line="240" w:lineRule="auto"/><w:jc w:val="left"/></w:pPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Marcador"><w:name w:val="Marcador"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="0"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/></w:pPr></w:style>'
    + '<w:style w:type="paragraph" w:styleId="Marcador2"><w:name w:val="Marcador 2"/><w:basedOn w:val="Normal"/><w:pPr><w:numPr><w:ilvl w:val="1"/><w:numId w:val="1"/></w:numPr><w:spacing w:after="60"/></w:pPr></w:style>'
    + '</w:styles>';
}
function numeracao() {
  const nivel = (n, ch, ind) => `<w:lvl w:ilvl="${n}"><w:start w:val="1"/><w:numFmt w:val="bullet"/><w:lvlText w:val="${ch}"/><w:lvlJc w:val="left"/><w:pPr><w:ind w:left="${ind}" w:hanging="360"/></w:pPr></w:lvl>`;
  return XML + `<w:numbering ${NS_W}><w:abstractNum w:abstractNumId="0">${nivel(0, '•', 720)}${nivel(1, '◦', 1440)}</w:abstractNum><w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num></w:numbering>`;
}
function rodape(texto) {
  return XML + `<w:ftr ${NS_W}><w:p><w:pPr><w:jc w:val="center"/></w:pPr>${run(texto + ' | Página ', { sz: 16, cor: '595959' })}`
    + '<w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="begin"/></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:instrText xml:space="preserve"> PAGE </w:instrText></w:r><w:r><w:rPr><w:sz w:val="16"/></w:rPr><w:fldChar w:fldCharType="end"/></w:r></w:p></w:ftr>';
}
function cabecalho(texto) {
  return XML + `<w:hdr ${NS_W}><w:p><w:pPr><w:jc w:val="right"/><w:pBdr><w:bottom w:val="single" w:sz="4" w:space="1" w:color="A6B3C9"/></w:pBdr></w:pPr>${run(texto, { sz: 16, cor: '595959' })}</w:p></w:hdr>`;
}

// Desenhos de cada serviço. `rasterizar(lista de {svg,w,h})` é injetado pelo
// hub (Chromium) e devolve PNGs na mesma ordem; sem ele, ou se falhar, o
// documento sai com a nota de que o desenho está no pacote .zip.
async function prepararFiguras(plano, meta, opcoes = {}) {
  const figuras = plano.servicos.map(s => ({
    bpmn: diagramaBpmn(s),
    proto: prototipoTela(s, { cliente: meta.cliente }),
  }));
  const itens = [];
  figuras.forEach(f => { if (f.bpmn) itens.push(f.bpmn); if (f.proto) itens.push(f.proto); });
  let pngs = [];
  if (itens.length && typeof opcoes.rasterizar === 'function') {
    try { pngs = (await opcoes.rasterizar(itens.map(({ svg, w, h }) => ({ svg, w, h })))) || []; } catch (_) { pngs = []; }
  }
  itens.forEach((f, i) => {
    const png = pngs[i];
    if (Buffer.isBuffer(png) && png.length > 8 && png.readUInt32BE(0) === 0x89504E47) {
      f.png = png; f.ridPng = `rIdImg${i + 1}`; f.ridSvg = `rIdSvg${i + 1}`; f.docId = 100 + i; f.midia = i + 1;
    }
  });
  return figuras;
}

async function gerarDocxPlano(planoBruto, metaBruta = {}, agora = new Date(), opcoes = {}) {
  if (JSON.stringify(planoBruto || {}).length > LIM.total) {
    const e = new Error('O plano ficou grande demais para virar documento. Divida a demanda em partes menores.');
    e.status = 413;
    throw e;
  }
  const plano = normalizarPlano(planoBruto);
  const m = obj(metaBruta);
  const meta = {
    cliente: txt(m.cliente, LIM.curto), contrato: txt(m.contrato, 600), contratada: txt(m.contratada, LIM.curto),
    carta: txt(m.carta, 300), lei: txt(m.lei, 2000), leiTitulo: txt(m.leiTitulo, 200),
    responsavel: txt(m.responsavel, 120), demanda: txt(m.demanda, 20000), fontes: listaTxt(m.fontes, 20, 200),
    criadoEm: txt(m.criadoEm, 20), criadoPor: txt(m.criadoPor, 120),
    revisoes: lista(m.revisoes, 40).map(r => ({
      data: txt(obj(r).data, 20), descricao: txt(obj(r).descricao, 400), responsavel: txt(obj(r).responsavel, 120),
    })),
  };
  const dataBr = agora.toLocaleDateString('pt-BR', { timeZone: 'America/Sao_Paulo' });
  const rotulo = `PLANO_PG ${plano.programa.nome} | v.${100 + meta.revisoes.length} – ${dataBr} | Documento Reservado`;
  const figuras = opcoes.figuras || await prepararFiguras(plano, meta, opcoes);
  const midias = [];
  figuras.forEach(f => [f.bpmn, f.proto].forEach(x => { if (x && x.png) midias.push(x); }));
  const corpo = montarCorpo(plano, meta, agora, figuras);
  const documento = XML + `<w:document ${NS_W} xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>${corpo}`
    + '<w:sectPr><w:headerReference w:type="default" r:id="rIdHdr"/><w:footerReference w:type="default" r:id="rIdFtr"/>'
    + '<w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1418" w:right="1134" w:bottom="1134" w:left="1134" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>'
    + '</w:body></w:document>';

  const zip = new JSZip();
  zip.file('[Content_Types].xml', XML + '<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">'
    + '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>'
    + '<Default Extension="png" ContentType="image/png"/><Default Extension="svg" ContentType="image/svg+xml"/>'
    + '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>'
    + '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>'
    + '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>'
    + '<Override PartName="/word/settings.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.settings+xml"/>'
    + '<Override PartName="/word/header1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.header+xml"/>'
    + '<Override PartName="/word/footer1.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.footer+xml"/>'
    + '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/>'
    + '</Types>');
  zip.file('_rels/.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>'
    + '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/>'
    + '</Relationships>');
  zip.file('docProps/core.xml', XML + '<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">'
    + `<dc:title>${xmlTexto('Plano de implantação – ' + plano.programa.nome)}</dc:title><dc:creator>${xmlTexto(meta.responsavel || 'SIGA – Ísis')}</dc:creator>`
    + `<dcterms:created xsi:type="dcterms:W3CDTF">${agora.toISOString().replace(/\.\d+Z$/, 'Z')}</dcterms:created></cp:coreProperties>`);
  zip.file('word/_rels/document.xml.rels', XML + '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'
    + '<Relationship Id="rIdSt" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>'
    + '<Relationship Id="rIdNum" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>'
    + '<Relationship Id="rIdSet" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/settings" Target="settings.xml"/>'
    + '<Relationship Id="rIdHdr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/header" Target="header1.xml"/>'
    + '<Relationship Id="rIdFtr" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/footer" Target="footer1.xml"/>'
    + midias.map(f => `<Relationship Id="${f.ridPng}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figura${f.midia}.png"/>`
      + `<Relationship Id="${f.ridSvg}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/figura${f.midia}.svg"/>`).join('')
    + '</Relationships>');
  midias.forEach(f => { zip.file(`word/media/figura${f.midia}.png`, f.png); zip.file(`word/media/figura${f.midia}.svg`, f.svg); });
  zip.file('word/document.xml', documento);
  zip.file('word/styles.xml', estilos());
  zip.file('word/numbering.xml', numeracao());
  zip.file('word/settings.xml', XML + `<w:settings ${NS_W}><w:updateFields w:val="true"/><w:defaultTabStop w:val="708"/><w:lang w:val="pt-BR"/></w:settings>`);
  zip.file('word/header1.xml', cabecalho(meta.cliente ? `${meta.cliente} · ${plano.programa.nome}` : plano.programa.nome));
  zip.file('word/footer1.xml', rodape(rotulo));
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buffer: Buffer.from(buf), nome: nomeArquivo(plano, meta, agora), plano, figuras };
}

// Pacote: o .docx + os editáveis de cada serviço (BPMN para o modelador e
// protótipo em SVG, que abre no navegador).
async function gerarPacotePlano(planoBruto, metaBruta = {}, agora = new Date(), opcoes = {}) {
  const doc = await gerarDocxPlano(planoBruto, metaBruta, agora, opcoes);
  const zip = new JSZip();
  zip.file(doc.nome, doc.buffer);
  const arq = (s) => String(s).replace(/[\\/:*?"<>|\u0000-\u001F]/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80);
  doc.plano.servicos.forEach((s, i) => {
    const f = doc.figuras[i] || {};
    const base = `${String(i + 1).padStart(2, '0')} - ${arq(s.nome)}`;
    if (f.bpmn) { zip.file(`BPMN/${base}.bpmn`, f.bpmn.xml); zip.file(`BPMN/${base}.svg`, f.bpmn.svg); }
    if (f.proto) zip.file(`Protótipos/${base}.svg`, f.proto.svg);
  });
  const buf = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
  return { buffer: Buffer.from(buf), nome: doc.nome.replace(/\.docx$/i, '.zip'), plano: doc.plano };
}

module.exports = { gerarDocxPlano, gerarPacotePlano, normalizarPlano, nomeArquivo, xmlTexto };

// Portado do servidor do IACTO: diagramas e protótipos de tela do plano.
'use strict';
// ── BPMN e protótipo de tela de cada serviço do planejamento (Ísis) ─────────
// O serviço planejado ainda não existe no ACTO: o desenho sai do próprio plano
// (etapas, executores, encaminhamentos e abas/campos do formulário), já
// normalizado por planejamento.js. Três produtos por serviço:
//   - BPMN 2.0 XML com DI (abre no Bizagi, Camunda Modeler, bpmn.io);
//   - o mesmo diagrama em SVG (vai para o .docx);
//   - um protótipo ilustrativo da tela do formulário, em SVG.
// Texto do plano vem de IA: tudo passa por `esc` antes de virar marcação, e as
// dimensões são limitadas para um plano grande não gerar imagem gigante.

const esc = (s) => String(s == null ? '' : s).replace(/&/g, '&amp;').replace(/</g, '&lt;')
  .replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&apos;');
const norm = (s) => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
const FONTE = "Calibri, 'Segoe UI', Arial, FreeSans, sans-serif";

// Quebra sem cortar palavra; a última linha leva reticências se sobrar texto.
function quebrar(texto, maxChars, maxLinhas) {
  const palavras = String(texto || '').trim().split(/\s+/).filter(Boolean);
  const linhas = [];
  let atual = '';
  for (const p0 of palavras) {
    const p = p0.length > maxChars ? p0.slice(0, maxChars - 1) + '…' : p0;
    if (!atual) atual = p;
    else if ((atual + ' ' + p).length <= maxChars) atual += ' ' + p;
    else { linhas.push(atual); atual = p; }
  }
  if (atual) linhas.push(atual);
  if (linhas.length > maxLinhas) {
    const cortadas = linhas.slice(0, maxLinhas);
    cortadas[maxLinhas - 1] = cortadas[maxLinhas - 1].replace(/.{0,1}$/, '') + '…';
    return cortadas;
  }
  return linhas;
}
function textoSvg(linhas, cx, cy, o = {}) {
  const tam = o.tam || 12, alt = tam + 3;
  const y0 = cy - ((linhas.length - 1) * alt) / 2 + tam / 3;
  return `<text x="${cx}" font-family="${FONTE}" font-size="${tam}" fill="${o.cor || '#1b1b1b'}" text-anchor="${o.ancora || 'middle'}"${o.negrito ? ' font-weight="700"' : ''}>`
    + linhas.map((l, i) => `<tspan x="${cx}" y="${(y0 + i * alt).toFixed(1)}">${esc(l)}</tspan>`).join('') + '</text>';
}

// ── BPMN ───────────────────────────────────────────────────────────────────
const B = { POOL_HDR: 32, LANE_HDR: 128, SLOT: 220, TASK_W: 140, TASK_H: 72, LANE_H: 128, EV_R: 18, GW: 36, MAX_LANES: 6, MAX_DESVIOS: 12 };

function etapasDoServico(s) {
  if (s.etapas && s.etapas.length) return s.etapas;
  // Sem etapas detalhadas, o macrofluxo "A → B → C" ainda dá um desenho.
  return String(s.macrofluxo || '').split(/\s*(?:→|->|>)\s*/).map(t => t.trim()).filter(Boolean).slice(0, 25)
    .map(nome => ({ nome: nome.toUpperCase().slice(0, 120), executores: '', encaminhamentos: [], sigilosa: false }));
}

// Encaminhamento que cita outra etapa pelo nome vira um desvio (retorno ou
// pulo); "encerrar/arquivar/indeferir" sem etapa citada vai para o fim.
function destinoDoEncaminhamento(texto, etapas, i) {
  const t = ' ' + norm(texto) + ' ';
  let melhor = -1, tam = 0;
  etapas.forEach((e, j) => {
    const n = norm(e.nome);
    if (j !== i && n && t.includes(' ' + n + ' ') && n.length > tam) { melhor = j; tam = n.length; }
  });
  if (melhor >= 0) return melhor;
  if (/\b(encerr|arquiv|indefer|finaliz|cancel|conclu)/.test(t)) return etapas.length; // evento de fim
  return null;
}

function layoutBpmn(s) {
  const etapas = etapasDoServico(s);
  if (!etapas.length) return null;
  // Raias por executor, na ordem em que aparecem; acima do limite vira "Outros".
  const raias = [];
  const raiaDe = etapas.map(e => {
    const rot = String(e.executores || '').trim() || 'Executor a definir';
    const k = norm(rot).slice(0, 80);
    let r = raias.findIndex(x => x.k === k);
    if (r < 0) {
      if (raias.length < B.MAX_LANES - 1 || (raias.length === B.MAX_LANES - 1 && !raias.some(x => x.k === '__outros'))) {
        raias.push({ k, rot }); r = raias.length - 1;
      } else {
        r = raias.findIndex(x => x.k === '__outros');
        if (r < 0) { raias.push({ k: '__outros', rot: 'Outros executores' }); r = raias.length - 1; }
      }
    }
    return r;
  });

  // Desvios: só o que não é "ir para a próxima etapa".
  const desvios = [];
  etapas.forEach((e, i) => (e.encaminhamentos || []).forEach(enc => {
    const j = destinoDoEncaminhamento(enc, etapas, i);
    if (j == null || j === i + 1 || desvios.length >= B.MAX_DESVIOS) return;
    if (desvios.some(d => d.de === i && d.para === j)) return;
    desvios.push({ de: i, para: j, nome: String(enc).slice(0, 60) });
  }));
  const temGw = etapas.map((_, i) => desvios.some(d => d.de === i));

  const nCol = etapas.length + 2;
  const corredor = desvios.length ? 26 + desvios.length * 16 : 0;
  const x0 = B.POOL_HDR + B.LANE_HDR;
  const largura = x0 + nCol * B.SLOT + 10;
  const altRaia = raias.map((_, r) => B.LANE_H + (r === raias.length - 1 ? corredor : 0));
  const topoRaia = raias.map((_, r) => altRaia.slice(0, r).reduce((a, b) => a + b, 0));
  const altura = altRaia.reduce((a, b) => a + b, 0);
  const cx = (c) => x0 + c * B.SLOT + B.SLOT / 2;
  const cy = (r) => topoRaia[r] + B.LANE_H / 2;

  const nos = [];
  nos.push({ id: 'Inicio', tipo: 'start', nome: 'Início', raia: raiaDe[0], x: cx(0) - B.EV_R, y: cy(raiaDe[0]) - B.EV_R, w: B.EV_R * 2, h: B.EV_R * 2 });
  etapas.forEach((e, i) => {
    const r = raiaDe[i];
    nos.push({ id: `Etapa_${i + 1}`, tipo: 'task', nome: e.nome, sigilosa: !!e.sigilosa, raia: r,
      x: cx(i + 1) - B.TASK_W / 2, y: cy(r) - B.TASK_H / 2, w: B.TASK_W, h: B.TASK_H });
    if (temGw[i]) {
      nos.push({ id: `Decisao_${i + 1}`, tipo: 'gateway', nome: '', raia: r,
        x: cx(i + 1) + B.TASK_W / 2 + (B.SLOT - B.TASK_W) / 2 - B.GW / 2, y: cy(r) - B.GW / 2, w: B.GW, h: B.GW });
    }
  });
  const rFim = raiaDe[etapas.length - 1];
  nos.push({ id: 'Fim', tipo: 'end', nome: 'Fim', raia: rFim, x: cx(nCol - 1) - B.EV_R, y: cy(rFim) - B.EV_R, w: B.EV_R * 2, h: B.EV_R * 2 });
  const no = (id) => nos.find(n => n.id === id);
  const saidaDe = (i) => (temGw[i] ? `Decisao_${i + 1}` : `Etapa_${i + 1}`);
  const idDestino = (j) => (j >= etapas.length ? 'Fim' : `Etapa_${j + 1}`);

  // Arestas ortogonais: mesma raia = reta; raia diferente = cotovelo no meio do vão.
  const arestas = [];
  const ligar = (id, de, para, nome) => {
    const a = no(de), b = no(para);
    const ay = a.y + a.h / 2, by = b.y + b.h / 2, ax = a.x + a.w, bx = b.x;
    const pts = Math.abs(ay - by) < 1 ? [[ax, ay], [bx, by]] : [[ax, ay], [(ax + bx) / 2, ay], [(ax + bx) / 2, by], [bx, by]];
    arestas.push({ id, de, para, nome: nome || '', pts });
  };
  const seq = ['Inicio'];
  etapas.forEach((_, i) => { seq.push(`Etapa_${i + 1}`); if (temGw[i]) seq.push(`Decisao_${i + 1}`); });
  seq.push('Fim');
  for (let k = 0; k < seq.length - 1; k++) ligar(`Fluxo_${k + 1}`, seq[k], seq[k + 1], '');
  // Desvios descem da decisão até um corredor abaixo de todas as raias e
  // sobem pela base do destino (cada coluna tem uma só etapa: não cruza caixa).
  desvios.forEach((d, k) => {
    const a = no(saidaDe(d.de)), b = no(idDestino(d.para));
    const yc = altura - corredor + 18 + k * 16;
    const sx = a.x + a.w / 2, tx = b.x + b.w / 2 + (d.para <= d.de ? 14 : -14) * (b.tipo === 'end' ? 0 : 1);
    arestas.push({ id: `Desvio_${k + 1}`, de: a.id, para: b.id, nome: d.nome, desvio: true,
      pts: [[sx, a.y + a.h], [sx, yc], [tx, yc], [tx, b.y + b.h]] });
  });

  return { nome: String(s.nome || '').replace(/^\s*SRV\s+/i, ''), raias: raias.map((r, i) => ({ ...r, y: topoRaia[i], h: altRaia[i] })), nos, arestas, largura, altura };
}

function bpmnXml(L) {
  const id = (s) => String(s).replace(/[^A-Za-z0-9_]/g, '_');
  const noXml = (n) => {
    const inc = L.arestas.filter(a => a.para === n.id).map(a => `<bpmn:incoming>${a.id}</bpmn:incoming>`).join('');
    const out = L.arestas.filter(a => a.de === n.id).map(a => `<bpmn:outgoing>${a.id}</bpmn:outgoing>`).join('');
    const tag = { start: 'startEvent', end: 'endEvent', task: 'userTask', gateway: 'exclusiveGateway' }[n.tipo];
    const doc = n.sigilosa ? '<bpmn:documentation>Etapa SIGILOSA: não visível a quem abriu a OS.</bpmn:documentation>' : '';
    return `<bpmn:${tag} id="${id(n.id)}"${n.nome ? ` name="${esc(n.nome)}"` : ''}>${doc}${inc}${out}</bpmn:${tag}>`;
  };
  const fluxos = L.arestas.map(a => `<bpmn:sequenceFlow id="${a.id}"${a.nome ? ` name="${esc(a.nome)}"` : ''} sourceRef="${a.de}" targetRef="${a.para}"/>`).join('');
  const lanes = L.raias.map((r, i) => `<bpmn:lane id="Raia_${i + 1}" name="${esc(r.rot)}">`
    + L.nos.filter(n => n.raia === i).map(n => `<bpmn:flowNodeRef>${n.id}</bpmn:flowNodeRef>`).join('') + '</bpmn:lane>').join('');
  const b = (x, y, w, h) => `<dc:Bounds x="${Math.round(x)}" y="${Math.round(y)}" width="${Math.round(w)}" height="${Math.round(h)}"/>`;
  const x0 = B.POOL_HDR;
  const shapes = [`<bpmndi:BPMNShape id="Participante_di" bpmnElement="Participante" isHorizontal="true">${b(0, 0, L.largura, L.altura)}</bpmndi:BPMNShape>`]
    .concat(L.raias.map((r, i) => `<bpmndi:BPMNShape id="Raia_${i + 1}_di" bpmnElement="Raia_${i + 1}" isHorizontal="true">${b(x0, r.y, L.largura - x0, r.h)}</bpmndi:BPMNShape>`))
    .concat(L.nos.map(n => `<bpmndi:BPMNShape id="${n.id}_di" bpmnElement="${n.id}"${n.tipo === 'gateway' ? ' isMarkerVisible="true"' : ''}>${b(n.x, n.y, n.w, n.h)}`
      + (n.tipo === 'start' || n.tipo === 'end' ? `<bpmndi:BPMNLabel>${b(n.x - 20, n.y - 18, n.w + 40, 14)}</bpmndi:BPMNLabel>` : '') + '</bpmndi:BPMNShape>'));
  const edges = L.arestas.map(a => `<bpmndi:BPMNEdge id="${a.id}_di" bpmnElement="${a.id}">`
    + a.pts.map(([x, y]) => `<di:waypoint x="${Math.round(x)}" y="${Math.round(y)}"/>`).join('')
    + (a.nome ? `<bpmndi:BPMNLabel>${b(a.pts[1][0] + 4, a.pts[1][1] + 2, 150, 28)}</bpmndi:BPMNLabel>` : '') + '</bpmndi:BPMNEdge>');
  return '<?xml version="1.0" encoding="UTF-8"?>\n'
    + '<bpmn:definitions xmlns:bpmn="http://www.omg.org/spec/BPMN/20100524/MODEL" xmlns:bpmndi="http://www.omg.org/spec/BPMN/20100524/DI" '
    + 'xmlns:dc="http://www.omg.org/spec/DD/20100524/DC" xmlns:di="http://www.omg.org/spec/DD/20100524/DI" '
    + 'id="Definicoes" targetNamespace="http://siga/isis/planejamento" exporter="SIGA - Isis" exporterVersion="1">'
    + `<bpmn:collaboration id="Colaboracao"><bpmn:participant id="Participante" name="${esc('SRV ' + L.nome)}" processRef="Processo"/></bpmn:collaboration>`
    + `<bpmn:process id="Processo" name="${esc(L.nome)}" isExecutable="false"><bpmn:laneSet id="Raias">${lanes}</bpmn:laneSet>`
    + L.nos.map(noXml).join('') + fluxos + '</bpmn:process>'
    + `<bpmndi:BPMNDiagram id="Diagrama"><bpmndi:BPMNPlane id="Plano" bpmnElement="Colaboracao">${shapes.join('')}${edges.join('')}</bpmndi:BPMNPlane></bpmndi:BPMNDiagram>`
    + '</bpmn:definitions>\n';
}

function bpmnSvg(L) {
  const pad = 12, W = L.largura + pad * 2, H = L.altura + pad * 2 + 28;
  const o = [];
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  o.push('<defs><marker id="seta" viewBox="0 0 10 10" refX="10" refY="5" markerWidth="8" markerHeight="8" orient="auto-start-reverse">'
    + '<path d="M0,0 L10,5 L0,10 z" fill="#333"/></marker></defs>');
  o.push(`<rect width="${W}" height="${H}" fill="#ffffff"/>`);
  o.push(textoSvg([`BPMN · SRV ${L.nome}`.slice(0, 140)], pad, 18, { ancora: 'start', negrito: true, tam: 14, cor: '#1F3864' }));
  o.push(`<g transform="translate(${pad},${pad + 28})">`);
  o.push(`<rect x="0" y="0" width="${L.largura}" height="${L.altura}" fill="#fff" stroke="#1F3864" stroke-width="1.5"/>`);
  o.push(`<rect x="0" y="0" width="${B.POOL_HDR}" height="${L.altura}" fill="#DCE3EF" stroke="#1F3864" stroke-width="1.5"/>`);
  const nomePool = quebrar('SRV ' + L.nome, Math.max(20, Math.floor(L.altura / 8)), 1)[0];
  o.push(`<text transform="translate(${B.POOL_HDR / 2 + 5},${L.altura / 2}) rotate(-90)" font-family="${FONTE}" font-size="13" font-weight="700" fill="#1F3864" text-anchor="middle">${esc(nomePool)}</text>`);
  L.raias.forEach((r, i) => {
    o.push(`<rect x="${B.POOL_HDR}" y="${r.y}" width="${L.largura - B.POOL_HDR}" height="${r.h}" fill="${i % 2 ? '#F7F9FC' : '#fff'}" stroke="#A6B3C9"/>`);
    o.push(`<rect x="${B.POOL_HDR}" y="${r.y}" width="${B.LANE_HDR}" height="${r.h}" fill="#EEF2F8" stroke="#A6B3C9"/>`);
    o.push(textoSvg(quebrar(r.rot, 18, 6), B.POOL_HDR + B.LANE_HDR / 2, r.y + Math.min(r.h, B.LANE_H) / 2, { tam: 11, negrito: true, cor: '#2F5496' }));
  });
  L.arestas.forEach(a => {
    o.push(`<polyline points="${a.pts.map(p => p.map(v => v.toFixed(1)).join(',')).join(' ')}" fill="none" stroke="${a.desvio ? '#8a5a00' : '#333'}" stroke-width="1.4"${a.desvio ? ' stroke-dasharray="5 3"' : ''} marker-end="url(#seta)"/>`);
    if (a.nome) {
      const [x1, y1] = a.pts[1], [x2] = a.pts[2];
      o.push(textoSvg(quebrar(a.nome, 34, 1), (x1 + x2) / 2, y1 - 5, { tam: 10, cor: '#8a5a00' }));
    }
  });
  L.nos.forEach(n => {
    const mx = n.x + n.w / 2, my = n.y + n.h / 2;
    if (n.tipo === 'start' || n.tipo === 'end') {
      o.push(`<circle cx="${mx}" cy="${my}" r="${B.EV_R}" fill="${n.tipo === 'start' ? '#E8F5E9' : '#FDECEA'}" stroke="${n.tipo === 'start' ? '#2E7D32' : '#C62828'}" stroke-width="${n.tipo === 'start' ? 2 : 4}"/>`);
      o.push(textoSvg([n.nome], mx, n.y - 7, { tam: 11 }));
    } else if (n.tipo === 'gateway') {
      o.push(`<polygon points="${mx},${n.y} ${n.x + n.w},${my} ${mx},${n.y + n.h} ${n.x},${my}" fill="#FFF8E1" stroke="#8a5a00" stroke-width="1.5"/>`);
      o.push(`<path d="M${mx - 7},${my - 7} L${mx + 7},${my + 7} M${mx + 7},${my - 7} L${mx - 7},${my + 7}" stroke="#8a5a00" stroke-width="2.5"/>`);
    } else {
      o.push(`<rect x="${n.x}" y="${n.y}" width="${n.w}" height="${n.h}" rx="10" fill="#E8EEF8" stroke="#1F3864" stroke-width="1.5"${n.sigilosa ? ' stroke-dasharray="6 3"' : ''}/>`);
      o.push(textoSvg(quebrar(n.nome, 20, n.sigilosa ? 3 : 4), mx, my - (n.sigilosa ? 6 : 0), { tam: 11, negrito: true, cor: '#1F3864' }));
      if (n.sigilosa) o.push(textoSvg(['(sigilosa)'], mx, n.y + n.h - 9, { tam: 9, cor: '#C62828' }));
    }
  });
  o.push('</g></svg>');
  return { svg: o.join(''), w: W, h: H };
}

function diagramaBpmn(s) {
  const L = layoutBpmn(s);
  if (!L) return null;
  return { xml: bpmnXml(L), ...bpmnSvg(L) };
}

// ── Protótipo de tela ──────────────────────────────────────────────────────
// Tipo do campo: dica explícita entre parênteses no fim ("Data do óbito
// (data)") vence; sem dica, o nome do campo decide.
const DICAS = [
  ['anexo', /^(anexo|arquivo|upload|documento)$/], ['textoLongo', /^(texto longo|textarea|observacao|descricao longa)$/],
  ['data', /^(data|data e hora|hora)$/], ['lista', /^(lista|combo|selecao|opcoes|multipla escolha|dominio)$/],
  ['simNao', /^(sim nao|checkbox|booleano|marcacao)$/], ['numero', /^(numero|numerico|valor|moeda|inteiro|decimal)$/],
  ['cpf', /^cpf$/], ['cnpj', /^cnpj$/], ['email', /^e ?mail$/], ['telefone', /^(telefone|celular)$/], ['cep', /^cep$/],
];
function tipoCampo(bruto) {
  let rot = String(bruto || '').trim();
  let obrig = false;
  if (/\*\s*$/.test(rot) || /\(obrigat[oó]rio\)/i.test(rot)) { obrig = true; rot = rot.replace(/\*\s*$/, '').replace(/\s*\(obrigat[oó]rio\)/i, ''); }
  let tipo = null;
  const m = rot.match(/\s*\(([^()]{2,40})\)\s*$/);
  if (m) {
    const dica = norm(m[1]).replace(/^tipo /, '');
    const achou = DICAS.find(([, re]) => re.test(dica));
    if (achou) { tipo = achou[0]; rot = rot.slice(0, m.index).trim(); }
    else if (dica === 'texto') { tipo = 'texto'; rot = rot.slice(0, m.index).trim(); }
  }
  const n = norm(rot);
  if (!tipo) {
    if (/\b(anexo|comprovante|arquivo|upload|foto|documentos?)\b/.test(n) && !/\b(numero|tipo)\b/.test(n)) tipo = 'anexo';
    else if (/\bcpf\b/.test(n)) tipo = 'cpf';
    else if (/\bcnpj\b/.test(n)) tipo = 'cnpj';
    else if (/\bcep\b/.test(n)) tipo = 'cep';
    else if (/\be ?mail\b/.test(n)) tipo = 'email';
    else if (/\b(telefone|celular|whatsapp)\b/.test(n)) tipo = 'telefone';
    else if (/^(data|dt)\b|\bdata de\b|\bdata do\b|\bdata da\b|\bnascimento\b|\bvencimento\b/.test(n)) tipo = 'data';
    else if (/\b(observac|descricao|justificativa|parecer|relato|motivo|historico|detalhamento)/.test(n)) tipo = 'textoLongo';
    else if (/\b(declaro|concordo|aceite|ciente)\b|^possui\b|\?$/.test(n + (rot.trim().endsWith('?') ? '?' : ''))) tipo = 'simNao';
    else if (/^(tipo|categoria|situacao|status|secretaria|bairro|unidade|sexo|genero|estado civil|escolaridade|raca|uf|municipio|forma)\b/.test(n)) tipo = 'lista';
    else if (/^(valor|quantidade|qtd|numero de|renda|idade|area)\b/.test(n)) tipo = 'numero';
    else tipo = 'texto';
  }
  return { rotulo: rot || 'Campo', tipo, obrig };
}
const PLACEHOLDER = {
  cpf: '000.000.000-00', cnpj: '00.000.000/0000-00', cep: '00000-000', telefone: '(00) 00000-0000',
  email: 'nome@exemplo.com', data: 'dd/mm/aaaa', numero: '0', texto: '', lista: 'Selecione…',
};

function prototipoTela(s, opcoes = {}) {
  const abas = (s.formulario || []).filter(a => a.campos && a.campos.length);
  if (!abas.length) return null;
  const W = 1000, M = 24, COL = (W - M * 2 - 20) / 2, MAX_H = 2600;
  const etapas = etapasDoServico(s);
  const o = [];
  let y = 0;
  const corpo = [];
  // Cabeçalho de aplicação + trilha de etapas.
  corpo.push(`<rect x="0" y="0" width="${W}" height="48" fill="#1F3864"/>`);
  corpo.push(textoSvg([String(opcoes.cliente || 'ACTO').slice(0, 60)], M, 20, { ancora: 'start', tam: 11, cor: '#C9D5EA' }));
  corpo.push(textoSvg([String(s.nome).slice(0, 90)], M, 37, { ancora: 'start', tam: 16, negrito: true, cor: '#ffffff' }));
  y = 60;
  if (etapas.length) {
    let x = M;
    etapas.slice(0, 8).forEach((e, i) => {
      const rot = `${i + 1}. ${e.nome}`.slice(0, 26);
      const w = Math.min(200, 16 + rot.length * 6.6);
      if (x + w > W - M) return;
      corpo.push(`<rect x="${x}" y="${y}" width="${w}" height="24" rx="12" fill="${i === 0 ? '#2F5496' : '#EEF2F8'}" stroke="#A6B3C9"/>`);
      corpo.push(textoSvg([rot], x + w / 2, y + 12, { tam: 10.5, negrito: i === 0, cor: i === 0 ? '#fff' : '#2F5496' }));
      x += w + 8;
    });
    y += 36;
  }
  corpo.push(textoSvg(['Protótipo ilustrativo gerado a partir do planejamento — o layout final segue o padrão do ACTO.'], M, y + 4, { ancora: 'start', tam: 10.5, cor: '#6b6b6b' }));
  y += 20;

  let omitidos = 0;
  for (const a of abas) {
    if (y > MAX_H) { omitidos += a.campos.length; continue; }
    corpo.push(`<rect x="${M}" y="${y}" width="${W - M * 2}" height="28" fill="#EEF2F8" stroke="#A6B3C9"/>`);
    corpo.push(textoSvg([a.aba.slice(0, 100)], M + 10, y + 14, { ancora: 'start', tam: 12, negrito: true, cor: '#1F3864' }));
    y += 40;
    let col = 0, linhaAlt = 0;
    const quebrarLinha = () => { if (col) { y += linhaAlt; col = 0; linhaAlt = 0; } };
    for (const bruto of a.campos) {
      if (y > MAX_H) { omitidos++; continue; }
      const c = tipoCampo(bruto);
      const largo = c.tipo === 'textoLongo';
      if (largo) quebrarLinha();
      const x = M + (largo ? 0 : col * (COL + 20));
      const w = largo ? W - M * 2 : COL;
      const rot = quebrar(c.rotulo + (c.obrig ? ' *' : ''), largo ? 120 : 58, 1)[0];
      corpo.push(textoSvg([rot], x, y + 6, { ancora: 'start', tam: 11, negrito: true, cor: '#333' }));
      const yi = y + 14;
      let alt = 32;
      if (c.tipo === 'simNao') {
        corpo.push(`<rect x="${x}" y="${yi + 8}" width="16" height="16" rx="3" fill="#fff" stroke="#8a94a6"/>`);
        corpo.push(textoSvg(['Sim'], x + 22, yi + 16, { ancora: 'start', tam: 11, cor: '#333' }));
        alt = 32;
      } else if (c.tipo === 'anexo') {
        corpo.push(`<rect x="${x}" y="${yi}" width="${w}" height="32" rx="4" fill="#fafbfd" stroke="#8a94a6" stroke-dasharray="4 3"/>`);
        corpo.push(`<rect x="${x + 6}" y="${yi + 5}" width="130" height="22" rx="4" fill="#2F5496"/>`);
        corpo.push(textoSvg(['Selecionar arquivo'], x + 71, yi + 16, { tam: 10.5, negrito: true, cor: '#fff' }));
        corpo.push(textoSvg(['PDF, JPG ou PNG'], x + 146, yi + 16, { ancora: 'start', tam: 10.5, cor: '#6b6b6b' }));
      } else {
        alt = largo ? 64 : 32;
        corpo.push(`<rect x="${x}" y="${yi}" width="${w}" height="${alt}" rx="4" fill="#fff" stroke="#8a94a6"/>`);
        const ph = PLACEHOLDER[c.tipo] || '';
        if (ph) corpo.push(textoSvg([ph], x + 10, yi + 16, { ancora: 'start', tam: 11, cor: '#9aa3b2' }));
        if (c.tipo === 'lista') corpo.push(`<path d="M${x + w - 20},${yi + 13} l6,7 l6,-7 z" fill="#555"/>`);
        if (c.tipo === 'data') corpo.push(`<rect x="${x + w - 24}" y="${yi + 9}" width="14" height="14" rx="2" fill="none" stroke="#555"/><path d="M${x + w - 24},${yi + 14} h14" stroke="#555"/>`);
      }
      const altTotal = alt + 30;
      if (largo) { y += altTotal; continue; }
      linhaAlt = Math.max(linhaAlt, altTotal);
      col++;
      if (col === 2) quebrarLinha();
    }
    quebrarLinha();
    y += 8;
  }
  if (omitidos) {
    corpo.push(textoSvg([`… e mais ${omitidos} campo(s) — ver a tabela do layout do formulário.`], M, y + 6, { ancora: 'start', tam: 11, cor: '#6b6b6b' }));
    y += 24;
  }
  // Rodapé de ações, como na tela de abertura do ACTO.
  y += 6;
  corpo.push(`<line x1="${M}" y1="${y}" x2="${W - M}" y2="${y}" stroke="#d5dbe6"/>`);
  y += 14;
  corpo.push(`<rect x="${W - M - 250}" y="${y}" width="120" height="34" rx="5" fill="#fff" stroke="#2F5496"/>`);
  corpo.push(textoSvg(['Salvar rascunho'], W - M - 190, y + 17, { tam: 12, negrito: true, cor: '#2F5496' }));
  corpo.push(`<rect x="${W - M - 120}" y="${y}" width="120" height="34" rx="5" fill="#2F5496"/>`);
  corpo.push(textoSvg(['Enviar'], W - M - 60, y + 17, { tam: 12, negrito: true, cor: '#fff' }));
  y += 34 + M;
  const H = Math.ceil(y);
  o.push(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">`);
  o.push(`<rect width="${W}" height="${H}" fill="#F5F7FB" stroke="#A6B3C9"/>`);
  o.push(corpo.join(''));
  o.push('</svg>');
  return { svg: o.join(''), w: W, h: H };
}

// ── SVG → PNG (Chromium headless) ──────────────────────────────────────────
// O .docx precisa de PNG como imagem principal. Um navegador por pedido, com
// JavaScript desligado e toda requisição de rede recusada (o SVG é nosso, mas
// o texto dentro dele veio da IA). No máximo RASTER_MAX pedidos ao mesmo tempo
// — além disso o documento sai sem as imagens, com a nota do pacote .zip, em
// vez de empilhar Chromiums. Teto de tempo total: o que não ficou pronto sai
// como nulo.
const RASTER_MAX = 2;
let rasterEmVoo = 0;
// Converte os SVG em PNG usando o Playwright (Edge/Chrome instalado). Sem navegador,
// o documento sai sem imagens, como no legado.
async function rasterizarSvgs(itens, opcoes = {}) {
  if (!itens.length || rasterEmVoo >= RASTER_MAX) return [];
  rasterEmVoo++;
  const limite = Date.now() + (opcoes.timeoutMs || 45000);
  const saida = [];
  let browser = null, timer = null;
  try {
    const { abrirNavegador } = require('../navegador.cjs');
    browser = await abrirNavegador();
    const b = browser;
    timer = setTimeout(() => { b.close().catch(() => {}); }, Math.max(1000, limite - Date.now()));
    for (const it of itens) {
      if (Date.now() > limite) break;
      const w = Math.max(1, Math.min(8000, Math.ceil(it.w))), h = Math.max(1, Math.min(8000, Math.ceil(it.h)));
      const escala = w * h > 6e6 ? 1 : 2;
      // Sem JavaScript e sem rede: o SVG vem de um plano montado com texto da IA.
      const contexto = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: escala, javaScriptEnabled: false });
      try {
        await contexto.route('**/*', (r) => (r.request().url().startsWith('data:') ? r.continue() : r.abort()));
        const page = await contexto.newPage();
        page.setDefaultTimeout(15000);
        await page.setContent(`<!DOCTYPE html><html><head><meta charset="utf-8"><style>html,body{margin:0;padding:0;background:#fff}</style></head><body>${it.svg}</body></html>`, { waitUntil: 'load' });
        saida.push(await page.screenshot({ type: 'png', clip: { x: 0, y: 0, width: w, height: h } }));
      } finally { await contexto.close(); }
    }
  } catch (e) {
    if (typeof opcoes.aoFalhar === 'function') opcoes.aoFalhar(e);
  } finally {
    clearTimeout(timer);
    if (browser) try { await browser.close(); } catch (_) { /* já fechado */ }
    rasterEmVoo--;
  }
  return saida;
}

module.exports = { diagramaBpmn, prototipoTela, tipoCampo, layoutBpmn, destinoDoEncaminhamento, rasterizarSvgs };

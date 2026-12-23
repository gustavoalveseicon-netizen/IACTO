// Portado do servidor do IACTO: skills e agentes da Ísis (seed versionado, edições e propostas).
'use strict';
/**
 * isisstore.js — skills e agentes da Ísis (assistente do módulo Implantação IA).
 *
 * Por que existe: todo o "saber operar o módulo" da Ísis morava em uma string
 * fixa no index.html (`COP_ACOES_DOC`). Cada ação nova crescia o prompt de
 * TODO pedido, mudar uma orientação exigia deploy, e nada era compartilhado
 * entre quem usa o módulo. Aqui o conhecimento vira arquivos Markdown com
 * frontmatter, servidos a quem está logado no módulo: o prompt leva só o
 * CARDÁPIO (nome + uma linha) e o corpo da skill só entra na conversa quando a
 * Ísis pede, via consulta `{"consulta":"skill","nome":"..."}`.
 *
 * Duas cópias, de propósito:
 *   - SEED: `Implantação IA/isis/{skills,agentes}` — versionada no repo,
 *     montada read-only em /app/implantacao. É o que passa por revisão.
 *   - VIVA: `DATA_DIR/isis/{skills,agentes}` — o que o servidor de fato serve.
 *     No boot, cada arquivo do seed é copiado se não existir na viva, ou
 *     substituído se a `versao` do seed for MAIOR. Edição do admin pela API
 *     grava só na viva; enquanto o seed não subir de versão, não é sobrescrita.
 *
 * Segurança (ver skill siga-segredos e o parecer de QA da sessão 09/2026):
 *   - Skill é TEXTO QUE ENTRA NO PROMPT. Quem edita, edita o comportamento da
 *     Ísis para todos — por isso escrita é só admin, e leitura é de quem tem o
 *     módulo `implantacao`.
 *   - A skill orienta, não concede poder: só pode citar ações/consultas de
 *     `acoes.json`, e quem executa continua sendo a whitelist `COP_ACOES` do
 *     front. Regras de escopo/conduta/confirmação destrutiva ficam no prompt
 *     base, fora daqui.
 *   - Tamanho limitado (skill 8 KB, agente 4 KB) para o prompt não estourar e
 *     para uma edição maliciosa não virar um DoS de contexto.
 */

const fs   = require('fs');
const path = require('path');

const NOME_RE        = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const SKILL_MAX      = 8 * 1024;
const AGENTE_MAX     = 4 * 1024;
const DESCRICAO_MAX  = 220;
const TITULO_MAX     = 80;
const LISTA_MAX      = 12;
// Teto de arquivos vivos por tipo: `recarregar()` relê tudo a cada PUT, e o
// cardápio inteiro entra no prompt — sem teto, um admin (ou a conta dele
// comprometida) cresceria os dois sem limite.
const ITENS_MAX      = 60;
const TIPOS          = { skills: 'skill', agentes: 'agente' };
// Propostas do modo aprendizado: fila de skills que usuários do módulo
// gravaram e que só entram no cardápio depois que um admin aprova. Teto
// pequeno: é fila de revisão, não acervo.
const PROPOSTAS_MAX  = 30;

// ── Frontmatter ─────────────────────────────────────────────────────────
// Subconjunto de YAML suficiente para o que as skills precisam: `chave: valor`
// e `chave: [a, b, c]`. Sem dependência nova no container por causa disto.
function parseFrontmatter(texto) {
  const m = /^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/.exec(String(texto || ''));
  if (!m) return { meta: null, corpo: String(texto || ''), erro: 'Falta o bloco de frontmatter (--- ... ---) no início.' };
  const meta = {};
  for (const linha of m[1].split(/\r?\n/)) {
    if (!linha.trim() || linha.trim().startsWith('#')) continue;
    const kv = /^([A-Za-z_][\w]*)\s*:\s*(.*)$/.exec(linha);
    if (!kv) return { meta: null, corpo: '', erro: `Linha inválida no frontmatter: "${linha.slice(0, 60)}"` };
    const chave = kv[1];
    let valor = kv[2].trim();
    if (valor.startsWith('[') && valor.endsWith(']')) {
      valor = valor.slice(1, -1).split(',').map(s => s.trim().replace(/^["']|["']$/g, '')).filter(Boolean);
    } else {
      valor = valor.replace(/^["']|["']$/g, '');
    }
    meta[chave] = valor;
  }
  return { meta, corpo: m[2], erro: null };
}

function criar(opcoes) {
  const { dataDir, seedDir, addLog } = opcoes;
  const log = typeof addLog === 'function' ? addLog : () => {};
  const VIVA = path.join(dataDir, 'isis');

  let catalogo = null;   // conteúdo de acoes.json
  let cache = { skills: new Map(), agentes: new Map() };
  let etag = '0';
  let geracaoEtag = 0;   // duas gravações no mesmo milissegundo precisam de ETags diferentes

  function lerCatalogo() {
    try {
      catalogo = JSON.parse(fs.readFileSync(path.join(seedDir, 'acoes.json'), 'utf8'));
    } catch (e) {
      catalogo = { acoes: [], consultas: [], formatos: [], pre_requisitos: [] };
      log('warning', 'Ísis: não consegui ler acoes.json — skills não serão validadas contra o catálogo: ' + e.message);
    }
  }

  // ── Validação ─────────────────────────────────────────────────────────
  // Devolve { ok, erros:[...], meta, corpo }. Um arquivo inválido no disco é
  // ignorado (com log); um PUT inválido é recusado com a lista de erros.
  function validar(tipo, nome, texto) {
    const erros = [];
    const max = tipo === 'skills' ? SKILL_MAX : AGENTE_MAX;
    if (Buffer.byteLength(texto, 'utf8') > max) {
      erros.push(`Passa de ${Math.round(max / 1024)} KB — o corpo entra no prompt da Ísis, precisa ser curto.`);
    }
    if (/<\s*(script|iframe|img|svg|style)\b/i.test(texto)) erros.push('HTML ativo não é permitido.');
    const { meta, corpo, erro } = parseFrontmatter(texto);
    if (erro) { erros.push(erro); return { ok: false, erros }; }
    if (meta.nome !== nome) erros.push(`"nome" do frontmatter ("${meta.nome}") difere do nome do arquivo ("${nome}").`);
    if ((meta.tipo || TIPOS[tipo]) !== TIPOS[tipo]) erros.push(`"tipo" deve ser "${TIPOS[tipo]}".`);
    if (!meta.titulo || meta.titulo.length > TITULO_MAX) erros.push(`"titulo" é obrigatório, até ${TITULO_MAX} caracteres.`);
    if (!meta.descricao || meta.descricao.length > DESCRICAO_MAX) {
      erros.push(`"descricao" é obrigatória, até ${DESCRICAO_MAX} caracteres — é a linha que vai no cardápio.`);
    }
    const versao = parseInt(meta.versao, 10);
    if (!Number.isInteger(versao) || versao < 1) erros.push('"versao" deve ser inteiro >= 1.');
    if (!corpo.trim()) erros.push('O corpo (depois do frontmatter) está vazio.');

    const lista = (chave) => {
      const v = meta[chave];
      if (v === undefined) return [];
      if (!Array.isArray(v)) { erros.push(`"${chave}" precisa ser lista [a, b].`); return []; }
      if (v.length > LISTA_MAX) erros.push(`"${chave}" tem mais de ${LISTA_MAX} itens.`);
      return v;
    };
    const conferir = (chave, validos, rotulo) => {
      for (const item of lista(chave)) {
        if (validos && validos.length && !validos.includes(item)) {
          erros.push(`${rotulo} "${item}" não existe em acoes.json.`);
        }
      }
    };
    conferir('acoes', catalogo.acoes, 'Ação');
    conferir('consultas', catalogo.consultas, 'Consulta');
    conferir('formatos', catalogo.formatos, 'Formato');
    conferir('pre_requisitos', catalogo.pre_requisitos, 'Pré-requisito');
    lista('gatilhos');
    if (tipo === 'agentes') {
      const skills = lista('skills');
      if (!skills.length) erros.push('Agente precisa listar ao menos uma skill em "skills".');
      for (const s of skills) if (!NOME_RE.test(s)) erros.push(`Skill "${s}" com nome inválido.`);
    }
    return { ok: !erros.length, erros, meta: { ...meta, versao }, corpo };
  }

  // ── Disco ─────────────────────────────────────────────────────────────
  function dirViva(tipo) { return path.join(VIVA, tipo); }
  function arqViva(tipo, nome) { return path.join(dirViva(tipo), nome + '.md'); }

  function listarMd(dir) {
    try { return fs.readdirSync(dir).filter(f => f.endsWith('.md')); }
    catch { return []; }
  }

  function carregarArquivo(tipo, dir, arquivo) {
    const nome = arquivo.slice(0, -3);
    if (!NOME_RE.test(nome)) { log('warning', `Ísis: ignorei ${tipo}/${arquivo} — nome inválido.`); return null; }
    let texto;
    try { texto = fs.readFileSync(path.join(dir, arquivo), 'utf8'); }
    catch { return null; }
    const v = validar(tipo, nome, texto);
    if (!v.ok) { log('warning', `Ísis: ignorei ${tipo}/${arquivo}: ${v.erros.join(' | ')}`); return null; }
    return { nome, meta: v.meta, corpo: v.corpo, texto };
  }

  function recarregar() {
    lerCatalogo();
    const novo = { skills: new Map(), agentes: new Map() };
    for (const tipo of Object.keys(novo)) {
      for (const arq of listarMd(dirViva(tipo))) {
        const item = carregarArquivo(tipo, dirViva(tipo), arq);
        if (!item) continue;
        // `seed` diz ao admin se o texto vem do repositório (volta no boot se
        // removido) ou foi criado só em produção.
        item.seed = fs.existsSync(path.join(seedDir, tipo, arq));
        novo[tipo].set(item.nome, item);
      }
    }
    // Agente que cita skill inexistente não some: a Ísis só não vai achar a
    // skill quando pedir. Fica registrado para o admin consertar.
    for (const ag of novo.agentes.values()) {
      const faltando = (ag.meta.skills || []).filter(s => !novo.skills.has(s));
      if (faltando.length) log('warning', `Ísis: agente "${ag.nome}" cita skills que não existem: ${faltando.join(', ')}`);
    }
    cache = novo;
    etag = Date.now() + '-' + (++geracaoEtag);
  }

  // Seed → viva. Nunca apaga o que está na viva; só cria o que falta e sobe o
  // que o repo versionou acima. Assim o admin pode ajustar texto em produção
  // sem ser atropelado pelo próximo deploy — até alguém subir a `versao`.
  function semear() {
    let criados = 0, atualizados = 0;
    for (const tipo of Object.keys(TIPOS)) {
      const dirSeed = path.join(seedDir, tipo);
      fs.mkdirSync(dirViva(tipo), { recursive: true });
      for (const arq of listarMd(dirSeed)) {
        const semente = carregarArquivo(tipo, dirSeed, arq);
        if (!semente) continue;
        const destino = arqViva(tipo, semente.nome);
        let atual = null;
        if (fs.existsSync(destino)) atual = carregarArquivo(tipo, dirViva(tipo), arq);
        if (!atual) { fs.writeFileSync(destino, semente.texto); criados++; continue; }
        if (semente.meta.versao > atual.meta.versao) { fs.writeFileSync(destino, semente.texto); atualizados++; }
      }
    }
    if (criados || atualizados) {
      log('info', `Ísis: seed de skills/agentes — ${criados} criado(s), ${atualizados} atualizado(s).`);
    }
  }

  // ── Leitura ───────────────────────────────────────────────────────────
  function resumo(item) {
    const m = item.meta;
    return {
      nome: item.nome, titulo: m.titulo, descricao: m.descricao,
      gatilhos: m.gatilhos || [], versao: m.versao, seed: !!item.seed,
      ...(m.acoes && m.acoes.length ? { acoes: m.acoes } : {}),
      ...(m.skills ? { skills: m.skills } : {}),
      ...(m.pre_requisitos ? { pre_requisitos: m.pre_requisitos } : {}),
    };
  }

  function cardapio() {
    const ordenar = (a, b) => a.nome.localeCompare(b.nome, 'pt-BR');
    return {
      etag,
      skills: [...cache.skills.values()].map(resumo).sort(ordenar),
      agentes: [...cache.agentes.values()].map(resumo).sort(ordenar),
    };
  }

  function obter(tipo, nome) {
    const item = cache[tipo] && cache[tipo].get(nome);
    if (!item) return null;
    return { ...resumo(item), tipo: TIPOS[tipo], acoes: item.meta.acoes || [], consultas: item.meta.consultas || [],
      formatos: item.meta.formatos || [], corpo: item.corpo.trim(), texto: item.texto };
  }

  // ── Escrita (admin) ───────────────────────────────────────────────────
  function gravar(tipo, nome, texto, usuario) {
    if (!TIPOS[tipo]) return { ok: false, status: 404, erros: ['Tipo desconhecido.'] };
    if (!NOME_RE.test(nome)) return { ok: false, status: 400, erros: ['Nome inválido: use 3–40 caracteres, minúsculas, dígitos e hífen.'] };
    if (typeof texto !== 'string') return { ok: false, status: 400, erros: ['Envie o conteúdo em "texto".'] };
    const v = validar(tipo, nome, texto);
    if (!v.ok) return { ok: false, status: 400, erros: v.erros };
    fs.mkdirSync(dirViva(tipo), { recursive: true });
    const existia = fs.existsSync(arqViva(tipo, nome));
    if (!existia && cache[tipo].size >= ITENS_MAX) {
      return { ok: false, status: 409, erros: [`Já há ${ITENS_MAX} ${tipo} — o teto. Remova ou reaproveite uma antes de criar outra.`] };
    }
    // Sem fila de escrita de propósito: daqui até o fim de `recarregar()` não
    // há `await`, então dois PUTs nunca se intercalam no mesmo processo.
    fs.writeFileSync(arqViva(tipo, nome), texto);
    recarregar();
    log('info', `Ísis: ${TIPOS[tipo]} "${nome}" ${existia ? 'alterada' : 'criada'} por "${usuario}" (v${v.meta.versao})`,
      { evento: 'isis-skill', tipo: TIPOS[tipo], nome, usuario });
    return { ok: true, status: existia ? 200 : 201, item: obter(tipo, nome) };
  }

  function remover(tipo, nome, usuario) {
    if (!TIPOS[tipo] || !NOME_RE.test(nome)) return { ok: false, status: 404, erros: ['Não encontrado.'] };
    const arq = arqViva(tipo, nome);
    if (!fs.existsSync(arq)) return { ok: false, status: 404, erros: ['Não encontrado.'] };
    fs.unlinkSync(arq);
    // Se era seed, o próximo boot recria — o admin não consegue "perder" uma
    // skill do repo, só uma que ele mesmo criou. Aviso para não surpreender.
    const eraSeed = fs.existsSync(path.join(seedDir, tipo, nome + '.md'));
    recarregar();
    log('info', `Ísis: ${TIPOS[tipo]} "${nome}" removida por "${usuario}"${eraSeed ? ' (volta no próximo reinício: é do repositório)' : ''}`,
      { evento: 'isis-skill', tipo: TIPOS[tipo], nome, usuario });
    return { ok: true, status: 200, eraSeed };
  }

  // ── Propostas (modo aprendizado) ──────────────────────────────────────
  const PROPOSTAS = path.join(VIVA, 'propostas');
  function arqProposta(nome) { return path.join(PROPOSTAS, nome + '.md'); }

  function listarPropostas() {
    return listarMd(PROPOSTAS).map(arq => {
      const nome = arq.slice(0, -3);
      if (!NOME_RE.test(nome)) return null;
      let texto = '';
      try { texto = fs.readFileSync(arqProposta(nome), 'utf8'); } catch { return null; }
      const { meta } = parseFrontmatter(texto);
      let em = null;
      try { em = fs.statSync(arqProposta(nome)).mtime.toISOString(); } catch { /* ok */ }
      return { nome, titulo: (meta && meta.titulo) || nome, descricao: (meta && meta.descricao) || '',
        autor: (meta && meta.autor) || '', em, existe: cache.skills.has(nome), texto };
    }).filter(Boolean).sort((a, b) => String(b.em).localeCompare(String(a.em)));
  }

  // Valida como skill de verdade (mesmas regras do PUT) para o admin receber
  // algo publicável, não um rascunho que vai falhar na aprovação.
  function propor(nome, texto, usuario) {
    if (!NOME_RE.test(nome)) return { ok: false, status: 400, erros: ['Nome inválido: use 3–40 caracteres, minúsculas, dígitos e hífen.'] };
    if (typeof texto !== 'string') return { ok: false, status: 400, erros: ['Envie o conteúdo em "texto".'] };
    const v = validar('skills', nome, texto);
    if (!v.ok) return { ok: false, status: 400, erros: v.erros };
    fs.mkdirSync(PROPOSTAS, { recursive: true });
    const existia = fs.existsSync(arqProposta(nome));
    if (!existia && listarMd(PROPOSTAS).length >= PROPOSTAS_MAX) {
      return { ok: false, status: 409, erros: [`Já há ${PROPOSTAS_MAX} propostas aguardando revisão — peça ao administrador para revisar antes de enviar outra.`] };
    }
    // Autor vai no frontmatter (o admin vê de quem é) sem confiar no que o
    // cliente mandou: sobrescreve qualquer "autor:" do texto.
    const semAutor = texto.replace(/^autor:.*\r?\n/m, '');
    const comAutor = semAutor.replace(/^---\r?\n/, `---\nautor: ${String(usuario || '').replace(/[\r\n]/g, ' ').slice(0, 60)}\n`);
    fs.writeFileSync(arqProposta(nome), comAutor);
    log('info', `Ísis: proposta de skill "${nome}" ${existia ? 'atualizada' : 'enviada'} por "${usuario}"`,
      { evento: 'isis-proposta', nome, usuario });
    return { ok: true, status: existia ? 200 : 201 };
  }

  function aprovarProposta(nome, usuario) {
    if (!NOME_RE.test(nome) || !fs.existsSync(arqProposta(nome))) return { ok: false, status: 404, erros: ['Proposta não encontrada.'] };
    const texto = fs.readFileSync(arqProposta(nome), 'utf8').replace(/^autor:.*\r?\n/m, '');
    const r = gravar('skills', nome, texto, usuario);
    if (!r.ok) return r;
    fs.unlinkSync(arqProposta(nome));
    log('info', `Ísis: proposta "${nome}" aprovada por "${usuario}"`, { evento: 'isis-proposta', nome, usuario });
    return r;
  }

  function recusarProposta(nome, usuario) {
    if (!NOME_RE.test(nome) || !fs.existsSync(arqProposta(nome))) return { ok: false, status: 404, erros: ['Proposta não encontrada.'] };
    fs.unlinkSync(arqProposta(nome));
    log('info', `Ísis: proposta "${nome}" recusada por "${usuario}"`, { evento: 'isis-proposta', nome, usuario });
    return { ok: true, status: 200 };
  }

  // ── Rotas ─────────────────────────────────────────────────────────────
  function montarRotas(app, { authLeitura, authEscrita, usuarioSiga }) {
    app.get('/api/siga/isis/cardapio', authLeitura, (req, res) => {
      if (req.headers['if-none-match'] === etag) return res.status(304).end();
      res.set('ETag', etag);
      res.json(cardapio());
    });
    app.get('/api/siga/isis/acoes', authLeitura, (_req, res) => res.json(catalogo));
    for (const tipo of Object.keys(TIPOS)) {
      app.get(`/api/siga/isis/${tipo}/:nome`, authLeitura, (req, res) => {
        const nome = String(req.params.nome || '');
        if (!NOME_RE.test(nome)) return res.status(400).json({ error: 'Nome inválido.' });
        const item = obter(tipo, nome);
        if (!item) return res.status(404).json({ error: `Não existe ${TIPOS[tipo]} chamada "${nome}".` });
        res.json(item);
      });
      app.put(`/api/siga/isis/${tipo}/:nome`, authEscrita, (req, res) => {
        const r = gravar(tipo, String(req.params.nome || ''), (req.body || {}).texto, usuarioSiga(req));
        if (!r.ok) return res.status(r.status).json({ error: r.erros.join(' '), erros: r.erros });
        res.status(r.status).json(r.item);
      });
      app.delete(`/api/siga/isis/${tipo}/:nome`, authEscrita, (req, res) => {
        const r = remover(tipo, String(req.params.nome || ''), usuarioSiga(req));
        if (!r.ok) return res.status(r.status).json({ error: r.erros.join(' ') });
        res.json({ ok: true, eraSeed: r.eraSeed });
      });
    }
    // Modo aprendizado. Quem tem o módulo propõe; admin (mesma auth de
    // escrita) publica direto, sem passar pela fila.
    app.post('/api/siga/isis/propostas', authLeitura, (req, res) => {
      const b = req.body || {};
      const nome = String(b.nome || '');
      const usuario = usuarioSiga(req);
      const admin = req.sigaUser && req.sigaUser.role === 'admin';
      const r = admin ? gravar('skills', nome, b.texto, usuario) : propor(nome, b.texto, usuario);
      if (!r.ok) return res.status(r.status).json({ error: r.erros.join(' '), erros: r.erros });
      res.status(r.status).json({ ok: true, publicada: !!admin, nome });
    });
    app.get('/api/siga/isis/propostas', authEscrita, (_req, res) => res.json(listarPropostas()));
    app.post('/api/siga/isis/propostas/:nome/aprovar', authEscrita, (req, res) => {
      const r = aprovarProposta(String(req.params.nome || ''), usuarioSiga(req));
      if (!r.ok) return res.status(r.status).json({ error: r.erros.join(' '), erros: r.erros });
      res.json({ ok: true, item: r.item });
    });
    app.delete('/api/siga/isis/propostas/:nome', authEscrita, (req, res) => {
      const r = recusarProposta(String(req.params.nome || ''), usuarioSiga(req));
      if (!r.ok) return res.status(r.status).json({ error: r.erros.join(' ') });
      res.json({ ok: true });
    });
  }

  function iniciar() {
    lerCatalogo();
    try { semear(); } catch (e) { log('warning', 'Ísis: seed de skills falhou: ' + e.message); }
    recarregar();
  }

  return { iniciar, recarregar, cardapio, obter, gravar, remover, validar, montarRotas,
    propor, listarPropostas, aprovarProposta, recusarProposta,
    _parseFrontmatter: parseFrontmatter };
}

module.exports = { criar, parseFrontmatter };

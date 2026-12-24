'use strict';
// Teste original do IACTO (t_ia_cerca.js), agora sobre a tela portada.
/*
 * Implantação IA — cerca da IA contra exclusão de formulário/fluxo (IIAA-0002).
 *
 * Executa o bloco REAL entre ===IA-CERCA-INICIO/FIM=== e o interceptor de
 * fetch logo abaixo dele, e prova que:
 *
 *   1. iaCercaRotaBloqueada pega só Formulario/Fluxo Excluir|Remover|Deletar
 *      (qualquer caixa, com/sem /api, barra final, %2F); exclusões de outras
 *      coisas (Etapa/ExcluirEtapaAcao, Fluxo/ExcluirCopiaCampo, Regra/Excluir)
 *      e as gravações normais passam;
 *   2. iaCercaEtapas acusa etapa existente que sumiu e formulário
 *      desvinculado; etapa nova, renomeada, reordenada ou com formulário
 *      trocado passa;
 *   3. iaCercaRotuloBloqueado recusa "Excluir etapa", "Excluir o formulário",
 *      "Remover fluxo", mas não "Excluir caixa de texto" nem "Remover os
 *      campos selecionados do formulário";
 *   4. iaComOrigem liga a origem durante a execução, mantém a janela depois e
 *      desliga ao fim da janela; erro dentro não deixa o nível preso;
 *   5. interceptor: dentro da origem IA, exclusão de formulário/fluxo volta
 *      403 sem chamar o servidor, e as demais chamadas ao ACTO saem com
 *      X-SIGA-Origem: ia; fora da origem, a mesma exclusão segue (manual) e
 *      sem a marca;
 *   6. os caminhos da IA estão ligados à cerca (copExecutarAcao, plano,
 *      alterar fluxo, salvar etapas, editar_etapas, clicar_elemento).
 *
 * Roda com Node puro: node t_ia_cerca.js
 */
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const HTML_PATH = process.env.IMPLANTACAO_HTML || require('./montarHtml.cjs');
const SRC = fs.readFileSync(HTML_PATH, 'utf-8');

const INI = '// ===IA-CERCA-INICIO===', FIM = '// ===IA-CERCA-FIM===';
const a = SRC.indexOf(INI), b = SRC.indexOf(FIM);
assert.ok(a > 0 && b > a, 'marcadores IA-CERCA não encontrados no index.html');
const BLOCO = SRC.slice(a, b);
const ii = SRC.indexOf('// ── SIGA fetch interceptor', b);
const fi = SRC.indexOf('function getFluxosUrl', ii);
assert.ok(ii > b && fi > ii, 'interceptor de fetch não encontrado logo após a cerca');
const INTERCEPTOR = SRC.slice(ii, fi);

let falhas = 0;
async function caso(nome, fn) {
  try { await fn(); console.log('  ok  ' + nome); }
  catch (e) { falhas++; console.log('  FALHA ' + nome + '\n        ' + e.message); }
}

function montar() {
  const chamadas = [];
  const store = { siga_token: 'tok-siga' };
  const ctx = {
    console, URL, Request, Response, Headers, Date, Promise, JSON, Math, Object, String, Number, Set, Map, Array,
    decodeURIComponent,
    location: { protocol: 'https:' },
    localStorage: { getItem: k => store[k] || null },
    ACTO_ENVS: { acto: { backend: 'https://os.acto.net.br' }, manaus: { backend: 'https://app-manaus-prd-backsitev1.azurewebsites.net' } },
  };
  ctx.window = {
    fetch: async (url, opts) => {
      chamadas.push({ url, opts });
      return new Response('{"result":true}', { status: 200, headers: { 'Content-Type': 'application/json' } });
    }
  };
  vm.createContext(ctx);
  vm.runInContext(BLOCO + '\n' + INTERCEPTOR + `
    ;globalThis.__t = { iaCercaRotaBloqueada, iaCercaEtapas, iaCercaRotuloBloqueado, iaComOrigem, iaOrigemAtiva,
      IA_CERCA_MSG, IA_ORIGEM_JANELA_MS,
      zerarJanela: () => { iaOrigemAte = 0; }, nivel: () => iaOrigemNivel };`, ctx, { filename: 'ia-cerca.js' });
  return { t: ctx.__t, fetch: ctx.window.fetch, chamadas };
}

(async () => {
  const { t, fetch, chamadas } = montar();
  const B = 'https://os.acto.net.br';

  console.log('== 1. rotas ==');
  await caso('exclusão de formulário/fluxo bloqueada em todas as grafias', () => {
    ['/api/Formulario/Excluir', '/api/Fluxo/Excluir', '/api/formulario/excluir/', '/Fluxo/Excluir?codFluxo=3',
      '/api//Formulario//Excluir', '/api/Formulario%2FExcluir', '/api/Fluxo/Remover', '/api/Formulario/Deletar']
      .forEach(r => assert.strictEqual(t.iaCercaRotaBloqueada(B + r), true, r));
  });
  await caso('demais rotas passam', () => {
    ['/api/Formulario/Atualizar', '/api/Formulario/Inserir', '/api/Fluxo/Cadastrar', '/api/Fluxo/Atualizar',
      '/api/Etapa/ExcluirEtapaAcao?codGrupoRegra=1', '/api/Fluxo/ExcluirCopiaCampo', '/api/Regra/Excluir',
      '/api/Etapa/ExcluirEstrutura', '/api/Formulario/ExcluirFluxosDescricao']
      .forEach(r => assert.strictEqual(t.iaCercaRotaBloqueada(B + r), false, r));
    assert.strictEqual(t.iaCercaRotaBloqueada(''), false);
  });

  console.log('== 2. etapas ==');
  const orig = [
    { codEtapa: 10, nome: 'ABERTURA', codFormulario: 100 },
    { codEtapa: 11, nome: 'ANÁLISE', codFormulario: 101 },
    { codEtapa: 12, nome: 'FIM', codFormulario: '' },
  ];
  const copia = () => JSON.parse(JSON.stringify(orig));
  await caso('renomear, reordenar, trocar formulário e incluir etapa nova passam', () => {
    const ed = copia();
    ed[0].nome = 'SOLICITAÇÃO'; ed[1].codFormulario = 555; ed.reverse();
    ed.push({ id: -1, nome: 'VISTORIA', codFormulario: '' });
    assert.strictEqual(t.iaCercaEtapas(orig, ed).length, 0);
  });
  await caso('etapa existente que sumiu é acusada', () => {
    const ed = copia().filter(e => e.codEtapa !== 11);
    const v = t.iaCercaEtapas(orig, ed);
    assert.strictEqual(v.length, 1);
    assert.ok(/excluir a etapa "ANÁLISE"/.test(v[0]), v[0]);
  });
  await caso('formulário desvinculado é acusado; etapa que já não tinha não', () => {
    const ed = copia(); ed[0].codFormulario = ''; ed[2].codFormulario = '';
    const v = t.iaCercaEtapas(orig, ed);
    assert.strictEqual(v.length, 1);
    assert.ok(/desvincular o formulário da etapa "ABERTURA"/.test(v[0]), v[0]);
  });
  await caso('etapa identificada por id (sem codEtapa) também conta', () => {
    const o = [{ id: 7, nome: 'X', codFormulario: 1 }];
    assert.strictEqual(t.iaCercaEtapas(o, []).length, 1);
    assert.strictEqual(t.iaCercaEtapas(o, [{ id: 7, nome: 'Y', codFormulario: 2 }]).length, 0);
  });

  console.log('== 3. rótulos de clique ==');
  await caso('excluir formulário/fluxo/etapa recusado', () => {
    ['✕ Excluir etapa', 'Excluir o formulário', 'Remover fluxo', 'APAGAR ESTE FLUXO', 'deletar a etapa']
      .forEach(r => assert.strictEqual(t.iaCercaRotuloBloqueado(r), true, r));
  });
  await caso('outras exclusões não são confundidas', () => {
    ['Excluir caixa de texto', 'Remover os campos selecionados do formulário', 'Excluir ação', 'Excluir cópia',
      'Salvar Formulário', 'Excluir a seção inteira (todos os campos dela)', 'Salvar etapas no ACTO']
      .forEach(r => assert.strictEqual(t.iaCercaRotuloBloqueado(r), false, r));
  });

  console.log('== 4. origem ==');
  await caso('iaComOrigem liga durante e mantém a janela; erro não prende o nível', async () => {
    t.zerarJanela();
    assert.strictEqual(t.iaOrigemAtiva(), false);
    let durante = null;
    await t.iaComOrigem(async () => { durante = t.iaOrigemAtiva(); });
    assert.strictEqual(durante, true);
    assert.strictEqual(t.iaOrigemAtiva(), true, 'janela pós-ação devia manter a origem');
    await assert.rejects(t.iaComOrigem(async () => { throw new Error('x'); }));
    assert.strictEqual(t.nivel(), 0);
    t.zerarJanela();
    assert.strictEqual(t.iaOrigemAtiva(), false);
    assert.ok(t.IA_ORIGEM_JANELA_MS > 0 && t.IA_ORIGEM_JANELA_MS <= 15000);
  });

  console.log('== 5. interceptor ==');
  await caso('IA: exclusão de formulário volta 403 sem chamar o servidor', async () => {
    chamadas.length = 0;
    const r = await t.iaComOrigem(() => fetch(B + '/api/Formulario/Excluir', { method: 'DELETE', body: '{}' }));
    assert.strictEqual(r.status, 403);
    const d = await r.json();
    assert.strictEqual(d.result, false);
    assert.strictEqual(d.message, t.IA_CERCA_MSG);
    assert.strictEqual(chamadas.length, 0);
    t.zerarJanela();
  });
  await caso('IA: exclusão de fluxo em outro ambiente também barra', async () => {
    chamadas.length = 0;
    const r = await t.iaComOrigem(() => fetch('https://app-manaus-prd-backsitev1.azurewebsites.net/api/Fluxo/Excluir', { method: 'DELETE' }));
    assert.strictEqual(r.status, 403);
    assert.strictEqual(chamadas.length, 0);
    t.zerarJanela();
  });
  await caso('IA: demais chamadas saem marcadas com X-SIGA-Origem: ia', async () => {
    chamadas.length = 0;
    const r = await t.iaComOrigem(() => fetch(B + '/api/Formulario/Atualizar', { method: 'POST', body: '{"a":1}' }));
    assert.strictEqual(r.status, 200);
    assert.strictEqual(chamadas.length, 1);
    assert.ok(/\/api\/acto\/forward$/.test(chamadas[0].url));
    assert.strictEqual(chamadas[0].opts.headers['X-SIGA-Origem'], 'ia');
    assert.strictEqual(chamadas[0].opts.headers.Authorization, 'Bearer tok-siga');
    t.zerarJanela();
  });
  await caso('manual: a mesma exclusão segue para o servidor, sem marca', async () => {
    chamadas.length = 0;
    t.zerarJanela();
    const r = await fetch(B + '/api/Formulario/Excluir', { method: 'DELETE', body: '{}' });
    assert.strictEqual(r.status, 200);
    assert.strictEqual(chamadas.length, 1);
    assert.strictEqual(chamadas[0].opts.headers['X-SIGA-Origem'], undefined);
    assert.strictEqual(JSON.parse(chamadas[0].opts.body).method, 'DELETE');
  });
  await caso('URL fora do ACTO não é tocada', async () => {
    chamadas.length = 0;
    await t.iaComOrigem(() => fetch('/api/siga/isis/cardapio'));
    assert.strictEqual(chamadas[0].url, '/api/siga/isis/cardapio');
    t.zerarJanela();
  });

  console.log('== 6. ligações ==');
  const corpo = nome => {
    const i = SRC.indexOf(nome);
    assert.ok(i > 0, nome + ' não encontrado');
    return SRC.slice(i, i + 2500);
  };
  await caso('copExecutarAcao roda a ação dentro de iaComOrigem', () => {
    assert.ok(/await iaComOrigem\(\(\) => executar\(obj\)\)/.test(corpo('async function copExecutarAcao(')));
  });
  await caso('iaExecutarPlano e iaAlterarFluxo passam por iaComOrigem', () => {
    assert.ok(/function iaExecutarPlano\((retomar)?\) \{ return iaComOrigem\((iaExecutarPlanoNucleo|\(\) => iaExecutarPlanoNucleo\(retomar\))\); \}/.test(SRC));
    assert.ok(SRC.includes('function iaAlterarFluxo() { return iaComOrigem(iaAlterarFluxoNucleo); }'));
  });
  await caso('salvarEtapasFluxo confere iaCercaEtapas quando a origem é IA', () => {
    const c = corpo('async function salvarEtapasFluxo(');
    assert.ok(/if \(iaOrigemAtiva\(\)\) \{\s*const violacoes = iaCercaEtapas\(etFluxo\.etapas, etEtapas\)/.test(c));
  });
  await caso('clicar_elemento confere o rótulo (com title) antes do confirmado', () => {
    const c = corpo('async function copClicarElemento(');
    const iCerca = c.indexOf('iaCercaRotuloBloqueado(descricao)');
    const iConf = c.indexOf('!obj.confirmado');
    assert.ok(iCerca > 0 && iConf > iCerca, 'cerca do rótulo deve vir antes da confirmação');
    assert.ok(c.includes("el.getAttribute('title')"));
  });
  await caso('editar_etapas recusa desvincular formulário existente', () => {
    const c = corpo('async editar_etapas(obj)');
    assert.ok(/if \(etEtapas\[i\]\.codFormulario && !novoForm\)/.test(SRC.slice(SRC.indexOf('async editar_etapas(obj)'), SRC.indexOf('async editar_etapas(obj)') + 4000)), c.slice(0, 80));
  });
  await caso('prompt base anuncia o limite fixo', () => {
    assert.ok(/LIMITE FIXO: eu NÃO excluo formulários nem fluxos no ACTO/.test(SRC));
  });

  console.log(falhas ? `\n${falhas} FALHA(S)` : '\nTodos os casos passaram.');
  process.exit(falhas ? 1 : 0);
})().catch(e => { console.error(e); process.exit(2); });

// Trocar de ambiente e desistir da senha não pode deixar a lista de fluxos presa em "Carregando...".
'use strict';
const fs = require('fs');
const path = require('path');
const vm = require('vm');
const assert = require('assert');

const codigo = fs.readFileSync(path.join(__dirname, '..', 'original', 'js', '03-login-clientes-ambientes.js'), 'utf8');

const elementos = {}, guardado = {};
const $ = id => elementos[id] || (elementos[id] = { innerHTML: '', textContent: '', value: '', style: {}, classList: { add() {}, remove() {} } });
const ctx = {
  console, $, ACTO_ENVS: { acto: { label: 'ACTO (Padrão)' }, homolog: { label: 'ACTO Homologação' } },
  activeEnvKey: 'acto', paramClientes: [{ chave: 'Cliente', valor: '1' }], activeClientIdx: 0, loggedUser: 'u',
  sessionStorage: { setItem: (k, v) => { guardado[k] = v; }, getItem: k => guardado[k] ?? null, removeItem: k => delete guardado[k] },
};
vm.createContext(ctx);
vm.runInContext(codigo, ctx);

(async () => {
  let senhaPedida = 0;
  ctx.askEnvAuth = async () => { senhaPedida++; return null; };   // fecha a janela sem senha
  ctx.openClientModal = () => {};
  $('svcList').innerHTML = 'fluxos do cliente atual';

  // clica no item da lista como a tela faz (o índice vem do HTML desenhado)
  ctx.norm = s => String(s || '').toLowerCase();
  ctx.esc = s => String(s);
  ctx.initials = () => 'A';
  ctx.filtClients = ctx.getAllClients();
  ctx.renderClients();
  const clicado = Number(/onclick="selectClient\((-?\d+)\)">\s*<div class="mav">A<\/div>\s*<div><div class="mitem-name">ACTO Homologação/.exec($('clientList').innerHTML)?.[1]);
  await ctx.selectClient(clicado);
  assert.strictEqual(senhaPedida, 1, 'clicar no ambiente abre o login dele');
  assert.strictEqual($('svcList').innerHTML, 'fluxos do cliente atual');
  assert.strictEqual(ctx.activeClientIdx, 0);
  assert.strictEqual(guardado.acto_clientIdx, undefined, 'ambiente virtual não é guardado como cliente');
  console.log('troca de ambiente cancelada mantém a tela — OK');
})().catch(e => { console.error(e); process.exit(1); });

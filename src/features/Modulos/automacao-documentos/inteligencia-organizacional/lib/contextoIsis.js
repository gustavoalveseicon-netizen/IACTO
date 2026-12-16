import { CHAVE_SEGREDO, MARCA, limitarHtml, ocultarPii, ocultarSegredos, pareceSegredo, primeiroNome, temPii } from './isis.js';

// Contexto da tela para a Ísis: tela, estrutura aberta, aba ativa, controles visíveis e um HTML resumido.
// Tudo é montado a partir de uma CÓPIA do DOM do módulo (`[data-io-raiz]`; a tela não é alterada) e filtrado aqui,
// no navegador, antes de qualquer envio. O painel da Ísis fica fora dessa raiz, então nunca entra no contexto.

const ACIONAVEIS_MAX = 200;
const ACIONAVEL_TEXTO_MAX = 60;
const SELETOR_ACIONAVEIS = 'button, a, input, textarea, select, [role="button"], [role="tab"], [role="menuitem"]';
const ATRIBUTOS = new Set(['id', 'class', 'name', 'type', 'role', 'placeholder', 'aria-label', 'title', 'href', 'disabled', 'checked', 'selected', 'value', 'maxlength',
  'aria-selected', 'aria-expanded', 'aria-checked', 'aria-current', 'aria-disabled']);
const NOME_TELA = { estruturas: 'Tela 1 · Estruturas Organizacionais', detalhes: 'Tela 2 · Editar estrutura' };

export const raizDoModulo = () => document.querySelector('[data-io-raiz]');

function visivel(el) {
  if (typeof el.checkVisibility === 'function') {
    try { return el.checkVisibility({ checkOpacity: false, checkVisibilityCSS: true }); } catch { /* cai no cálculo manual */ }
  }
  for (let atual = el; atual; atual = atual.parentElement) {
    const css = getComputedStyle(atual);
    if (css.display === 'none' || css.visibility === 'hidden') return false;
  }
  return true;
}

// Janela por cima da tela: é o que a pessoa está vendo e mexendo.
export function janelaAberta(raiz) {
  const abertas = [...raiz.querySelectorAll('dialog[open]')].filter(visivel);
  return abertas.length ? abertas[abertas.length - 1] : null;
}

function ehSegredo(el) {
  const tipo = String(el.type || el.getAttribute('type') || '').toLowerCase();
  return tipo === 'password' || tipo === 'hidden' || CHAVE_SEGREDO.test(el.id || '') || CHAVE_SEGREDO.test(el.getAttribute('name') || '');
}

export function listarAcionaveis(raiz) {
  const elementos = [...raiz.querySelectorAll(SELETOR_ACIONAVEIS)]
    .filter(el => !el.disabled && el.getAttribute('aria-disabled') !== 'true' && visivel(el));
  const linhas = [];
  for (const el of elementos) {
    if (linhas.length >= ACIONAVEIS_MAX) {
      linhas.push(`… (${elementos.length - ACIONAVEIS_MAX} a mais, cortados aqui)`);
      break;
    }
    const segredo = ehSegredo(el);
    const bruto = (segredo ? '' : el.value) || el.textContent || el.getAttribute('aria-label') || el.getAttribute('title') || el.placeholder || (segredo ? '(campo protegido)' : '');
    let texto = String(bruto).trim().replace(/\s+/g, ' ').slice(0, ACIONAVEL_TEXTO_MAX);
    if (!texto) continue;
    texto = pareceSegredo(texto) ? MARCA : ocultarSegredos(ocultarPii(texto));
    const papel = el.getAttribute('role') === 'tab' ? 'tab' : el.tagName.toLowerCase();
    linhas.push(`- [${papel}]${el.id ? ' #' + el.id : ''} "${texto}"${segredo ? ' — segredo, nunca peça nem repita o valor' : ''}`);
  }
  return linhas;
}

function coletarNos(raiz, tipo) {
  const lista = [];
  const it = document.createNodeIterator(raiz, tipo);
  for (let n = it.nextNode(); n; n = it.nextNode()) lista.push(n);
  return lista;
}

export function htmlResumido(raiz) {
  const copia = raiz.cloneNode(true);
  copia.querySelectorAll('script, style, svg, noscript, link, template').forEach(n => n.remove());
  // O que o módulo esconde (avisos, estados de erro, janelas fechadas) não está na tela: não vai ao modelo.
  copia.querySelectorAll('[hidden], dialog:not([open])').forEach(n => n.remove());
  coletarNos(copia, NodeFilter.SHOW_COMMENT).forEach(n => n.remove());

  copia.querySelectorAll('*').forEach(el => {
    const valor = el.getAttribute('value') || '';
    if (ehSegredo(el) || pareceSegredo(valor) || temPii(valor)) el.removeAttribute('value');
    const href = el.getAttribute('href');
    if (href && (CHAVE_SEGREDO.test(href) || pareceSegredo(href))) el.removeAttribute('href');
    [...el.attributes].forEach(a => {
      if (!ATRIBUTOS.has(a.name)) { el.removeAttribute(a.name); return; }
      const limpo = ocultarSegredos(ocultarPii(a.value));
      if (limpo !== a.value) el.setAttribute(a.name, limpo);
    });
  });
  // Texto visível (célula de tabela, rótulo preenchido) também pode ter CPF, e-mail ou token de cliente.
  coletarNos(copia, NodeFilter.SHOW_TEXT).forEach(n => {
    const v = n.nodeValue;
    if (!v) return;
    n.nodeValue = pareceSegredo(v.trim()) ? MARCA : ocultarSegredos(ocultarPii(v));
  });
  return limitarHtml((copia.outerHTML || '').replace(/\s+/g, ' ').trim());
}

// Devolve { linhas, acionaveis, html } para o prompt, ou null quando o módulo não está na tela.
// `contexto` (props do painel): { modulo, tela, cliente, estrutura }; `usuario`: login da sessão (só o primeiro nome vai).
export function coletarContexto({ contexto = {}, usuario = '', raiz = raizDoModulo() } = {}) {
  if (!raiz) return null;
  const telaDom = raiz.getAttribute('data-io-tela');
  const tela = contexto.tela || NOME_TELA[telaDom] || null;
  const estrutura = contexto.estrutura || raiz.getAttribute('data-io-estrutura') || '';
  const linhas = [
    `Módulo: ${contexto.modulo || 'Inteligência Organizacional'}`,
    `Pessoa logada: ${primeiroNome(usuario) || '—'}`,
    `Cliente: ${ocultarPii(contexto.cliente || '—')}`,
    `Tela aberta: ${tela || '—'}`,
  ];
  if (estrutura) linhas.push(`Estrutura aberta: ${ocultarPii(estrutura)}`);
  const aba = [...raiz.querySelectorAll('[role="tab"][aria-selected="true"]')].find(visivel);
  if (aba) linhas.push(`Aba aberta: ${ocultarPii(aba.textContent.trim().replace(/\s+/g, ' '))}`);
  const janela = janelaAberta(raiz);
  if (janela) linhas.push('Há uma janela aberta por cima da tela; o contexto abaixo é dela.');
  const base = janela || raiz;
  return { linhas, acionaveis: listarAcionaveis(base), html: htmlResumido(base) };
}

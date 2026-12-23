'use strict';
// Navegador sem interface para o PDF do BPMN e as imagens do planejamento.
// Usa o Edge ou o Chrome já instalados (ou o Chromium do Playwright). Na Vercel não há navegador.
async function abrirNavegador() {
  if (process.env.VERCEL) throw new Error('Geração de imagem/PDF indisponível na Vercel. Use o formato .bpmn ou rode localmente.');
  const { chromium } = require('playwright-core');
  let ultima;
  for (const channel of ['msedge', 'chrome', undefined]) {
    try {
      return await chromium.launch({ headless: true, ...(channel ? { channel } : {}) });
    } catch (erro) { ultima = erro; }
  }
  throw new Error(`Nenhum navegador (Edge/Chrome) disponível: ${String(ultima?.message || '').split('\n')[0]}`);
}

module.exports = { abrirNavegador };

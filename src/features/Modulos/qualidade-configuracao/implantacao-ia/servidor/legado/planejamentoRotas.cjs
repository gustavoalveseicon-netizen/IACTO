'use strict';
// Documento Word do planejamento (/api/siga/isis/planejamento) e leitura de leis (/api/siga/isis/lei).
// Trecho portado do servidor do IACTO (Monitoração de API). As dependências chegam por parâmetro.
module.exports = function montar(deps) {
  const { app, authIsisLeitura, usuarioSiga, addLog, extrairPdf, extrairDocx } = deps;

const { gerarDocxPlano, gerarPacotePlano } = require('./planejamento.cjs');
const { rasterizarSvgs } = require('./planoDiagramas.cjs');
app.post('/api/siga/isis/planejamento', authIsisLeitura, async (req, res) => {
  const { plano, meta, formato } = req.body || {};
  if (!plano || typeof plano !== 'object' || Array.isArray(plano)) {
    return res.status(400).json({ error: 'Plano não recebido. Gere o planejamento de novo.' });
  }
  const pacote = formato === 'pacote';
  try {
    const m = { ...(meta && typeof meta === 'object' ? meta : {}), responsavel: usuarioSiga(req) };
    // Sem as imagens o documento ainda sai (com a nota do pacote .zip): falha
    // do Chromium só vai para o log.
    const rasterizar = (itens) => rasterizarSvgs(itens, {
      aoFalhar: (e) => addLog('warn', `Ísis: planejamento sem imagens (${String(e && e.message || e).slice(0, 160)})`),
    });
    const { buffer, nome } = await (pacote ? gerarPacotePlano : gerarDocxPlano)(plano, m, new Date(), { rasterizar });
    addLog('info', `Ísis: planejamento${pacote ? ' (pacote)' : ''} "${String(plano.programa && plano.programa.nome || '').slice(0, 80)}" gerado por ${usuarioSiga(req)}`);
    res.setHeader('Content-Type', pacote ? 'application/zip' : 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
    res.setHeader('Content-Disposition', `attachment; filename="${pacote ? 'plano.zip' : 'plano.docx'}"; filename*=UTF-8''${encodeURIComponent(nome)}`);
    res.send(buffer);
  } catch (e) {
    addLog('error', `Ísis: falha ao gerar planejamento: ${e.message}`);
    res.status(e.status || 500).json({ error: e.status ? e.message : 'Não consegui montar o documento. Tente de novo.' });
  }
});

// Texto da lei municipal informada no planejamento, como referência para a
// Ísis. O navegador não lê sites de terceiros (CORS), então o hub busca — com
// as travas contra SSRF de buscarLei.js — e devolve só o texto extraído.
// Uma busca por usuário por vez: é tráfego de saída a pedido de quem digita.
const { buscarLei, buscarHtmlSeguro } = require('./buscarLei.cjs');
const leiEmVoo = new Set();
app.post('/api/siga/isis/lei', authIsisLeitura, async (req, res) => {
  const url = String((req.body && req.body.url) || '').trim();
  if (!url || url.length > 2000) return res.status(400).json({ error: 'Informe o link da lei (até 2000 caracteres).' });
  const quem = usuarioSiga(req) || 'anon';
  if (leiEmVoo.has(quem)) return res.status(429).json({ error: 'Já estou lendo uma lei para você. Aguarde terminar.' });
  leiEmVoo.add(quem);
  try {
    const r = await buscarLei(url, { extrairPdf, extrairDocx });
    addLog('info', `Ísis: lei lida para o planejamento (${r.texto.length} caracteres) por ${quem}`);
    res.json(r);
  } catch (e) {
    const status = e.status || 502;
    if (status >= 500) addLog('warn', `Ísis: falha ao ler lei: ${String(e.message).slice(0, 200)}`);
    res.status(status).json({ error: 'Não consegui ler a lei: ' + (e.status ? e.message : 'falha de acesso ao site') + '.' });
  } finally {
    leiEmVoo.delete(quem);
  }
});


  return {  };
};

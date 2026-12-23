'use strict';
// Remonta a tela dividida (CSS e JS) numa única página temporária, no formato que os testes
// originais do IACTO esperam. Exporta o caminho do arquivo gerado.
const fs = require('fs');
const os = require('os');
const path = require('path');

const ORIGINAL = path.join(__dirname, '..', 'original');
const ler = (arquivo) => fs.readFileSync(path.join(ORIGINAL, arquivo), 'utf8');

// Os scripts consecutivos viram um só bloco, como no arquivo original.
const html = ler('index.html')
  .replace(/<link rel="stylesheet" href="(css\/[^"]+)">/g, (_, arquivo) => `<style>\n${ler(arquivo)}\n</style>`)
  .replace(/(?:[ \t]*<script src="js\/[^"]+"><\/script>\n)+/g, (bloco) => {
    const partes = [...bloco.matchAll(/src="(js\/[^"]+)"/g)].map((m) => ler(m[1]));
    return `  <script>\n${partes.join('\n')}\n  </script>\n`;
  });

const destino = path.join(os.tmpdir(), `implantacao-ia-montado-${process.pid}.html`);
fs.writeFileSync(destino, html);
process.once('exit', () => { try { fs.unlinkSync(destino); } catch { /* já removido */ } });

module.exports = destino;

// Busca local por relevância (BM25) nos trechos dos documentos.
export const normalizar = texto => String(texto).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

const VAZIAS = new Set(normalizar('a o as os um uma de do da das dos em no na nos nas por para com sem que se e ou é ser está estão ' +
  'como mais não ao aos à às seu sua quando onde qual quais este esta esse essa isso campo etapa fluxo').split(' '));
const termos = texto => (normalizar(texto).match(/[a-z0-9_]{2,}/g) || []).filter(t => !VAZIAS.has(t));

export function fatiar(texto, tamanho = 800) {
  const trechos = [];
  let atual = '';
  for (const linha of texto.split('\n')) {
    for (let i = 0; i < linha.length || i === 0; i += tamanho) {
      const parte = linha.slice(i, i + tamanho);
      if (atual && atual.length + parte.length + 1 > tamanho) { trechos.push(atual.trim()); atual = ''; }
      atual += `${parte}\n`;
    }
  }
  if (atual.trim()) trechos.push(atual.trim());
  return trechos.filter(t => t.length > 40);
}

export function ranquear(consulta, itens, quantos) {
  const busca = [...new Set(termos(consulta))];
  if (!busca.length || !itens.length) return [];
  const docs = itens.map(item => {
    const contagem = new Map();
    for (const t of termos(item.texto)) contagem.set(t, (contagem.get(t) || 0) + 1);
    return { item, contagem, tamanho: [...contagem.values()].reduce((a, b) => a + b, 0) };
  });
  const media = docs.reduce((a, d) => a + d.tamanho, 0) / docs.length || 1;
  const frequencia = new Map(busca.map(t => [t, docs.filter(d => d.contagem.has(t)).length]));
  return docs.map(d => {
    let pontos = 0, achados = 0;
    for (const t of busca) {
      const f = d.contagem.get(t);
      if (!f) continue;
      achados++;
      const idf = Math.log(1 + (docs.length - frequencia.get(t) + 0.5) / (frequencia.get(t) + 0.5));
      pontos += idf * (f * 2.2) / (f + 1.2 * (0.25 + 0.75 * d.tamanho / media));
    }
    return { item: d.item, pontos, achados };
  }).filter(r => r.achados >= Math.min(2, busca.length)).sort((a, b) => b.pontos - a.pontos).slice(0, quantos).map(r => r.item);
}

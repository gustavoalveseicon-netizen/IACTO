export async function capturarTela() {
  const { default: html2canvas } = await import('html2canvas');
  const canvas = await html2canvas(document.body, {
    backgroundColor: '#ffffff', useCORS: false, logging: false,
    scale: Math.min(1, 1200 / window.innerWidth),
    x: window.scrollX, y: window.scrollY,
    width: document.documentElement.clientWidth, height: document.documentElement.clientHeight,
    scrollX: 0, scrollY: 0,
    onclone: documento => documento.querySelector('.abas-laterais')?.remove(),
  });
  const imagem = canvas.toDataURL('image/jpeg', 0.65);
  if (imagem.length > 2 * 1024 * 1024 * 4 / 3) throw new Error('A imagem ultrapassou o limite de 2 MB.');
  return imagem;
}

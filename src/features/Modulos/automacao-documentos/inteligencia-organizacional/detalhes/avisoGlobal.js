// Aviso flutuante simples, fora da árvore do React: continua visível mesmo quando a tela de detalhes já foi fechada
// (por exemplo, ao voltar para a lista depois de excluir a estrutura aberta). Todo texto entra por textContent.
const ESPERA_PADRAO_MS = 8000;

export function avisarGlobal(titulo, texto, espera = ESPERA_PADRAO_MS) {
  if (typeof document === 'undefined') return;
  let area = document.getElementById('io-avisos-globais');
  if (!area) {
    area = document.createElement('div');
    area.id = 'io-avisos-globais';
    area.className = 'io-avisos-globais';
    area.setAttribute('role', 'status');
    area.setAttribute('aria-live', 'polite');
    document.body.append(area);
  }
  const aviso = document.createElement('div');
  aviso.className = 'io-aviso-global';
  const forte = document.createElement('strong');
  forte.textContent = titulo;
  const mensagem = document.createElement('span');
  mensagem.textContent = texto;
  aviso.append(forte, mensagem);
  area.append(aviso);
  setTimeout(() => aviso.remove(), espera);
}

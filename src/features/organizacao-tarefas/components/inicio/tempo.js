// Formatação de datas/horas da tela inicial (texto relativo e data curta em pt-BR).
export function dataCurta(iso) {
  const data = new Date(iso);
  return Number.isNaN(data.getTime()) ? '—' : data.toLocaleDateString('pt-BR');
}

export function tempoRelativo(iso, agora = Date.now()) {
  const data = new Date(iso).getTime();
  if (Number.isNaN(data)) return '—';
  const minutos = Math.floor((agora - data) / 60000);
  if (minutos < 1) return 'agora mesmo';
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias === 1) return 'ontem';
  if (dias < 7) return `há ${dias} dias`;
  return dataCurta(iso);
}

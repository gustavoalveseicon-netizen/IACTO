// TEMPO · textos de data e hora usados pelas visões (tempo relativo, rótulos de dia, situação do prazo). Funções puras.
import { MESES, formatarData, hojeISO, somarDias } from '../../lib/consultas.js';
import { dataValida } from '../../lib/modelo.js';

const DIAS_SEMANA_LONGOS = ['domingo', 'segunda-feira', 'terça-feira', 'quarta-feira', 'quinta-feira', 'sexta-feira', 'sábado'];

export const ROTULOS_SITUACAO = { atrasada: 'Atrasada', hoje: 'Vence hoje', proxima: 'Vence em breve', concluida: 'Concluída' };

const pad = (n) => String(n).padStart(2, '0');

// Dia local (AAAA-MM-DD) de um instante ISO; '' se o instante for inválido.
export function diaLocal(instante) {
  const data = new Date(instante);
  return Number.isNaN(data.getTime()) ? '' : hojeISO(data);
}

export function horaLocal(instante) {
  const data = new Date(instante);
  return Number.isNaN(data.getTime()) ? '' : `${pad(data.getHours())}:${pad(data.getMinutes())}`;
}

// "agora mesmo", "há 5 min", "há 3 h", "há 2 dias" e, depois de uma semana, a data.
export function tempoRelativo(instante, agora = new Date()) {
  const data = new Date(instante);
  if (Number.isNaN(data.getTime())) return '';
  const segundos = Math.floor((agora.getTime() - data.getTime()) / 1000);
  if (segundos < 45) return 'agora mesmo';
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.floor(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  const dias = Math.floor(horas / 24);
  if (dias < 7) return `há ${dias} ${dias === 1 ? 'dia' : 'dias'}`;
  return formatarData(diaLocal(data));
}

const diaDaSemana = (iso) => {
  const [a, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
};

// "Hoje", "Ontem" ou "terça-feira, 15/12/2026" (com a primeira letra maiúscula).
export function rotuloDia(iso, hoje = hojeISO()) {
  if (!dataValida(iso)) return '';
  if (iso === hoje) return 'Hoje';
  if (iso === somarDias(hoje, -1)) return 'Ontem';
  const semana = DIAS_SEMANA_LONGOS[diaDaSemana(iso)];
  return `${semana[0].toUpperCase()}${semana.slice(1)}, ${formatarData(iso)}`;
}

// "Quarta-feira, 16 de dezembro de 2026".
export function tituloDiaLongo(iso) {
  if (!dataValida(iso)) return '';
  const [a, m, d] = iso.split('-').map(Number);
  const semana = DIAS_SEMANA_LONGOS[diaDaSemana(iso)];
  return `${semana[0].toUpperCase()}${semana.slice(1)}, ${d} de ${MESES[m - 1].toLowerCase()} de ${a}`;
}

export const tituloMes = (ano, mes) => `${MESES[mes]} de ${ano}`;

// Soma `delta` meses a (ano, mes), devolvendo o novo par.
export function deslocarMes(ano, mes, delta) {
  const total = ano * 12 + mes + delta;
  return { ano: Math.floor(total / 12), mes: ((total % 12) + 12) % 12 };
}

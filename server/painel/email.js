import nodemailer from 'nodemailer';
import { ErroActo } from '../acto.js';

const esc = valor => String(valor ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const celulaExcel = valor => esc(/^\s*[=+\-@]/.test(String(valor ?? '')) ? "'" + valor : valor);
export function criarMailer(env = process.env) {
  if (!env.SMTP_HOST || !(env.SMTP_FROM || env.SMTP_USER)) return null;
  const port = Number(env.SMTP_PORT || 587);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new ErroActo('SMTP_PORT inválida.', 503);
  if (Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASS)) throw new ErroActo('Configure SMTP_USER e SMTP_PASS juntos.', 503);
  const secure = env.SMTP_SECURE === 'true' || port === 465;
  const transporte = nodemailer.createTransport({ host: env.SMTP_HOST, port, secure, requireTLS: !secure,
    ...(env.SMTP_USER ? { auth: { user: env.SMTP_USER, pass: env.SMTP_PASS } } : {}),
    connectionTimeout: 30000, greetingTimeout: 30000, socketTimeout: 60000 });
  return { enviar: mensagem => transporte.sendMail({ ...mensagem, from: env.SMTP_FROM || env.SMTP_USER }), fechar: () => transporte.close() };
}
export function mensagemAlerta(alerta, itens, agora = Date.now()) {
  const grupos = new Map();
  for (const item of itens) {
    const etapa = item.os.etapa || item.os.etapaAtual || '(sem etapa)';
    if (!grupos.has(etapa)) grupos.set(etapa, []);
    grupos.get(etapa).push(item);
  }
  let texto = `${alerta.nome} — ${alerta.clienteNome}\n${itens.length} OS(s) na etapa há pelo menos ${alerta.thresholdMinutes} minutos.\n`;
  let tabelas = '';
  for (const [etapa, lista] of [...grupos].sort(([a], [b]) => a.localeCompare(b, 'pt-BR'))) {
    lista.sort((a, b) => String(a.os.servico || '').localeCompare(String(b.os.servico || ''), 'pt-BR') ||
      String(a.os.seqFluxo).localeCompare(String(b.os.seqFluxo), 'pt-BR', { numeric: true }));
    texto += `\n${etapa} (${lista.length})\n`;
    tabelas += `<h2>${esc(etapa)} (${lista.length})</h2><table border="1" cellspacing="0" cellpadding="6"><thead><tr>` +
      ['OS', 'Serviço', 'Solicitante', 'Executor', 'Minutos na etapa'].map(c => `<th>${c}</th>`).join('') + '</tr></thead><tbody>';
    for (const { os, inicio } of lista) {
      const minutos = Math.floor((agora - inicio) / 60000);
      const valores = [os.seqFluxo, os.servico || os.catalogo || os.nomeCatalogo, os.solicitante, os.executorAtual, minutos];
      texto += `#${os.seqFluxo} — ${os.servico || ''} — ${os.solicitante || ''} (${minutos} min)\n`;
      tabelas += '<tr>' + valores.map(v => `<td>${celulaExcel(v)}</td>`).join('') + '</tr>';
    }
    tabelas += '</tbody></table>';
  }
  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"></head><body><h1>OSs paradas na etapa</h1>` +
    `<p>${esc(alerta.nome)} — ${esc(alerta.clienteNome)}</p><p>${itens.length} OS(s). Limite: ${alerta.thresholdMinutes} min na etapa atual.</p>${tabelas}</body></html>`;
  return { to: alerta.recipients.join(', '), subject: `[Painel] ${alerta.nome} — ${itens.length} OS(s) paradas na etapa`,
    text: texto, html, attachments: [{ filename: `painel_${alerta.id}_${new Date(agora).toISOString().slice(0, 10)}.xls`,
      content: '\uFEFF' + html, contentType: 'application/vnd.ms-excel; charset=utf-8' }] };
}

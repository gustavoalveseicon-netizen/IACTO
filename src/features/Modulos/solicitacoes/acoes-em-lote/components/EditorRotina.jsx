import { useState } from 'react';
import DialogoLote from './DialogoLote.jsx';
import FiltrosLote from './FiltrosLote.jsx';

export default function EditorRotina({ inicial, filtros, sessao, servicos, ocupado, erro, onSalvar, onFechar }) {
  const [form, setForm] = useState(() => ({ nome: inicial?.nome || '', acao: inicial?.acao || 'assumir-avancar',
    motivo: inicial?.motivo || '', ativo: inicial?.ativo ?? true, intervalMinutes: inicial?.intervalMinutes ?? 60,
    times: inicial?.times.join(', ') || '', actoUsuario: inicial?.actoUsuario || sessao.usuario, actoSenha: '' }));
  const [consulta, setConsulta] = useState(inicial?.filtros || filtros);
  const [busca, setBusca] = useState('');
  const definir = (campo, valor) => setForm({ ...form, [campo]: valor });
  function salvar(evento) {
    evento.preventDefault();
    onSalvar({ ...form, filtros: consulta, times: form.times.split(',').map(h => h.trim()).filter(Boolean) }, inicial?.id);
  }
  return <DialogoLote titulo={inicial ? 'Editar rotina' : 'Salvar como rotina'} ocupado={ocupado} onFechar={onFechar}>
    <form className="lote-form" onSubmit={salvar}>
      <p>Ambiente e cliente: <strong>{sessao.ambiente} · {sessao.cliente.nome || sessao.cliente.chave || sessao.cliente.id || sessao.cliente.valor}</strong>. A conta abaixo será validada neste cliente antes de salvar.</p>
      <label>Nome da rotina<input required maxLength={120} value={form.nome} disabled={ocupado} onChange={e => definir('nome', e.target.value)} /></label>
      <FiltrosLote filtros={consulta} onChange={setConsulta} servicos={servicos} busca={busca} onBusca={setBusca} ocupado={ocupado} />
      <div className="lote-fields">
        <label>Ação da rotina<select value={form.acao} disabled={ocupado} onChange={e => definir('acao', e.target.value)}><option value="assumir-avancar">Assumir e avançar</option><option value="cancelar">Cancelar OSs</option></select></label>
        <label>Intervalo em minutos<input type="number" min={0} max={10080} required value={form.intervalMinutes} disabled={ocupado} onChange={e => definir('intervalMinutes', Number(e.target.value))} /></label>
        <label>Horários fixos (Brasília, HH:MM)<input placeholder="08:00, 14:30" value={form.times} disabled={ocupado} onChange={e => definir('times', e.target.value)} /></label>
        <label>Usuário ACTO da rotina<input required maxLength={120} autoComplete="off" value={form.actoUsuario} disabled={ocupado} onChange={e => definir('actoUsuario', e.target.value)} /></label>
        <label>Senha ACTO da rotina<input type="password" required={!inicial} autoComplete="new-password" value={form.actoSenha} disabled={ocupado} placeholder={inicial ? 'Em branco mantém a senha atual' : ''} onChange={e => definir('actoSenha', e.target.value)} /></label>
      </div>
      {form.acao === 'cancelar' && <label>Motivo do cancelamento<textarea required maxLength={500} value={form.motivo} disabled={ocupado} onChange={e => definir('motivo', e.target.value)} /></label>}
      <label className="lote-check"><input type="checkbox" checked={form.ativo} disabled={ocupado} onChange={e => definir('ativo', e.target.checked)} />Rotina ativa</label>
      <p className="lote-warning">A rotina fará alterações reais no ACTO sem alguém conectado. As credenciais ficam cifradas no servidor. Confirme filtros, cliente e ação antes de salvar.</p>
      {erro && <p className="lote-error" role="alert">{erro}</p>}
      <button className="lote-primary" disabled={ocupado || !consulta.codCatalogos.length}>{ocupado ? 'Validando e salvando…' : 'Validar credenciais e salvar rotina'}</button>
    </form>
  </DialogoLote>;
}

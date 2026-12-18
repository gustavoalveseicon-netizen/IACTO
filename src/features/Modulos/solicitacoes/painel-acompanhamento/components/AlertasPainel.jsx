import { useEffect, useRef, useState } from 'react';
import { apiPainel } from '../services/painelService.js';
import DialogoPainel from './DialogoPainel.jsx';

const inicial = (sessao, codigos) => ({ nome: '', codCatalogos: [...codigos], etapas: '', quantidade: 1, unidade: 60,
  recipients: '', intervalMinutes: 15, times: '', ativo: true, actoUsuario: sessao.usuario, actoSenha: '' });
export default function AlertasPainel({ sessao, servicos, codigos, etapas, onClose, onExpired }) {
  const [lista, setLista] = useState(null);
  const [form, setForm] = useState(null);
  const [id, setId] = useState(null);
  const [erro, setErro] = useState('');
  const [erroLista, setErroLista] = useState('');
  const [aviso, setAviso] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [confirmar, setConfirmar] = useState(null);
  const [versao, setVersao] = useState(0);
  const controller = useRef(null);
  useEffect(() => { controller.current = new AbortController(); return () => controller.current.abort(); }, []);
  useEffect(() => {
    const abort = new AbortController();
    let timer;
    async function ler() {
      try {
        const dados = await apiPainel(sessao, '/alertas', { signal: abort.signal });
        if (!Array.isArray(dados?.alertas)) throw new Error('O servidor não devolveu a lista de alertas.');
        if (!abort.signal.aborted) { setLista(dados); setErroLista(''); }
      } catch (e) {
        if (!abort.signal.aborted) { if (e.status === 401) onExpired(); else setErroLista(`Não foi possível atualizar os alertas: ${e.message}`); }
      } finally { if (!abort.signal.aborted) timer = setTimeout(ler, 3000); }
    }
    ler();
    return () => { abort.abort(); clearTimeout(timer); };
  }, [sessao, versao, onExpired]);
  const mudar = (chave, valor) => setForm(f => ({ ...f, [chave]: valor }));
  async function executar(tarefa) {
    if (ocupado) return;
    setOcupado(true); setErro(''); setAviso('');
    try { await tarefa(controller.current.signal); if (!controller.current.signal.aborted) setVersao(v => v + 1); }
    catch (e) { if (!controller.current.signal.aborted) { if (e.status === 401) onExpired(); else setErro(e.message); } }
    finally { if (!controller.current.signal.aborted) setOcupado(false); }
  }
  function editar(a) {
    setId(a.id); setConfirmar(null); setErro(''); setAviso('');
    setForm({ ...inicial(sessao, a.filtros.codCatalogos), nome: a.nome, etapas: a.filtros.etapas.join('\n'),
      quantidade: a.thresholdMinutes, unidade: 1, recipients: a.recipients.join(', '), intervalMinutes: a.intervalMinutes,
      times: a.times.join(', '), ativo: a.ativo, actoUsuario: a.actoUsuario });
  }
  function salvar(e) {
    e.preventDefault();
    executar(async signal => {
      const dados = { nome: form.nome, codCatalogos: form.codCatalogos, etapas: form.etapas.split('\n').map(t => t.trim()).filter(Boolean),
        thresholdMinutes: Number(form.quantidade) * Number(form.unidade), recipients: form.recipients.split(/[,;\s]+/).filter(Boolean),
        intervalMinutes: Number(form.intervalMinutes), times: form.times.split(',').map(t => t.trim()).filter(Boolean),
        ativo: form.ativo, actoUsuario: form.actoUsuario, actoSenha: form.actoSenha };
      const salvo = await apiPainel(sessao, `/alertas${id ? `/${id}` : ''}`, { method: id ? 'PUT' : 'POST', body: dados, signal });
      if (!salvo?.id) throw new Error('O servidor não confirmou a gravação do alerta.');
      if (!signal.aborted) { setForm(null); setId(null); setAviso('Alerta salvo com credenciais cifradas.'); }
    });
  }
  function disparar(a) {
    executar(async signal => {
      const resultado = await apiPainel(sessao, `/alertas/${a.id}/testar`, { method: 'POST', body: {}, signal, timeoutMs: 650000 });
      if (resultado?.status !== 'concluido') throw new Error('A execução não foi confirmada. Confira o último resultado antes de repetir.');
      if (!signal.aborted) { setConfirmar(null); setAviso(`${resultado.analisadas} OS(s) analisadas; ${resultado.total} na condição. ${resultado.emailEnviado ? 'E-mail confirmado pelo SMTP.' : 'Nenhuma OS na condição; nenhum e-mail enviado.'} ${resultado.aviso || ''}`); }
    });
  }
  return <DialogoPainel titulo="Alertas por e-mail" onClose={onClose} ocupado={ocupado}>
    <p>Cliente: <strong>{sessao.cliente.nome || sessao.cliente.chave}</strong>. Os alertas verificam OSs abertas paradas na etapa por mais tempo que o limite, mesmo sem esta tela aberta. O servidor precisa permanecer ligado.</p>
    {erroLista && <p className="painel-error" role="alert">{erroLista}</p>}
    {erro && <p className="painel-error" role="alert">{erro}</p>}{aviso && <p className="painel-info" role="status">{aviso}</p>}
    {!lista ? <p role="status">Carregando alertas…</p> : <>
      {lista.aviso && <p className="painel-warning">{lista.aviso}</p>}
      {!form ? <>
        <button className="painel-primary" disabled={!lista.configurado || ocupado} onClick={() => { setId(null); setForm(inicial(sessao, codigos)); setConfirmar(null); }}>Novo alerta</button>
        {lista.alertas.length === 0 && <p>Nenhum alerta cadastrado para este cliente e conta.</p>}
        {lista.alertas.map(a => <section className="painel-alerta" key={a.id}>
          <h3>{a.nome} <small>{a.ativo ? 'Ativo' : 'Pausado'}</small></h3>
          <p>{a.filtros.codCatalogos.length} serviço(s) · {a.filtros.etapas.join(', ') || 'Qualquer etapa'} · {a.thresholdMinutes} min na etapa</p>
          <p>{a.recipients.join(', ')} · {a.intervalMinutes ? `A cada ${a.intervalMinutes} min` : ''} {a.times.join(', ')} (Brasília)</p>
          {a.proximaExecucao && <p>Próxima verificação: {new Date(a.proximaExecucao).toLocaleString('pt-BR')}</p>}
          {a.ultimaExecucao && <p role="status">Última execução: {a.ultimaExecucao.status} · {new Date(a.ultimaExecucao.quando).toLocaleString('pt-BR')}
            {a.ultimaExecucao.analisadas != null && ` · ${a.ultimaExecucao.analisadas} analisadas / ${a.ultimaExecucao.total} na condição`}
            {a.ultimaExecucao.emailEnviado && ' · E-mail confirmado'}
            {a.ultimaExecucao.erro && ` · ${a.ultimaExecucao.erro}`}
            {a.ultimaExecucao.aviso && ` · ${a.ultimaExecucao.aviso}`}
          </p>}
          <div className="painel-actions">
            <button disabled={ocupado || a.ultimaExecucao?.status === 'rodando'} onClick={() => editar(a)}>Editar</button>
            <button disabled={ocupado || a.ultimaExecucao?.status === 'rodando'} onClick={() => executar(signal =>
              apiPainel(sessao, `/alertas/${a.id}/ativo`, { method: 'POST', body: { ativo: !a.ativo }, signal }))}>{a.ativo ? 'Pausar' : 'Ativar'}</button>
            <button disabled={ocupado || !lista.smtpConfigurado || a.ultimaExecucao?.status === 'rodando'} onClick={() => setConfirmar({ acao: 'testar', alerta: a })}>Testar agora</button>
            <button disabled={ocupado || a.ultimaExecucao?.status === 'rodando'} onClick={() => setConfirmar({ acao: 'excluir', alerta: a })}>Excluir</button>
          </div>
        </section>)}
        {confirmar && <div className="painel-warning">
          <p>{confirmar.acao === 'testar' ? `Esta execução enviará um e-mail real a ${confirmar.alerta.recipients.join(', ')} se houver OSs na condição. Confirme antes de continuar.` : `Excluir definitivamente o alerta ${confirmar.alerta.nome}?`}</p>
          <div className="painel-actions"><button disabled={ocupado} onClick={() => {
            if (confirmar.acao === 'testar') disparar(confirmar.alerta);
            else executar(async signal => { await apiPainel(sessao, `/alertas/${confirmar.alerta.id}`, { method: 'DELETE', signal }); if (!signal.aborted) setConfirmar(null); });
          }}>{ocupado ? 'Executando…' : 'Confirmar'}</button><button disabled={ocupado} onClick={() => setConfirmar(null)}>Cancelar</button></div>
        </div>}
      </> : <form className="painel-form" onSubmit={salvar}>
        <label>Nome do alerta<input required maxLength={120} value={form.nome} onChange={e => mudar('nome', e.target.value)} disabled={ocupado} /></label>
        <fieldset disabled={ocupado}><legend>Serviços do cliente</legend>
          <button type="button" onClick={() => mudar('codCatalogos', [...codigos])}>Usar seleção do painel</button>
          <button type="button" onClick={() => mudar('codCatalogos', servicos.map(s => s.codCatalogo))}>Todos</button>
          <button type="button" onClick={() => mudar('codCatalogos', [])}>Nenhum</button>
          <div className="painel-alerta-servicos">{servicos.map(s => <label className="painel-check" key={s.codCatalogo}>
            <input type="checkbox" checked={form.codCatalogos.includes(s.codCatalogo)} onChange={() => mudar('codCatalogos', form.codCatalogos.includes(s.codCatalogo) ?
              form.codCatalogos.filter(c => c !== s.codCatalogo) : [...form.codCatalogos, s.codCatalogo])} />{s.nome} <small>#{s.codCatalogo}</small>
          </label>)}</div>
        </fieldset>
        <label>Etapas (uma por linha; vazio = qualquer etapa)<textarea rows={3} value={form.etapas} onChange={e => mudar('etapas', e.target.value)} disabled={ocupado} /></label>
        <div className="painel-actions">{etapas.map(etapa => <button type="button" key={etapa} disabled={ocupado} onClick={() => mudar('etapas',
          [...new Set([...form.etapas.split('\n').filter(Boolean), etapa])].join('\n'))}>{etapa}</button>)}</div>
        <div className="painel-fields"><label>Tempo na etapa<input required type="number" min={1} value={form.quantidade} onChange={e => mudar('quantidade', e.target.value)} disabled={ocupado} /></label>
          <label>Unidade<select value={form.unidade} onChange={e => mudar('unidade', Number(e.target.value))} disabled={ocupado}><option value={1}>Minutos</option><option value={60}>Horas</option><option value={1440}>Dias</option></select></label></div>
        <label>E-mails destinatários (separados por vírgula)<input required value={form.recipients} onChange={e => mudar('recipients', e.target.value)} disabled={ocupado} /></label>
        <div className="painel-fields"><label>Usuário ACTO do alerta<input required value={form.actoUsuario} autoComplete="off" onChange={e => mudar('actoUsuario', e.target.value)} disabled={ocupado} /></label>
          <label>Senha ACTO{id && ' (vazia mantém a anterior)'}<input type="password" required={!id} autoComplete="new-password" value={form.actoSenha} onChange={e => mudar('actoSenha', e.target.value)} disabled={ocupado} /></label></div>
        <div className="painel-fields"><label>Intervalo (minutos; 0 = só horários)<input required type="number" min={0} max={10080} value={form.intervalMinutes} onChange={e => mudar('intervalMinutes', e.target.value)} disabled={ocupado} /></label>
          <label>Horários de Brasília (HH:MM, separados por vírgula)<input value={form.times} onChange={e => mudar('times', e.target.value)} placeholder="08:00, 12:00, 18:00" disabled={ocupado} /></label></div>
        <label className="painel-check"><input type="checkbox" checked={form.ativo} onChange={e => mudar('ativo', e.target.checked)} disabled={ocupado} />Alerta ativo</label>
        <div className="painel-actions"><button className="painel-primary" disabled={ocupado}>{ocupado ? 'Validando e salvando…' : 'Salvar alerta'}</button>
          <button type="button" disabled={ocupado} onClick={() => { setForm(null); setId(null); }}>Voltar à lista</button></div>
      </form>}
    </>}
  </DialogoPainel>;
}

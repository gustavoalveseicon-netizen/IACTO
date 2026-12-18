import { useEffect, useRef, useState } from 'react';
import { ambientes, entrar, selecionarCliente } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

export default function AcessoActo({ onPronto, descricao = 'Use sua própria conta. As OSs serão assumidas para o executor identificado neste login.' }) {
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [ambiente, setAmbiente] = useState('acto');
  const [sessao, setSessao] = useState(null);
  const [erro, setErro] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const controller = useRef(null);
  useEffect(() => () => controller.current?.abort(), []);

  async function selecionar(nova, cliente, signal) {
    await selecionarCliente(nova, cliente, signal);
    if (!signal.aborted) onPronto({ ...nova, cliente });
  }
  async function acessar(evento) {
    evento.preventDefault();
    if (ocupado) return;
    controller.current = new AbortController();
    setOcupado(true);
    setErro('');
    try {
      const nova = await entrar(usuario.trim(), senha, ambiente, controller.current.signal);
      if (controller.current.signal.aborted) return;
      setSenha('');
      setSessao(nova);
      if (!nova.clientes.length) setErro('Esta conta não possui clientes disponíveis.');
      else if (nova.clientes.length === 1) await selecionar(nova, nova.clientes[0], controller.current.signal);
    } catch (error) {
      if (!controller.current.signal.aborted) setErro(error.message);
    } finally {
      if (!controller.current.signal.aborted) setOcupado(false);
    }
  }
  async function escolher(cliente) {
    if (ocupado) return;
    controller.current = new AbortController();
    setOcupado(true);
    setErro('');
    try { await selecionar(sessao, cliente, controller.current.signal); }
    catch (error) {
      if (!controller.current.signal.aborted) setErro(error.message);
    } finally {
      if (!controller.current.signal.aborted) setOcupado(false);
    }
  }
  return <section className="lote-box lote-acesso">
    {!sessao ? <form className="lote-form" onSubmit={acessar}>
      <h2>Acesso ao ACTO</h2><p>{descricao}</p>
      <label>Usuário ACTO<input required autoComplete="username" value={usuario} onChange={e => setUsuario(e.target.value)} disabled={ocupado} /></label>
      <label>Senha ACTO<input required type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} disabled={ocupado} /></label>
      <label>Ambiente<select value={ambiente} onChange={e => setAmbiente(e.target.value)} disabled={ocupado}>{ambientes.map(a => <option key={a.key} value={a.key}>{a.label}</option>)}</select></label>
      <button className="lote-primary" disabled={ocupado}>{ocupado ? 'Entrando…' : 'Entrar no ACTO'}</button>
    </form> : <><h2>Escolha o cliente</h2><div className="lote-clientes">{sessao.clientes.map(c => <button key={c.id ?? c.valor} disabled={ocupado} onClick={() => escolher(c)}>{c.nome || c.chave || `Cliente ${c.id ?? c.valor}`}</button>)}</div>
      <button disabled={ocupado} onClick={() => { setSessao(null); setErro(''); }}>Usar outra conta</button></>}
    {erro && <p className="lote-error" role="alert">{erro}</p>}
  </section>;
}

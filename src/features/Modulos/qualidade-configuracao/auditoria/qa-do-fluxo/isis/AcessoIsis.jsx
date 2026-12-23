import { useEffect, useState } from 'react';
import { requisitarQa } from '../services/qaService.js';

export default function AcessoIsis({ sessao, aoConectar }) {
  const [dispositivo, setDispositivo] = useState(null), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false);
  useEffect(() => {
    if (!dispositivo) return;
    const ctrl = new AbortController();
    let timer;
    async function verificar() {
      if (Date.now() >= dispositivo.expira) { setErro('Código expirado. Gere um novo código.'); setDispositivo(null); return; }
      try {
        const dados = await requisitarQa(sessao, '/isis/verificar', { metodo: 'POST', corpo: { id: dispositivo.id }, signal: ctrl.signal });
        if (ctrl.signal.aborted) return;
        if (dados.conectado) { setDispositivo(null); aoConectar(dados); return; }
        timer = setTimeout(verificar, dados.interval * 1000);
      } catch (e) { if (!ctrl.signal.aborted) { setErro(e.message); setDispositivo(null); } }
    }
    timer = setTimeout(verificar, dispositivo.interval * 1000);
    return () => { clearTimeout(timer); ctrl.abort(); };
  }, [dispositivo, sessao, aoConectar]);
  async function conectar() {
    setOcupado(true); setErro('');
    try { setDispositivo(await requisitarQa(sessao, '/isis/login', { metodo: 'POST' })); }
    catch (e) { setErro(e.message); }
    finally { setOcupado(false); }
  }
  return <section className="qa-caixa qa-login-isis">
    <span className="eyebrow">ÍSIS QA · CONEXÃO CORPORATIVA (OPCIONAL)</span>
    <h2>Conecte a Ísis antes de rodar o QA</h2>
    <p>Com a Ísis conectada, ela revisa o resultado de cada etapa e o veredito dela é o oficial. Sem conectar, o QA roda sem revisão. Autorize o Copilot corporativo da Eicon com sua própria conta e licença.</p>
    <p>Tokens ficam cifrados no servidor e nunca são exibidos ou salvos no navegador. Sua senha GitHub é informada somente na página corporativa.</p>
    <button disabled={ocupado} onClick={conectar}>{ocupado ? 'Gerando código…' : dispositivo ? 'Gerar outro código' : 'Conectar Ísis QA'}</button>
    {dispositivo && <div role="status" className="qa-codigo">
      <p>Abra a página de autorização e informe:</p><strong>{dispositivo.user_code}</strong>
      <a href={dispositivo.verification_uri} target="_blank" rel="noopener noreferrer">Autorizar na conta corporativa</a>
      <p>Aguardando autorização. Expira às {new Date(dispositivo.expira).toLocaleTimeString('pt-BR')}.</p>
    </div>}
    {erro && <p role="alert" className="qa-erro">{erro}</p>}
  </section>;
}

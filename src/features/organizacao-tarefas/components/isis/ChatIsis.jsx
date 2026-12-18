import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { SUGESTOES_ISIS } from '../../lib/isis.js';
import '../../styles/isis.css';

// Chat da Ísis (demonstração sem IA real). `responder(pergunta)` devolve { texto, itens } com base nos dados do módulo;
// `aoAbrirItem(item)` abre a tarefa ou o quadro clicado numa resposta.
export default function ChatIsis({ nome, titulo = 'Ísis', subtitulo = 'Assistente de tarefas', saudacao, responder, aoAbrirItem, sugestoes = SUGESTOES_ISIS, className = '' }) {
  const [mensagens, setMensagens] = useState(() => [{ id: 0, de: 'isis', texto: saudacao || `Oi, ${nome}! Pergunte sobre suas demandas, prazos ou quadros.` }]);
  const [pergunta, setPergunta] = useState('');
  const [digitando, setDigitando] = useState(false);
  const rolagem = useRef(null);
  const contador = useRef(1);
  const timer = useRef(null);

  useEffect(() => () => clearTimeout(timer.current), []);
  useEffect(() => { rolagem.current?.scrollTo({ top: rolagem.current.scrollHeight, behavior: 'smooth' }); }, [mensagens, digitando]);

  function enviar(texto) {
    const limpo = texto.trim();
    if (!limpo || digitando) return;
    setMensagens((atual) => [...atual, { id: contador.current++, de: 'eu', texto: limpo }]);
    setPergunta('');
    setDigitando(true);
    // Pequena pausa só para dar ritmo de conversa; a resposta já é calculada na hora.
    timer.current = setTimeout(() => {
      const { texto: resposta, itens } = responder(limpo);
      setMensagens((atual) => [...atual, { id: contador.current++, de: 'isis', texto: resposta, itens }]);
      setDigitando(false);
    }, 450);
  }

  return (
    <section className={`ot-isis ${className}`.trim()} aria-label="Chat com a Ísis">
      <header className="ot-isis-topo">
        <span className="ot-isis-avatar" aria-hidden="true"><Sparkles size={20} /></span>
        <div>
          <h2>{titulo} <span className="ot-isis-selo">IA</span></h2>
          <p>{subtitulo}</p>
        </div>
      </header>

      <div className="ot-isis-mensagens" ref={rolagem} role="log" aria-live="polite" aria-label="Conversa">
        {mensagens.map((mensagem) => (
          <div key={mensagem.id} className={`ot-isis-msg ot-isis-msg--${mensagem.de}`}>
            {mensagem.de === 'isis' && <span className="ot-isis-mini" aria-hidden="true"><Sparkles size={13} /></span>}
            <div className="ot-isis-balao">
              <p>{mensagem.texto}</p>
              {mensagem.itens?.length > 0 && (
                <ul className="ot-isis-itens">
                  {mensagem.itens.map((item) => (
                    <li key={item.id}>
                      {item.quadroId ? (
                        <button type="button" className={`ot-isis-item ot-isis-item--${item.tom}`} onClick={() => aoAbrirItem?.(item)}>
                          <strong>{item.titulo}</strong><span>{item.detalhe}</span>
                        </button>
                      ) : (
                        <div className={`ot-isis-item ot-isis-item--${item.tom}`}><strong>{item.titulo}</strong><span>{item.detalhe}</span></div>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        ))}
        {digitando && (
          <div className="ot-isis-msg ot-isis-msg--isis" aria-label="A Ísis está escrevendo">
            <span className="ot-isis-mini" aria-hidden="true"><Sparkles size={13} /></span>
            <div className="ot-isis-balao ot-isis-digitando"><i /><i /><i /></div>
          </div>
        )}
      </div>

      <div className="ot-isis-base">
        <div className="ot-isis-sugestoes">
          {sugestoes.map((texto) => <button key={texto} type="button" onClick={() => enviar(texto)} disabled={digitando}>{texto}</button>)}
        </div>
        <form className="ot-isis-form" onSubmit={(evento) => { evento.preventDefault(); enviar(pergunta); }}>
          <input value={pergunta} onChange={(evento) => setPergunta(evento.target.value)} placeholder="Pergunte à Ísis, ex.: quais são minhas demandas?" aria-label="Mensagem para a Ísis" maxLength={200} autoComplete="off" />
          <button type="submit" className="ot-isis-enviar" disabled={!pergunta.trim() || digitando} aria-label="Enviar"><Send size={17} /></button>
        </form>
        <p className="ot-isis-nota">A Ísis responde com base nos dados dos seus quadros (demonstração).</p>
      </div>
    </section>
  );
}

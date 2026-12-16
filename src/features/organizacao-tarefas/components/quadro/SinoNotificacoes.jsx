import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Bell, BellOff } from 'lucide-react';
import { notificacoesDoQuadro } from '../../lib/consultas.js';
import { tempoRelativo } from './tempo.js';
import '../../styles/notificacoes.css';

const LIMITE_EXIBIDAS = 30;

// Sino do cabeçalho: contador de não lidas e painel com o que OUTRAS pessoas fizeram e diz respeito a quem está agindo.
export default function SinoNotificacoes({ ctx }) {
  const [aberto, setAberto] = useState(false);
  const [topo, setTopo] = useState(0);
  const raiz = useRef(null);
  const botao = useRef(null);
  const idPainel = useId();

  const lista = notificacoesDoQuadro(ctx.quadro, ctx.atorId, ctx.lidasEm);
  const naoLidas = lista.filter((n) => !n.lida).length;
  const exibidas = lista.slice(0, LIMITE_EXIBIDAS);
  const agora = new Date();

  const fechar = useCallback((devolverFoco = false) => {
    setAberto(false);
    if (devolverFoco) botao.current?.focus();
  }, []);

  useEffect(() => {
    if (!aberto) return undefined;
    const posicionar = () => setTopo(Math.round(botao.current.getBoundingClientRect().bottom + 6));
    const aoApertar = (e) => { if (e.key === 'Escape') fechar(true); };
    const aoClicarFora = (e) => { if (!raiz.current?.contains(e.target)) fechar(); };
    posicionar();
    document.addEventListener('keydown', aoApertar);
    document.addEventListener('pointerdown', aoClicarFora);
    window.addEventListener('resize', posicionar);
    return () => {
      document.removeEventListener('keydown', aoApertar);
      document.removeEventListener('pointerdown', aoClicarFora);
      window.removeEventListener('resize', posicionar);
    };
  }, [aberto, fechar]);

  return (
    <div className="ot-sino" ref={raiz}>
      <button
        type="button" ref={botao} className="ot-btn ot-sino-botao" aria-expanded={aberto} aria-controls={aberto ? idPainel : undefined}
        aria-label={naoLidas ? `Notificações: ${naoLidas} não lida${naoLidas > 1 ? 's' : ''}` : 'Notificações'} onClick={() => setAberto((v) => !v)}
      >
        <Bell size={16} aria-hidden="true" />
        {naoLidas > 0 && <span className="ot-sino-contador" aria-hidden="true">{naoLidas > 99 ? '99+' : naoLidas}</span>}
      </button>

      {aberto && (
        <section id={idPainel} className="ot-sino-painel" aria-label="Notificações" style={{ '--ot-sino-topo': `${topo}px` }}>
          <header className="ot-sino-cabeca">
            <div>
              <h2>Notificações</h2>
              <p className="ot-muted">Para {ctx.ator.nome}, neste quadro</p>
            </div>
            <button
              type="button" className="ot-btn ot-btn--pequeno" disabled={!naoLidas}
              onClick={() => ctx.despachar({ tipo: 'NOTIFICACOES_LER' })}
            >Marcar todas como lidas</button>
          </header>
          <p className="ot-muted ot-sino-ajuda">Atribuições, mudanças de acesso e alterações em tarefas suas feitas por outras pessoas.</p>

          {exibidas.length ? (
            <ul className="ot-sino-lista">
              {exibidas.map((n) => (
                <li key={n.id} className={n.lida ? 'ot-sino-item' : 'ot-sino-item ot-sino-item--nova'}>
                  {!n.lida && <span className="ot-so-leitor">Não lida: </span>}
                  <span className="ot-sino-texto">{n.texto}</span>
                  <span className="ot-sino-meta">{n.autorNome} · <time dateTime={n.em}>{tempoRelativo(n.em, agora)}</time></span>
                </li>
              ))}
            </ul>
          ) : (
            <div className="ot-sino-vazio">
              <BellOff size={24} aria-hidden="true" />
              <p>Nenhuma notificação por aqui.</p>
              <p className="ot-muted">Você será avisado quando outra pessoa atribuir tarefas a você ou alterar o que é seu.</p>
            </div>
          )}
          {lista.length > exibidas.length && <p className="ot-muted ot-sino-ajuda">Mostrando as {exibidas.length} mais recentes de {lista.length}.</p>}
        </section>
      )}
    </div>
  );
}

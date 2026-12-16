import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';

// Menu de ações acessível (botão + lista flutuante) que não é cortado pela rolagem das colunas.
// itens: [{ rotulo, aoEscolher, desabilitado, perigo, atual, dica }] ou [{ titulo }] para um subtítulo de grupo.
export default function MenuFlutuante({ rotulo, icone: Icone, itens, classe = '' }) {
  const [aberto, setAberto] = useState(false);
  const botao = useRef(null);
  const painel = useRef(null);
  const id = useId();

  useLayoutEffect(() => {
    if (!aberto) return;
    const alvo = botao.current.getBoundingClientRect();
    const el = painel.current;
    const largura = el.offsetWidth;
    const altura = el.offsetHeight;
    const esquerda = Math.max(8, Math.min(alvo.right - largura, window.innerWidth - largura - 8));
    const cabeEmbaixo = alvo.bottom + 4 + altura <= window.innerHeight - 8;
    el.style.left = `${esquerda}px`;
    el.style.top = `${cabeEmbaixo ? alvo.bottom + 4 : Math.max(8, alvo.top - altura - 4)}px`;
    el.querySelector('[role="menuitem"]:not(:disabled)')?.focus({ preventScroll: true });
  }, [aberto]);

  useEffect(() => {
    if (!aberto) return undefined;
    const fechar = () => setAberto(false);
    const fora = (evento) => { if (!painel.current?.contains(evento.target) && !botao.current?.contains(evento.target)) fechar(); };
    const rolagem = (evento) => { if (!painel.current?.contains(evento.target)) fechar(); };
    document.addEventListener('pointerdown', fora);
    window.addEventListener('scroll', rolagem, true);
    window.addEventListener('resize', fechar);
    return () => {
      document.removeEventListener('pointerdown', fora);
      window.removeEventListener('scroll', rolagem, true);
      window.removeEventListener('resize', fechar);
    };
  }, [aberto]);

  function aoTeclar(evento) {
    const opcoes = [...painel.current.querySelectorAll('[role="menuitem"]:not(:disabled)')];
    const atual = opcoes.indexOf(document.activeElement);
    if (evento.key === 'Escape') {
      evento.preventDefault();
      evento.stopPropagation();
      setAberto(false);
      botao.current.focus();
    } else if (evento.key === 'ArrowDown' || evento.key === 'ArrowUp') {
      evento.preventDefault();
      const passo = evento.key === 'ArrowDown' ? 1 : -1;
      opcoes[(atual + passo + opcoes.length) % opcoes.length]?.focus();
    } else if (evento.key === 'Home' || evento.key === 'End') {
      evento.preventDefault();
      opcoes[evento.key === 'Home' ? 0 : opcoes.length - 1]?.focus();
    } else if (evento.key === 'Tab') {
      setAberto(false);
    }
  }

  return (
    <>
      <button
        ref={botao} type="button" className={`ot-icone-botao ot-menu-botao ${classe}`} aria-label={rotulo} title={rotulo}
        aria-haspopup="menu" aria-expanded={aberto} aria-controls={aberto ? id : undefined} onClick={() => setAberto((v) => !v)}
      >
        <Icone size={16} aria-hidden="true" />
      </button>
      {aberto && (
        <div ref={painel} id={id} className="ot-menu" role="menu" aria-label={rotulo} onKeyDown={aoTeclar}>
          {itens.map((item, indice) => (item.titulo ? (
            <div key={`t${indice}`} className="ot-menu-titulo" role="presentation">{item.titulo}</div>
          ) : (
            <button
              key={item.rotulo} type="button" role="menuitem" className={item.perigo ? 'ot-menu-item ot-menu-item--perigo' : 'ot-menu-item'}
              disabled={item.desabilitado} title={item.dica} aria-current={item.atual ? 'true' : undefined}
              onClick={() => { setAberto(false); botao.current.focus(); item.aoEscolher?.(); }}
            >
              {item.rotulo}
            </button>
          )))}
        </div>
      )}
    </>
  );
}

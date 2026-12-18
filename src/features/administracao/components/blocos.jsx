// BLOCOS VISUAIS DA ADMINISTRAÇÃO · pequenos componentes reutilizados em todas as seções.
// Nada aqui chama servidor: a Administração é só visual por enquanto.
import { useState } from 'react';
import { iniciais } from '../../organizacao-tarefas/lib/consultas.js';

// Cartão de seção: título, descrição, ação opcional à direita e o conteúdo.
export function Painel({ titulo, descricao, icone: Icone, acao, className = '', children }) {
  return (
    <section className={`adm-painel ${className}`.trim()}>
      {(titulo || acao) && (
        <header className="adm-painel-topo">
          <div className="adm-painel-titulo">
            {Icone && <span className="adm-painel-icone" aria-hidden="true"><Icone size={17} /></span>}
            <div>
              <h3>{titulo}</h3>
              {descricao && <p>{descricao}</p>}
            </div>
          </div>
          {acao && <div className="adm-painel-acao">{acao}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

// Selo colorido de estado. tom: ok | aviso | erro | info | neutro | roxo
export const Selo = ({ tom = 'neutro', children }) => <span className={`adm-selo adm-selo--${tom}`}>{children}</span>;

// Indicador grande (número + rótulo + detalhe). tom: azul | verde | laranja | roxo | rosa
export function Indicador({ icone: Icone, rotulo, valor, detalhe, tom = 'azul' }) {
  return (
    <div className={`adm-indicador adm-indicador--${tom}`}>
      <span className="adm-indicador-icone" aria-hidden="true"><Icone size={20} /></span>
      <div>
        <span className="adm-indicador-rotulo">{rotulo}</span>
        <strong>{valor}</strong>
        {detalhe && <small>{detalhe}</small>}
      </div>
    </div>
  );
}

// Interruptor liga/desliga (só visual: o estado vale até sair da tela).
export function Interruptor({ inicial = false, rotulo }) {
  const [ligado, setLigado] = useState(inicial);
  return (
    <button type="button" role="switch" aria-checked={ligado} aria-label={rotulo} className={`adm-interruptor${ligado ? ' adm-interruptor--ligado' : ''}`} onClick={() => setLigado(!ligado)}>
      <span />
    </button>
  );
}

// Avatar com as iniciais do nome.
export const AvatarAdm = ({ nome, tamanho = 34 }) => (
  <span className="adm-avatar" style={{ width: tamanho, height: tamanho, '--adm-matiz': [...nome].reduce((soma, letra) => soma + letra.charCodeAt(0), 0) % 360 }} aria-hidden="true">{iniciais(nome)}</span>
);

// Campo de formulário com rótulo (só visual).
export function Campo({ rotulo, dica, children }) {
  return (
    <label className="adm-campo">
      <span>{rotulo}</span>
      {children}
      {dica && <small>{dica}</small>}
    </label>
  );
}

// Aviso padrão das seções ainda sem função.
export const AvisoVisual = ({ children = 'Tela ilustrativa: os dados são de exemplo e nenhuma ação é executada.' }) => (
  <p className="adm-aviso-visual">{children}</p>
);

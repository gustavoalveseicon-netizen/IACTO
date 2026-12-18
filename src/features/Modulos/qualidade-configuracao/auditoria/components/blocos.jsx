// Peças visuais compartilhadas pelos mini-módulos da Auditoria. Tudo aqui é só apresentação.

// Cartão de seção: título, descrição, ação opcional à direita e o conteúdo.
export function Painel({ titulo, descricao, icone: Icone, acao, className = '', children }) {
  return (
    <section className={`aud-painel ${className}`.trim()}>
      {(titulo || acao) && (
        <header className="aud-painel-topo">
          <div className="aud-painel-titulo">
            {Icone && <span className="aud-painel-icone" aria-hidden="true"><Icone size={18} /></span>}
            <div>
              <h3>{titulo}</h3>
              {descricao && <p>{descricao}</p>}
            </div>
          </div>
          {acao && <div className="aud-painel-acao">{acao}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

// Selo colorido de estado. tom: ok | aviso | erro | info | roxo | neutro
export const Selo = ({ tom = 'neutro', children }) => <span className={`aud-selo aud-selo--${tom}`}>{children}</span>;

// Estado vazio com ícone, título e texto (ex.: "Nenhum serviço eleito ainda").
export function Vazio({ icone: Icone, titulo, children }) {
  return (
    <div className="aud-vazio">
      {Icone && <span className="aud-vazio-icone" aria-hidden="true"><Icone size={26} /></span>}
      <strong>{titulo}</strong>
      {children && <p>{children}</p>}
    </div>
  );
}

// Campo de formulário com rótulo (só visual).
export function Campo({ rotulo, dica, children }) {
  return (
    <label className="aud-campo">
      <span>{rotulo}</span>
      {children}
      {dica && <small>{dica}</small>}
    </label>
  );
}

// Indicador (número + rótulo). tom: azul | verde | laranja | roxo | rosa
export function Indicador({ icone: Icone, rotulo, valor, detalhe, tom = 'azul' }) {
  return (
    <div className={`aud-indicador aud-indicador--${tom}`}>
      <span className="aud-indicador-icone" aria-hidden="true"><Icone size={20} /></span>
      <div><span>{rotulo}</span><strong>{valor}</strong>{detalhe && <small>{detalhe}</small>}</div>
    </div>
  );
}

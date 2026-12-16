import { normalizarTexto } from '../lib/arvoreDetalhes.js';

// Árvore de estruturas (lado esquerdo da Tela 2). Controlada pela tela: ela decide o que está aberto, a pesquisa e a seleção.
// `visiveis` = ids que aparecem na pesquisa (null = tudo, respeitando expandir/recolher). Durante uma gravação
// só a troca de estrutura selecionada fica bloqueada; expandir, recolher e pesquisar seguem livres.
function No({ no, visiveis, termo, expandidos, selecionado, onAlternar, onSelecionar }) {
  const pesquisando = visiveis !== null;
  const filhos = pesquisando ? no.filhos.filter(filho => visiveis.has(filho.id)) : no.filhos;
  const temFilhos = no.filhos.length > 0;
  const aberto = temFilhos && (pesquisando ? filhos.length > 0 : expandidos.has(no.id));
  const achado = pesquisando && normalizarTexto(no.nome).includes(normalizarTexto(termo));
  const escolhido = no.id === selecionado;

  return (
    <li role="treeitem" className="io-detalhes-no" aria-selected={escolhido} aria-expanded={temFilhos ? aberto : undefined}>
      <div className="io-detalhes-no-linha">
        {temFilhos
          ? <button type="button" className="io-detalhes-no-toggle" disabled={pesquisando} aria-label={`${aberto ? 'Recolher' : 'Expandir'} ${no.nome}`}
            aria-expanded={aberto} onClick={() => onAlternar(no.id)}>{aberto ? '−' : '+'}</button>
          : <span className="io-detalhes-no-vazio" aria-hidden="true" />}
        <button type="button" className={`io-detalhes-no-nome${escolhido ? ' selecionado' : ''}${achado ? ' achado' : ''}`}
          aria-current={escolhido ? 'true' : 'false'} onClick={() => onSelecionar(no.id)}>{no.nome}</button>
      </div>
      {aberto && (
        <ul role="group" className="io-detalhes-no-filhos">
          {filhos.map(filho => <No key={filho.id} no={filho} visiveis={visiveis} termo={termo} expandidos={expandidos}
            selecionado={selecionado} onAlternar={onAlternar} onSelecionar={onSelecionar} />)}
        </ul>
      )}
    </li>
  );
}

export default function ArvoreEstruturas({ raiz, visiveis, termo, expandidos, selecionado, bloqueada, onAlternar, onSelecionar }) {
  if (!raiz) return null;
  if (visiveis && visiveis.size === 0) return <p className="io-detalhes-vazio">Nenhuma estrutura encontrada.</p>;
  return (
    <div className="io-detalhes-arvore" aria-busy={bloqueada}>
      <ul role="tree" className="io-detalhes-no-raiz" aria-label="Árvore de estruturas">
        <No no={raiz} visiveis={visiveis} termo={termo} expandidos={expandidos} selecionado={selecionado}
          onAlternar={onAlternar} onSelecionar={id => { if (!bloqueada) onSelecionar(id); }} />
      </ul>
    </div>
  );
}

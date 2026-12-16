import { useEffect, useRef } from 'react';
import { MAX_DESCRICAO, MAX_NOME } from '../lib/edicaoEstrutura.js';

// Caixa de opção da estrutura (grupo de trabalho, operadores na distribuição). Sem a árvore carregada, ou se a releitura
// depois de gravar falhou, o valor é desconhecido: a caixa aparece indeterminada, nunca como "desmarcada".
export function CaixaOpcao({ rotulo, marcada, indefinida, desabilitada, titulo, onChange, className = 'io-detalhes-checkbox' }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current) ref.current.indeterminate = !!indefinida; }, [indefinida]);
  return (
    <label className={className} title={titulo || undefined}>
      <input ref={ref} type="checkbox" checked={!!marcada && !indefinida} disabled={desabilitada} onChange={evento => onChange(evento.target.checked)} /> {rotulo}
    </label>
  );
}

// Dados da estrutura selecionada: nome, descrição, grupo de trabalho e as ações Renomear / Nova Estrutura / Excluir.
export default function DadosEstrutura({ no, campos, onCampos, invalidos, gravando, status, indefinidas, onRenomear, onNova, onExcluir, onOpcao }) {
  const estrutura = !gravando && !!no;
  const naRaiz = !no || no.paiId === '' || no.paiId === '0';
  const aoEnviar = evento => { evento.preventDefault(); if (estrutura) onRenomear(); };

  return (
    <form className="io-detalhes-estrutura-campos" onSubmit={aoEnviar} noValidate>
      <label className="io-detalhes-label" htmlFor="io-detalhes-nome">Nome Estrutura</label>
      <input className="io-detalhes-input" id="io-detalhes-nome" maxLength={MAX_NOME} autoComplete="off" readOnly={!estrutura}
        aria-invalid={invalidos.nome ? 'true' : undefined} value={campos.nome} onChange={evento => onCampos({ ...campos, nome: evento.target.value })} />
      <label className="io-detalhes-label" htmlFor="io-detalhes-descricao">Descrição Estrutura</label>
      <textarea className="io-detalhes-input io-detalhes-descricao" id="io-detalhes-descricao" maxLength={MAX_DESCRICAO} readOnly={!estrutura}
        placeholder={no ? 'Sem descrição' : 'Descrição indisponível'} aria-invalid={invalidos.descricao ? 'true' : undefined}
        value={campos.descricao} onChange={evento => onCampos({ ...campos, descricao: evento.target.value })} />
      <CaixaOpcao rotulo="Definir como grupo de trabalho" marcada={no?.grupoTrabalho} indefinida={!no || indefinidas.grupo}
        desabilitada={!(estrutura && !naRaiz)} titulo={no && naRaiz ? 'Não se aplica à estrutura raiz.' : ''} onChange={valor => onOpcao('grupo', valor)} />
      <div className="io-detalhes-estrutura-acoes">
        <button type="submit" className="io-detalhes-botao" disabled={!estrutura}>Renomear</button>
        <button type="button" className="io-detalhes-botao" disabled={!estrutura} onClick={onNova}>Nova Estrutura</button>
        <button type="button" className="io-detalhes-botao io-detalhes-botao-excluir" disabled={!estrutura} onClick={onExcluir}>Excluir</button>
      </div>
      {status.texto && (
        <p className={`io-detalhes-status ${status.tipo}`} role={status.tipo === 'erro' || status.tipo === 'aviso' ? 'alert' : 'status'}>{status.texto}</p>
      )}
    </form>
  );
}

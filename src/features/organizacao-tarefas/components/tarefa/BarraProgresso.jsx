// Barra de progresso (feitos/total) usada por subtarefas e checklists. Não aparece quando não há itens.
export default function BarraProgresso({ feitos, total, rotulo }) {
  if (!total) return null;
  const percentual = Math.round((feitos / total) * 100);
  return (
    <div className="ot-progresso">
      <span className="ot-progresso-texto" aria-hidden="true">{percentual}%</span>
      <div className="ot-progresso-trilho" role="progressbar" aria-label={rotulo} aria-valuemin={0} aria-valuemax={total} aria-valuenow={feitos} aria-valuetext={`${feitos} de ${total} concluídos`}>
        <span className={percentual === 100 ? 'ot-progresso-barra ot-progresso-barra--completa' : 'ot-progresso-barra'} style={{ width: `${percentual}%` }} />
      </div>
      <span className="ot-progresso-texto" aria-hidden="true">{feitos}/{total}</span>
    </div>
  );
}

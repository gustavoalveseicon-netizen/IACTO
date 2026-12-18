export default function FiltrosLote({ filtros, onChange, servicos, busca, onBusca, ocupado }) {
  const definir = (campo, valor) => onChange({ ...filtros, [campo]: valor });
  const filtrados = servicos.filter(s => s.nome.toLocaleLowerCase('pt-BR').includes(busca.toLocaleLowerCase('pt-BR')));
  function marcar(codigo) {
    const atuais = filtros.codCatalogos;
    definir('codCatalogos', atuais.includes(codigo) ? atuais.filter(c => c !== codigo) : [...atuais, codigo]);
  }
  return <fieldset className="lote-fieldset" disabled={ocupado}>
    <legend>Filtros da consulta</legend>
    <div className="lote-fields">
      <label>Criada de<input type="date" value={filtros.dataDe} onChange={e => definir('dataDe', e.target.value)} /></label>
      <label>Criada até<input type="date" value={filtros.dataAte} onChange={e => definir('dataAte', e.target.value)} /></label>
      <label>Etapa atual<input value={filtros.etapa} maxLength={120} onChange={e => definir('etapa', e.target.value)} placeholder="Nome ou parte do nome" /></label>
      <label>Parada há pelo menos (horas)<input type="number" min="0" value={filtros.horasParadas ?? ''} onChange={e => definir('horasParadas', e.target.value === '' ? null : Number(e.target.value))} /></label>
      <label>Executor atual<input value={filtros.executorAtual} maxLength={120} onChange={e => definir('executorAtual', e.target.value)} /></label>
      <label>Status<select value={filtros.status} onChange={e => definir('status', Number(e.target.value))}>
        <option value={-1}>Todos (abertos)</option><option value={0}>Pendente</option><option value={1}>Em atendimento</option><option value={2}>Encerrado</option><option value={3}>Cancelado</option>
      </select></label>
    </div>
    <label>Pesquisar serviços<input value={busca} onChange={e => onBusca(e.target.value)} placeholder="Nome do serviço" /></label>
    <div className="lote-servicos">{filtrados.map(s => <label key={s.codCatalogo} className="lote-check">
      <input type="checkbox" checked={filtros.codCatalogos.includes(s.codCatalogo)}
        disabled={!filtros.codCatalogos.includes(s.codCatalogo) && filtros.codCatalogos.length >= 10} onChange={() => marcar(s.codCatalogo)} />
      {s.nome}<small>#{s.codCatalogo}</small>
    </label>)}</div>
    <p className="lote-muted">{filtros.codCatalogos.length}/10 serviços selecionados. Os filtros de período, etapa, executor e horas são aplicados após a leitura do ACTO.</p>
  </fieldset>;
}

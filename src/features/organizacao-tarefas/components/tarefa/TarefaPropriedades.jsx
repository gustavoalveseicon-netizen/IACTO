import { useEffect, useRef } from 'react';
import { Avatar } from '../Avatar.jsx';
import { PRIORIDADES, rotuloPerfil } from '../../lib/modelo.js';
import { formatarData, situacaoPrazo } from '../../lib/consultas.js';
import useCampoSincronizado from './useCampoSincronizado.js';

const SITUACAO = { atrasada: 'Atrasada', hoje: 'Vence hoje', proxima: 'Vence em breve', concluida: 'Concluída' };

// Painel lateral da tarefa: etapa, prioridade, prazo e responsáveis.
export default function TarefaPropriedades({ ctx, tarefa }) {
  const { quadro, pode } = ctx;
  const editavel = pode.editarTarefas;
  const [prazo, setPrazo] = useCampoSincronizado(tarefa.prazo || '');
  const [estimativa, setEstimativa] = useCampoSincronizado(tarefa.estimativa || '');
  const espera = useRef(null);
  const pendente = useRef(null);
  const situacao = situacaoPrazo(quadro, tarefa);
  const habilitado = recurso => quadro.recursos?.[recurso] !== false;

  const editar = (dados) => ctx.despachar({ tipo: 'TAREFA_EDITAR', tarefaId: tarefa.id, dados });

  function confirmarPrazo(valor) {
    clearTimeout(espera.current);
    pendente.current = null;
    if (valor !== (tarefa.prazo || '')) editar({ prazo: valor || null });
  }
  const confirmarRef = useRef(confirmarPrazo);
  confirmarRef.current = confirmarPrazo;

  // O campo de data dispara a cada dígito: espera o usuário parar (ou sair do campo) para registrar uma só alteração.
  function aoMudarPrazo(valor) {
    setPrazo(valor);
    clearTimeout(espera.current);
    if (!valor) { pendente.current = null; return; }
    pendente.current = valor;
    espera.current = setTimeout(() => confirmarRef.current(valor), 700);
  }

  useEffect(() => () => {
    clearTimeout(espera.current);
    if (pendente.current) confirmarRef.current(pendente.current);
  }, []);

  function alternarResponsavel(id, marcado) {
    editar({ responsaveis: marcado ? [...tarefa.responsaveis, id] : tarefa.responsaveis.filter((r) => r !== id) });
  }

  return (
    <div className="ot-tarefa-propriedades">
      <label className="ot-campo">
        Etapa
        <select
          value={tarefa.etapaId} disabled={!editavel}
          onChange={(evento) => ctx.despachar({ tipo: 'TAREFA_MOVER', tarefaId: tarefa.id, etapaId: evento.target.value })}
        >
          {quadro.etapas.map((etapa) => <option key={etapa.id} value={etapa.id}>{etapa.nome}</option>)}
        </select>
      </label>

      {habilitado('prioridade') && <label className="ot-campo">
        Prioridade
        <select value={tarefa.prioridade} disabled={!editavel} onChange={(evento) => editar({ prioridade: evento.target.value })}>
          {PRIORIDADES.map((p) => <option key={p.id} value={p.id}>{p.rotulo}</option>)}
        </select>
      </label>}

      {habilitado('prazo') && <div className="ot-campo">
        <label htmlFor="ot-tarefa-prazo">Prazo</label>
        <div className="ot-tarefa-prazo">
          <input
            id="ot-tarefa-prazo" type="date" value={prazo} disabled={!editavel}
            onChange={(evento) => aoMudarPrazo(evento.target.value)} onBlur={() => confirmarPrazo(prazo)}
            onKeyDown={(evento) => { if (evento.key === 'Enter') confirmarPrazo(prazo); }}
          />
          {editavel && tarefa.prazo && (
            <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => { setPrazo(''); confirmarPrazo(''); }}>Limpar</button>
          )}
        </div>
        {tarefa.prazo && SITUACAO[situacao] && <span className={`ot-chip ot-prazo--${situacao} ot-tarefa-situacao`}>{SITUACAO[situacao]} · {formatarData(tarefa.prazo)}</span>}
        {!tarefa.prazo && !editavel && <span className="ot-muted">Sem prazo.</span>}
      </div>}

      {habilitado('responsaveis') && <fieldset className="ot-tarefa-responsaveis">
        <legend>Responsáveis</legend>
        {quadro.participantes.map((p) => {
          const marcado = tarefa.responsaveis.includes(p.id);
          return (
            <label key={p.id} className="ot-tarefa-pessoa">
              <input type="checkbox" checked={marcado} disabled={!editavel} onChange={(evento) => alternarResponsavel(p.id, evento.target.checked)} />
              <Avatar participante={p} tamanho={24} />
              <span className="ot-tarefa-pessoa-nome">{p.nome}<span className="ot-muted"> · {rotuloPerfil(p.perfil)}</span></span>
            </label>
          );
        })}
      </fieldset>}
      <label className="ot-campo">Estimativa
        <input value={estimativa} maxLength={80} disabled={!editavel} onChange={evento => setEstimativa(evento.target.value)}
          onBlur={() => { if (estimativa !== (tarefa.estimativa || '')) editar({ estimativa }); }} placeholder="Ex.: 4h, 2 dias" />
      </label>
      <label className="ot-campo">Dependências
        <select multiple value={tarefa.dependencias || []} disabled={!editavel}
          onChange={evento => editar({ dependencias: [...evento.target.selectedOptions].map(opcao => opcao.value) })}>
          {quadro.tarefas.filter(t => t.id !== tarefa.id).map(t => <option key={t.id} value={t.id}>{t.titulo}</option>)}
        </select>
        <span className="ot-muted">Relacionamento informativo; não bloqueia a conclusão.</span>
      </label>
    </div>
  );
}

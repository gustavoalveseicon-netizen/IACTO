import { useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import { DIAS_SEMANA, gradeDoMes, hojeISO, situacaoPrazo } from '../../lib/consultas.js';
import { PRIORIDADES, rotuloPrioridade } from '../../lib/modelo.js';
import { ROTULOS_SITUACAO, deslocarMes, tituloDiaLongo, tituloMes } from '../quadro/tempo.js';
import '../../styles/calendario.css';

const MAX_CHIPS = 3;
const peso = (id) => PRIORIDADES.find((p) => p.id === id)?.peso || 0;
const porImportancia = (a, b) => peso(b.prioridade) - peso(a.prioridade) || a.titulo.localeCompare(b.titulo, 'pt-BR');

// Visão em calendário mensal: cada tarefa aparece no dia do prazo; as sem prazo ficam numa lista própria.
export default function VisaoCalendario({ ctx, tarefas, aoAbrirTarefa }) {
  const { quadro } = ctx;
  const hoje = hojeISO();
  const [mes, setMes] = useState(() => ({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 }));
  const [diaAberto, setDiaAberto] = useState(null);

  const semanas = useMemo(() => {
    const dias = gradeDoMes(mes.ano, mes.mes);
    return Array.from({ length: dias.length / 7 }, (_, i) => dias.slice(i * 7, i * 7 + 7));
  }, [mes]);

  const { porDia, semPrazo, foraDoMes } = useMemo(() => {
    const mapa = new Map();
    const sem = [];
    for (const tarefa of tarefas) {
      if (!tarefa.prazo) sem.push(tarefa);
      else mapa.set(tarefa.prazo, [...(mapa.get(tarefa.prazo) || []), tarefa]);
    }
    for (const lista of mapa.values()) lista.sort(porImportancia);
    const visiveis = new Set(semanas.flat().map((d) => d.iso));
    const fora = tarefas.filter((t) => t.prazo && !visiveis.has(t.prazo)).length;
    return { porDia: mapa, semPrazo: sem.sort(porImportancia), foraDoMes: fora };
  }, [tarefas, semanas]);

  const abrir = (id) => { setDiaAberto(null); aoAbrirTarefa(id); };
  const irPara = (delta) => setMes((atual) => deslocarMes(atual.ano, atual.mes, delta));
  const noMesDeHoje = mes.ano === Number(hoje.slice(0, 4)) && mes.mes === Number(hoje.slice(5, 7)) - 1;

  return (
    <div className="ot-cal">
      <div className="ot-cal-barra">
        <h2 className="ot-cal-titulo" aria-live="polite">{tituloMes(mes.ano, mes.mes)}</h2>
        <div className="ot-cal-nav">
          <button type="button" className="ot-icone-botao" onClick={() => irPara(-1)} aria-label="Mês anterior"><ChevronLeft size={18} /></button>
          <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => setMes({ ano: Number(hoje.slice(0, 4)), mes: Number(hoje.slice(5, 7)) - 1 })} disabled={noMesDeHoje}>Hoje</button>
          <button type="button" className="ot-icone-botao" onClick={() => irPara(1)} aria-label="Próximo mês"><ChevronRight size={18} /></button>
        </div>
      </div>

      <table className="ot-cal-grade">
        <caption className="ot-so-leitor">Tarefas por data de prazo em {tituloMes(mes.ano, mes.mes)}.</caption>
        <thead>
          <tr>{DIAS_SEMANA.map((d) => <th key={d} scope="col">{d}</th>)}</tr>
        </thead>
        <tbody>
          {semanas.map((semana) => (
            <tr key={semana[0].iso}>
              {semana.map((dia) => (
                <CelulaDia
                  key={dia.iso} dia={dia} hoje={hoje} quadro={quadro} tarefas={porDia.get(dia.iso) || []}
                  aoAbrirTarefa={aoAbrirTarefa} aoAbrirDia={() => setDiaAberto(dia.iso)}
                />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {foraDoMes > 0 && <p className="ot-muted">{foraDoMes === 1 ? '1 tarefa tem prazo' : `${foraDoMes} tarefas têm prazo`} em outros meses. Use as setas para navegar.</p>}

      <section className="ot-cal-sem-prazo" aria-label="Tarefas sem prazo">
        <h3>Sem prazo <span className="ot-chip">{semPrazo.length}</span></h3>
        {semPrazo.length ? (
          <ul>
            {semPrazo.map((tarefa) => (
              <li key={tarefa.id}><ChipTarefa quadro={quadro} tarefa={tarefa} aoAbrir={() => aoAbrirTarefa(tarefa.id)} /></li>
            ))}
          </ul>
        ) : <p className="ot-muted">Nenhuma tarefa sem prazo{quadro.tarefas.length > tarefas.length ? ' com esses filtros' : ''}.</p>}
      </section>

      {diaAberto && (
        <DialogoBase
          titulo={tituloDiaLongo(diaAberto)} largura="sm" aoFechar={() => setDiaAberto(null)}
          subtitulo={`${(porDia.get(diaAberto) || []).length} tarefa(s) com prazo neste dia`}
        >
          <ul className="ot-cal-dia-lista">
            {(porDia.get(diaAberto) || []).map((tarefa) => (
              <li key={tarefa.id}><ChipTarefa quadro={quadro} tarefa={tarefa} detalhado aoAbrir={() => abrir(tarefa.id)} /></li>
            ))}
            {!(porDia.get(diaAberto) || []).length && <li className="ot-muted">Nenhuma tarefa neste dia.</li>}
          </ul>
        </DialogoBase>
      )}
    </div>
  );
}

function ChipTarefa({ quadro, tarefa, aoAbrir, detalhado = false }) {
  const situacao = situacaoPrazo(quadro, tarefa);
  const dica = [tarefa.titulo, `Prioridade ${rotuloPrioridade(tarefa.prioridade).toLowerCase()}`, ROTULOS_SITUACAO[situacao]].filter(Boolean).join(' · ');
  return (
    <button type="button" className={`ot-cal-chip ot-cal-chip--${tarefa.prioridade} ot-cal-chip--${situacao}${detalhado ? ' ot-cal-chip--detalhado' : ''}`} onClick={aoAbrir} title={dica} aria-label={dica}>
      <span className="ot-cal-chip-texto">{tarefa.titulo}</span>
      {detalhado && <span className="ot-cal-chip-meta">{rotuloPrioridade(tarefa.prioridade)}{ROTULOS_SITUACAO[situacao] ? ` · ${ROTULOS_SITUACAO[situacao]}` : ''}</span>}
    </button>
  );
}

function CelulaDia({ dia, hoje, quadro, tarefas, aoAbrirTarefa, aoAbrirDia }) {
  const visiveis = tarefas.slice(0, MAX_CHIPS);
  const resto = tarefas.length - visiveis.length;
  const classes = ['ot-cal-dia', !dia.doMes && 'ot-cal-dia--fora', dia.iso === hoje && 'ot-cal-dia--hoje'].filter(Boolean).join(' ');
  const rotulo = `${tituloDiaLongo(dia.iso)}${dia.iso === hoje ? ' (hoje)' : ''}: ${tarefas.length ? `${tarefas.length} tarefa(s)` : 'sem tarefas'}`;
  const Numero = tarefas.length ? 'button' : 'span';
  return (
    <td className={classes}>
      <Numero
        className="ot-cal-numero" {...(tarefas.length ? { type: 'button', onClick: aoAbrirDia, 'aria-label': rotulo } : {})}
        aria-current={dia.iso === hoje ? 'date' : undefined}
      >
        <span>{dia.dia}{!tarefas.length && <span className="ot-so-leitor">, {rotulo}</span>}</span>
        {tarefas.length > 0 && (
          <span className="ot-cal-pontos" aria-hidden="true">
            {tarefas.slice(0, 4).map((t) => <i key={t.id} className={`ot-cal-ponto ot-cal-ponto--${t.prioridade}`} />)}
          </span>
        )}
      </Numero>
      <ul className="ot-cal-chips">
        {visiveis.map((tarefa) => (
          <li key={tarefa.id}><ChipTarefa quadro={quadro} tarefa={tarefa} aoAbrir={() => aoAbrirTarefa(tarefa.id)} /></li>
        ))}
        {resto > 0 && <li><button type="button" className="ot-cal-mais" onClick={aoAbrirDia}>+{resto} mais</button></li>}
      </ul>
    </td>
  );
}

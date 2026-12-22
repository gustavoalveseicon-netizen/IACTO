import { useMemo, useState } from 'react';
import { CalendarDays, Eye, EyeOff, FileBarChart, Play, ScanSearch, Search } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Selo, Vazio } from '../../components/Blocos.jsx';
import PreviaRelatorio from './PreviaRelatorio.jsx';
import { SERVICOS_PAI } from './dados.js';

const hoje = () => {
  const agora = new Date();
  return `${agora.getFullYear()}-${String(agora.getMonth() + 1).padStart(2, '0')}-${String(agora.getDate()).padStart(2, '0')}`;
};
const semAcento = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

// Janela "Auditoria de OS pai e filha": só visual. A seleção, a busca e o exemplo funcionam; rodar e baixar mostram o aviso.
export default function JanelaOsPaiFilha({ aoFechar }) {
  const [busca, setBusca] = useState('');
  const [selecionados, setSelecionados] = useState([]);
  const [de, setDe] = useState(hoje);
  const [ate, setAte] = useState(hoje);
  const [exemplo, setExemplo] = useState(false);

  const visiveis = useMemo(() => SERVICOS_PAI.filter((item) => semAcento(`${item.nome} ${item.categoria}`).includes(semAcento(busca.trim()))), [busca]);
  const alternar = (id) => setSelecionados((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]));

  return (
    <DialogoAud
      titulo="Auditoria de OS pai e filha" subtitulo="Confere se a cópia de campo do fluxo levou o valor igual da OS pai para a OS filha." icone={ScanSearch} largura="xl" aoFechar={aoFechar}
      rodape={<><BotaoDev acao="Baixar relatório (.xls)"><FileBarChart size={15} /> Baixar relatório (.xls)</BotaoDev><button type="button" className="aud-btn" onClick={aoFechar}>Fechar</button></>}
    >
      <div className="aud-osf-janela">
        <section className="aud-osf-bloco" aria-label="Serviços pai">
          <header className="aud-osf-bloco-topo">
            <div>
              <h3>Serviços pai</h3>
              <p>Serviços que geram OS filha <strong>({selecionados.length} selecionados)</strong></p>
            </div>
            <button type="button" className="aud-btn" disabled={!selecionados.length} onClick={() => setSelecionados([])}>Limpar</button>
          </header>
          <label className="aud-osf-busca">
            <Search size={15} aria-hidden="true" />
            <input type="search" value={busca} placeholder="Buscar serviço pai..." aria-label="Buscar serviço pai" onChange={(evento) => setBusca(evento.target.value)} />
          </label>
          <ul className="aud-osf-lista">
            {visiveis.map((item) => {
              const marcado = selecionados.includes(item.id);
              return (
                <li key={item.id}>
                  <label className={`aud-osf-item${marcado ? ' aud-osf-item--marcado' : ''}`}>
                    <input type="checkbox" checked={marcado} onChange={() => alternar(item.id)} />
                    <span className="aud-osf-item-texto"><strong>{item.nome}</strong><small>{item.categoria}</small></span>
                    <Selo tom="neutro">{item.os} OSs</Selo>
                  </label>
                </li>
              );
            })}
            {!visiveis.length && <li className="aud-osf-lista-vazia">Nenhum serviço encontrado para “{busca}”.</li>}
          </ul>
        </section>

        <section className="aud-osf-bloco aud-osf-bloco--resultado" aria-label="Período e resultado">
          <div className="aud-osf-periodo">
            <label className="aud-campo"><span><CalendarDays size={13} aria-hidden="true" /> OS pai criada de</span><input type="date" value={de} max={ate} onChange={(evento) => setDe(evento.target.value)} /></label>
            <label className="aud-campo"><span><CalendarDays size={13} aria-hidden="true" /> até</span><input type="date" value={ate} min={de} onChange={(evento) => setAte(evento.target.value)} /></label>
            <BotaoDev acao="Rodar auditoria do período" className="aud-btn aud-btn--primario"><Play size={15} /> Rodar auditoria do período</BotaoDev>
          </div>

          <div className="aud-osf-resultado" aria-live="polite">
            {exemplo ? (
              <>
                <div className="aud-osf-resultado-topo"><Selo tom="roxo">Exemplo</Selo><span>Dados ilustrativos: nenhuma OS real foi lida.</span></div>
                <PreviaRelatorio />
              </>
            ) : (
              <Vazio icone={FileBarChart} titulo="O resultado aparece aqui">
                Selecione um ou mais serviços pai e o período (padrão: hoje), depois clique em “Rodar auditoria do período” para ver as OSs pai com filha, os campos comparados e o KPI de acertos x erros.
              </Vazio>
            )}
            <button type="button" className="aud-link aud-osf-alternar" onClick={() => setExemplo((valor) => !valor)}>
              {exemplo ? <><EyeOff size={14} /> Ocultar exemplo</> : <><Eye size={14} /> Ver exemplo de resultado</>}
            </button>
          </div>
        </section>
      </div>
    </DialogoAud>
  );
}

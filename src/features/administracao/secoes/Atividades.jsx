import { useMemo, useState } from 'react';
import { Activity, CircleAlert, Download, Search, Users } from 'lucide-react';
import { AvatarAdm, AvisoVisual, Indicador, Painel, Selo } from '../components/blocos.jsx';
import { ATIVIDADES, ICONE_PADRAO, TIPOS_ATIVIDADE } from '../dados/atividades.js';
import '../styles/atividades.css';

const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const FILTROS = [{ id: 'todos', rotulo: 'Todas' }, ...Object.entries(TIPOS_ATIVIDADE).map(([id, tipo]) => ({ id, rotulo: tipo.rotulo })), { id: 'falha', rotulo: 'Com falha' }];

// Seção "Atividades recentes": linha do tempo do que as pessoas fizeram no IACTO, com busca e filtro por tipo.
// Dados de exemplo; "Exportar" não gera arquivo.
export default function Atividades() {
  const [busca, setBusca] = useState('');
  const [filtro, setFiltro] = useState('todos');
  const termo = semAcento(busca).trim();

  const visiveis = useMemo(() => ATIVIDADES.filter((item) => {
    if (filtro === 'falha' ? item.resultado !== 'falha' : filtro !== 'todos' && item.tipo !== filtro) return false;
    return !termo || semAcento(`${item.usuario} ${item.modulo} ${item.acao} ${item.detalhe}`).includes(termo);
  }), [filtro, termo]);

  const falhas = ATIVIDADES.filter((item) => item.resultado === 'falha').length;
  const pessoas = new Set(ATIVIDADES.map((item) => item.usuario)).size;

  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--3">
        <Indicador icone={Activity} rotulo="Atividades registradas" valor={ATIVIDADES.length} detalhe="nos últimos 2 dias" tom="azul" />
        <Indicador icone={Users} rotulo="Pessoas ativas" valor={pessoas} detalhe="com ao menos uma ação" tom="verde" />
        <Indicador icone={CircleAlert} rotulo="Ações com falha" valor={falhas} detalhe="acesso e consultas" tom="rosa" />
      </div>

      <Painel
        titulo="Atividades recentes" icone={Activity}
        descricao="O que foi feito no IACTO: quem, onde, quando e com qual resultado."
        acao={<button type="button" className="adm-btn"><Download size={15} /> Exportar</button>}
      >
        <div className="adm-barra">
          <label className="adm-busca"><Search size={16} aria-hidden="true" /><input value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar por pessoa, módulo ou ação" aria-label="Buscar nas atividades" /></label>
          <div className="adm-filtros" role="group" aria-label="Filtrar por tipo">
            {FILTROS.map(({ id, rotulo }) => (
              <button key={id} type="button" className={`adm-filtro${filtro === id ? ' adm-filtro--ativo' : ''}`} aria-pressed={filtro === id} onClick={() => setFiltro(id)}>{rotulo}</button>
            ))}
          </div>
        </div>

        {visiveis.length === 0 ? (
          <p className="adm-vazio">Nenhuma atividade encontrada com esses filtros.</p>
        ) : (
          <ol className="adm-linha-tempo">
            {visiveis.map((item) => {
              const tipo = TIPOS_ATIVIDADE[item.tipo];
              const Icone = tipo?.icone || ICONE_PADRAO;
              return (
                <li key={item.id} className={`adm-atividade${item.resultado === 'falha' ? ' adm-atividade--falha' : ''}`}>
                  <span className={`adm-atividade-icone adm-atividade-icone--${tipo?.tom || 'neutro'}`} aria-hidden="true"><Icone size={17} /></span>
                  <div className="adm-atividade-corpo">
                    <div className="adm-atividade-topo">
                      <strong>{item.acao}</strong>
                      <Selo tom={tipo?.tom || 'neutro'}>{tipo?.rotulo || item.tipo}</Selo>
                      {item.resultado === 'falha' && <Selo tom="erro">Falha</Selo>}
                    </div>
                    <p>{item.detalhe}</p>
                    <div className="adm-atividade-meta">
                      <span className="adm-pessoa"><AvatarAdm nome={item.usuario} tamanho={22} /> {item.usuario}</span>
                      <span>{item.modulo}</span>
                      <span>IP {item.ip}</span>
                    </div>
                  </div>
                  <time className="adm-atividade-quando">{item.quando}</time>
                </li>
              );
            })}
          </ol>
        )}
      </Painel>
      <AvisoVisual />
    </div>
  );
}

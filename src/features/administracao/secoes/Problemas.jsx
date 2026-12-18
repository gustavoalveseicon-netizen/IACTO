import { useState } from 'react';
import { Archive, ArchiveRestore, CheckCircle2, Clock3, Download, Eye, ImageIcon, Inbox, Layers, ShieldAlert, User } from 'lucide-react';
import { AvatarAdm, AvisoVisual, Indicador, Painel, Selo } from '../components/blocos.jsx';
import { PROBLEMAS } from '../dados/inteligencia.js';
import '../styles/inteligencia.css';

const PRIORIDADES = {
  urgente: { rotulo: 'Urgente', tom: 'erro' },
  alta: { rotulo: 'Alta', tom: 'aviso' },
  media: { rotulo: 'Média', tom: 'info' },
  baixa: { rotulo: 'Baixa', tom: 'neutro' },
};
const FILTROS = [['aberto', 'Abertos'], ['arquivado', 'Arquivados'], ['todos', 'Todos']];

// Seção "Problemas reportados": indicadores, filtros, lista e detalhe do item escolhido. Estado só local, dados de exemplo.
export default function Problemas() {
  const [itens, setItens] = useState(PROBLEMAS);
  const [filtro, setFiltro] = useState('aberto');
  const [selecionadoId, setSelecionadoId] = useState(PROBLEMAS[0].id);

  const abertos = itens.filter((item) => item.estado === 'aberto').length;
  const visiveis = itens.filter((item) => filtro === 'todos' || item.estado === filtro);
  const selecionado = itens.find((item) => item.id === selecionadoId);
  const alternar = (id) => setItens((lista) => lista.map((item) => (item.id === id ? { ...item, estado: item.estado === 'aberto' ? 'arquivado' : 'aberto' } : item)));

  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--3">
        <Indicador icone={Inbox} rotulo="Abertos" valor={abertos} detalhe="aguardando análise" tom="laranja" />
        <Indicador icone={Archive} rotulo="Arquivados" valor={itens.length - abertos} detalhe="com tratativa registrada" tom="verde" />
        <Indicador icone={Layers} rotulo="Total" valor={itens.length} detalhe="desde o início" tom="azul" />
      </div>

      <div className="adm-grade adm-grade--2-1 adm-prob-grade">
        <Painel titulo="Chamados reportados" descricao="Abertos pelo botão “Reportar problema” das telas." icone={ShieldAlert}>
          <div className="adm-barra">
            <div className="adm-filtros" role="tablist" aria-label="Filtrar problemas">
              {FILTROS.map(([id, rotulo]) => <button key={id} type="button" role="tab" aria-selected={filtro === id} className={`adm-filtro${filtro === id ? ' adm-filtro--ativo' : ''}`} onClick={() => setFiltro(id)}>{rotulo}</button>)}
            </div>
            <button type="button" className="adm-btn adm-btn--primario adm-prob-exportar"><Download size={15} />Exportar issues (.tar.gz)</button>
          </div>

          {visiveis.length ? (
            <ul className="adm-prob-lista">
              {visiveis.map((item) => {
                const prioridade = PRIORIDADES[item.prioridade];
                return (
                  <li key={item.id} className={`adm-prob adm-prob--${item.prioridade}${item.id === selecionadoId ? ' adm-prob--ativo' : ''}`}>
                    <div className="adm-prob-corpo">
                      <div className="adm-prob-linha">
                        <code className="adm-prob-id">{item.id}</code>
                        <span className="adm-chip">{item.modulo}</span>
                        <span className="adm-prob-quando"><Clock3 size={12} />{item.quando}</span>
                      </div>
                      <p className="adm-prob-desc">{item.descricao}</p>
                      <div className="adm-prob-rodape">
                        <span className="adm-prob-usuario"><AvatarAdm nome={item.usuario} tamanho={22} />{item.usuario}</span>
                        {item.estado === 'aberto' ? <Selo tom={prioridade.tom}>{prioridade.rotulo}</Selo> : <Selo tom="ok"><CheckCircle2 size={12} />Arquivado</Selo>}
                      </div>
                    </div>
                    <div className="adm-prob-acoes">
                      <button type="button" className="adm-btn adm-btn--icone" aria-label={`Ver ${item.id}`} title="Ver detalhes" onClick={() => setSelecionadoId(item.id)}><Eye size={16} /></button>
                      <button type="button" className="adm-btn adm-btn--icone" aria-label={`${item.estado === 'aberto' ? 'Arquivar' : 'Reabrir'} ${item.id}`} title={item.estado === 'aberto' ? 'Arquivar' : 'Reabrir'} onClick={() => alternar(item.id)}>{item.estado === 'aberto' ? <Archive size={16} /> : <ArchiveRestore size={16} />}</button>
                    </div>
                  </li>
                );
              })}
            </ul>
          ) : (
            <div className="adm-vazio-elegante"><span aria-hidden="true"><CheckCircle2 size={22} /></span><strong>Nenhum chamado por aqui</strong><p>Quando alguém reportar um problema, ele aparece nesta lista.</p></div>
          )}
        </Painel>

        <Painel titulo="Detalhes do chamado" descricao={selecionado ? selecionado.id : 'Escolha um chamado na lista.'} icone={Eye}>
          {selecionado ? (
            <div className="adm-detalhe">
              <div className="adm-detalhe-selos">
                <Selo tom={selecionado.estado === 'aberto' ? PRIORIDADES[selecionado.prioridade].tom : 'ok'}>{selecionado.estado === 'aberto' ? `Prioridade ${PRIORIDADES[selecionado.prioridade].rotulo.toLowerCase()}` : 'Arquivado'}</Selo>
                <span className="adm-chip">{selecionado.modulo}</span>
              </div>
              <p className="adm-detalhe-texto">{selecionado.descricao}</p>
              <dl className="adm-detalhe-meta">
                <div><dt><User size={13} />Reportado por</dt><dd>{selecionado.usuario}</dd></div>
                <div><dt><Clock3 size={13} />Quando</dt><dd>{selecionado.quando}</dd></div>
              </dl>
              <div className="adm-print" aria-label="Captura de tela de exemplo"><ImageIcon size={20} /><span>Print da tela (exemplo)</span></div>
              <label className="adm-campo">
                <span>Tratativa</span>
                <textarea key={selecionado.id} defaultValue={selecionado.tratativa || ''} placeholder="Descreva o que foi feito para resolver" />
                <small>Obrigatória para arquivar o chamado.</small>
              </label>
              <button type="button" className={`adm-btn ${selecionado.estado === 'aberto' ? 'adm-btn--primario' : ''}`} onClick={() => alternar(selecionado.id)}>
                {selecionado.estado === 'aberto' ? <><Archive size={15} />Arquivar chamado</> : <><ArchiveRestore size={15} />Reabrir chamado</>}
              </button>
            </div>
          ) : (
            <div className="adm-vazio-elegante"><span aria-hidden="true"><Eye size={22} /></span><strong>Nenhum chamado selecionado</strong><p>Use o ícone de olho em um chamado para ver a descrição completa.</p></div>
          )}
        </Painel>
      </div>
      <AvisoVisual />
    </div>
  );
}

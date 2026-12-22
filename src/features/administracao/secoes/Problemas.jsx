import { useCallback, useEffect, useState } from 'react';
import { Archive, ArchiveRestore, Clock3, Eye, Inbox, Layers, ShieldAlert, User } from 'lucide-react';
import { useAutenticacao } from '../../../app/autenticacao/AutenticacaoProvider.jsx';
import { alterarRelato, detalhesRelato, listarRelatos } from '../../reportar-problema/api.js';
import { rotuloPrioridade } from '../../Modulos/automacao-documentos/inteligencia-organizacional/lib/relatos.js';
import { AvatarAdm, Indicador, Painel, Selo } from '../components/blocos.jsx';
import '../styles/inteligencia.css';

const FILTROS = [['aberto', 'Abertos'], ['arquivado', 'Arquivados'], ['todos', 'Todos']];

export default function Problemas() {
  const { usuario } = useAutenticacao();
  const [itens, setItens] = useState([]), [filtro, setFiltro] = useState('aberto');
  const [selecionadoId, setSelecionadoId] = useState(null), [selecionado, setSelecionado] = useState(null);
  const [tratativa, setTratativa] = useState(''), [erro, setErro] = useState(''), [ocupado, setOcupado] = useState(false);
  const [revisao, setRevisao] = useState(0);

  const carregar = useCallback(async (signal) => {
    const lista = await listarRelatos(usuario.id, signal);
    setItens(lista);
    setSelecionadoId(atual => lista.some(item => item.id === atual) ? atual : (lista[0]?.id || null));
    setErro('');
  }, [usuario.id]);

  useEffect(() => {
    const controller = new AbortController();
    let timer;
    async function consultar() {
      try { await carregar(controller.signal); }
      catch (falha) { if (!controller.signal.aborted) setErro(falha.message); }
      finally { if (!controller.signal.aborted) timer = setTimeout(consultar, 10000); }
    }
    consultar();
    return () => { controller.abort(); clearTimeout(timer); };
  }, [carregar, revisao]);

  useEffect(() => {
    if (!selecionadoId) { setSelecionado(null); return undefined; }
    const controller = new AbortController();
    setSelecionado(null);
    detalhesRelato(usuario.id, selecionadoId, controller.signal).then(relato => {
      setSelecionado(relato); setTratativa(relato.tratativa || '');
    }).catch(falha => { if (!controller.signal.aborted) setErro(falha.message); });
    return () => controller.abort();
  }, [usuario.id, selecionadoId, revisao]);

  async function mudarEstado(estado) {
    if (!selecionado || ocupado) return;
    setOcupado(true); setErro('');
    try {
      await alterarRelato({ usuarioId: usuario.id, id: selecionado.id, estado, tratativa });
      setRevisao(atual => atual + 1);
    } catch (falha) { setErro(falha.message); }
    finally { setOcupado(false); }
  }

  const abertos = itens.filter(item => item.estado === 'aberto').length;
  const visiveis = itens.filter(item => filtro === 'todos' || item.estado === filtro);

  return <div className="adm-secao">
    <p className="adm-aviso-visual">Teste local: chamados ficam na memória deste servidor e desaparecem ao reiniciar. Não há envio por e-mail nem autenticação real; não use dados sensíveis.</p>
    {erro && <p className="adm-aviso-visual" role="alert">{erro}</p>}
    <div className="adm-grade adm-grade--3">
      <Indicador icone={Inbox} rotulo="Abertos" valor={abertos} detalhe="aguardando análise" tom="laranja" />
      <Indicador icone={Archive} rotulo="Arquivados" valor={itens.length - abertos} detalhe="com tratativa" tom="verde" />
      <Indicador icone={Layers} rotulo="Total" valor={itens.length} detalhe="nesta execução" tom="azul" />
    </div>
    <div className="adm-grade adm-grade--2-1 adm-prob-grade">
      <Painel titulo="Chamados reportados" descricao="Relatos de teste abertos pela aba lateral." icone={ShieldAlert}>
        <div className="adm-barra"><div className="adm-filtros" role="tablist" aria-label="Filtrar chamados">
          {FILTROS.map(([id, rotulo]) => <button key={id} type="button" role="tab" aria-selected={filtro === id} className={`adm-filtro${filtro === id ? ' adm-filtro--ativo' : ''}`} onClick={() => setFiltro(id)}>{rotulo}</button>)}
        </div></div>
        {visiveis.length ? <ul className="adm-prob-lista">{visiveis.map(item => <li key={item.id} className={`adm-prob${item.id === selecionadoId ? ' adm-prob--ativo' : ''}`}>
          <div className="adm-prob-corpo"><div className="adm-prob-linha"><code className="adm-prob-id">{item.id}</code><span className="adm-chip">{item.tipo === 'melhoria' ? 'Melhoria' : 'Problema'}</span><span className="adm-chip">Prioridade: {rotuloPrioridade(item.prioridade)}</span><span className="adm-chip">{item.modulo}</span>
            <span className="adm-prob-quando"><Clock3 size={12} />{new Date(item.criadoEm).toLocaleString('pt-BR')}</span></div>
            <p className="adm-prob-desc">{item.titulo || item.descricao}</p><div className="adm-prob-rodape"><span className="adm-prob-usuario"><AvatarAdm nome={item.usuario} tamanho={22} />{item.usuario}</span><Selo tom={item.estado === 'aberto' ? 'info' : 'ok'}>{item.estado === 'aberto' ? 'Aberto' : 'Arquivado'}</Selo></div></div>
          <button type="button" className="adm-btn adm-btn--icone" aria-label={`Ver ${item.id}`} onClick={() => setSelecionadoId(item.id)}><Eye size={16} /></button>
        </li>)}</ul> : <div className="adm-vazio-elegante"><strong>Nenhum chamado nesta categoria</strong><p>Os relatos de teste aparecerão aqui.</p></div>}
      </Painel>
      <Painel titulo="Detalhes do chamado" descricao={selecionado?.id || 'Escolha um chamado na lista.'} icone={Eye}>
        {selecionado ? <div className="adm-detalhe">
          <div className="adm-detalhe-selos"><Selo tom={selecionado.estado === 'aberto' ? 'info' : 'ok'}>{selecionado.estado === 'aberto' ? 'Aberto' : 'Arquivado'}</Selo><span className="adm-chip">{selecionado.tipo === 'melhoria' ? 'Melhoria' : 'Problema'}</span><span className="adm-chip">Prioridade: {rotuloPrioridade(selecionado.prioridade)}</span><span className="adm-chip">{selecionado.modulo}</span></div>
          {selecionado.titulo && <strong>{selecionado.titulo}</strong>}<p className="adm-detalhe-texto" style={{ whiteSpace: 'pre-wrap' }}>{selecionado.descricao}</p>
          <dl className="adm-detalhe-meta"><div><dt><User size={13} />Reportado por</dt><dd>{selecionado.usuario}</dd></div><div><dt><Clock3 size={13} />Quando</dt><dd>{new Date(selecionado.criadoEm).toLocaleString('pt-BR')}</dd></div></dl>
          {selecionado.captura && <div><strong>Captura da tela</strong><img src={selecionado.captura} alt="Captura enviada com o relato" style={{ display: 'block', maxWidth: '100%', marginTop: 8 }} /></div>}
          {selecionado.anexos.length > 0 && <div><strong>Anexos</strong><ul>{selecionado.anexos.map((anexo, indice) => <li key={`${anexo.nome}-${indice}`}><a href={anexo.dados} download={anexo.nome}>{anexo.nome}</a></li>)}</ul></div>}
          <label className="adm-campo"><span>Tratativa</span><textarea value={tratativa} disabled={ocupado || selecionado.estado === 'arquivado'} maxLength={2000} onChange={evento => setTratativa(evento.target.value)} placeholder="Descreva o que foi feito para resolver" /><small>Obrigatória para arquivar o chamado.</small></label>
          <button type="button" className={`adm-btn ${selecionado.estado === 'aberto' ? 'adm-btn--primario' : ''}`} disabled={ocupado || (selecionado.estado === 'aberto' && !tratativa.trim())} onClick={() => mudarEstado(selecionado.estado === 'aberto' ? 'arquivado' : 'aberto')}>
            {selecionado.estado === 'aberto' ? <><Archive size={15} />Arquivar chamado</> : <><ArchiveRestore size={15} />Reabrir chamado</>}
          </button>
        </div> : <div className="adm-vazio-elegante"><strong>Nenhum chamado selecionado</strong><p>Selecione um chamado para ver os detalhes.</p></div>}
      </Painel>
    </div>
  </div>;
}

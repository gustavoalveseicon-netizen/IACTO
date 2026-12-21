import { useState } from 'react';
import { BarChart3, CalendarDays, Check, CheckSquare, FileText, Flag, Headphones, Layers, Lightbulb, List, ListChecks, LockKeyhole, MessageSquare, Network, Palette, Paperclip, Plus, Rocket, Settings, Table2, Tag, Target, Trash2, User, Users, View, X } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import FormularioParticipante from '../quadro/FormularioParticipante.jsx';
import { Avatar } from '../Avatar.jsx';
import { CORES_QUADRO, ETAPAS_PADRAO, LIMITES, RECURSOS_QUADRO, TIPOS_QUADRO, rotuloPerfil } from '../../lib/modelo.js';
import '../../styles/inicio.css';
import '../../styles/compartilhar.css';
import '../../styles/criar-quadro.css';

const MODELOS = [
  { id: 'vazio', nome: 'Em branco', descricao: 'Configure do seu jeito.', icone: Plus, etapas: ETAPAS_PADRAO },
  { id: 'projeto', nome: 'Projeto', descricao: 'Planejamento e execução.', icone: Rocket, etapas: ['Planejamento', 'Em andamento', 'Em revisão', 'Concluído'] },
  { id: 'demandas', nome: 'Demandas', descricao: 'Gestão de solicitações.', icone: ListChecks, etapas: ['Recebidas', 'Em análise', 'Em andamento', 'Concluído'] },
  { id: 'suporte', nome: 'TI / Suporte', descricao: 'Atendimento e chamados.', icone: Headphones, etapas: ['Abertos', 'Em atendimento', 'Aguardando', 'Resolvido'] },
  { id: 'processos', nome: 'Processos', descricao: 'Fluxo e aprovação.', icone: Network, etapas: ['Recebido', 'Em análise', 'Em aprovação', 'Concluído'] },
  { id: 'comercial', nome: 'Comercial', descricao: 'Oportunidades e propostas.', icone: BarChart3, etapas: ['Oportunidades', 'Em negociação', 'Proposta', 'Concluído'] },
  { id: 'personalizado', nome: 'Customizado', descricao: 'Crie suas próprias etapas.', icone: Settings, etapas: ETAPAS_PADRAO },
];
const VISOES = [
  { id: 'kanban', nome: 'Kanban', icone: View }, { id: 'lista', nome: 'Lista', icone: List },
  { id: 'calendario', nome: 'Calendário', icone: CalendarDays }, { id: 'timeline', nome: 'Timeline', icone: Network },
  { id: 'tabela', nome: 'Tabela', icone: Table2 },
];
const ICONES = [
  { id: 'camadas', nome: 'Camadas', icone: Layers }, { id: 'alvo', nome: 'Alvo', icone: Target },
  { id: 'calendario', nome: 'Calendário', icone: CalendarDays }, { id: 'foguete', nome: 'Foguete', icone: Rocket },
  { id: 'grafico', nome: 'Gráfico', icone: BarChart3 }, { id: 'equipe', nome: 'Equipe', icone: Users },
  { id: 'ideia', nome: 'Ideia', icone: Lightbulb },
];
const RECURSOS = [
  { id: 'checklist', nome: 'Checklist', icone: ListChecks }, { id: 'subtarefas', nome: 'Subtarefas', icone: CheckSquare },
  { id: 'comentarios', nome: 'Comentários', icone: MessageSquare }, { id: 'anexos', nome: 'Anexos', icone: Paperclip },
  { id: 'prazo', nome: 'Prazo', icone: CalendarDays }, { id: 'prioridade', nome: 'Prioridade', icone: Flag },
  { id: 'responsaveis', nome: 'Responsáveis', icone: Users }, { id: 'etiquetas', nome: 'Etiquetas', icone: Tag },
];
const ICONE_TIPO = { pessoal: User, compartilhado: Users };

export default function DialogoQuadro({ aoFechar, aoCriar }) {
  const [nome, setNome] = useState(''), [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState('pessoal'), [cor, setCor] = useState(CORES_QUADRO[0]);
  const [participantes, setParticipantes] = useState([]), [erro, setErro] = useState('');
  const [modelo, setModelo] = useState('vazio'), [etapas, setEtapas] = useState(ETAPAS_PADRAO);
  const [novaEtapa, setNovaEtapa] = useState(''), [erroEtapa, setErroEtapa] = useState('');
  const [visaoInicial, setVisaoInicial] = useState('kanban'), [icone, setIcone] = useState('camadas');
  const [recursos, setRecursos] = useState(() => Object.fromEntries(RECURSOS_QUADRO.map(id => [id, true])));

  function enviar(evento) {
    evento.preventDefault();
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) { setErro('Informe o nome do quadro.'); return; }
    if (novaEtapa.trim()) { setErroEtapa('Adicione a etapa digitada ou limpe o campo antes de criar.'); return; }
    aoCriar({ nome: nomeLimpo, descricao: descricao.trim(), tipo, cor, etapas, icone, visaoInicial, recursos,
      participantes: tipo === 'compartilhado' ? participantes.map(({ nome: n, email, usuario, perfil }) => ({ nome: n || email || usuario, email, usuario, perfil })) : [] });
  }
  function adicionarEtapa() {
    const nomeNovo = novaEtapa.trim().replace(/\s+/g, ' ');
    if (!nomeNovo) { setErroEtapa('Informe o nome da etapa.'); return; }
    if (etapas.length >= 20) { setErroEtapa('O quadro aceita até 20 etapas.'); return; }
    if (etapas.some(e => e.toLocaleLowerCase('pt-BR') === nomeNovo.toLocaleLowerCase('pt-BR'))) { setErroEtapa('Essa etapa já existe.'); return; }
    setEtapas(atual => [...atual.slice(0, -1), nomeNovo, atual.at(-1)]);
    setNovaEtapa(''); setErroEtapa('');
  }
  function adicionar(dados) {
    setParticipantes(atual => [...atual, { chave: `${Date.now()}-${atual.length}`, ...dados }]);
    return true;
  }
  return <DialogoBase className="ot-criar-quadro" largura="lg" icone={Layers} titulo="Criar Quadro"
    subtitulo="Organize e acompanhe tarefas, demandas e projetos de forma visual e produtiva." aoFechar={aoFechar}
    rodape={<><button type="button" className="ot-btn" onClick={aoFechar}>Cancelar</button><button type="submit" form="ot-form-quadro" className="ot-btn ot-btn--primario"><Plus size={16} /> Criar Quadro</button></>}>
    <form id="ot-form-quadro" className="ot-criar-layout" onSubmit={enviar} noValidate>
      <aside className="ot-criar-modelos" aria-label="Modelo do quadro">
        <h3><CheckSquare size={16} /> Modelo (Template)</h3><p>Comece com um modelo pronto e ganhe tempo.</p>
        {MODELOS.map(({ id, nome: rotulo, descricao: dica, icone: Icone, etapas: padrao }) => <button key={id} type="button"
          className={`ot-criar-modelo${modelo === id ? ' ot-criar-modelo--ativo' : ''}`} aria-pressed={modelo === id}
          onClick={() => { setModelo(id); setEtapas([...padrao]); setNovaEtapa(''); setErroEtapa(''); }}>
          <span className="ot-criar-modelo-icone"><Icone size={19} /></span><span><strong>{rotulo}</strong><small>{dica}</small></span>
          {modelo === id && <Check size={15} className="ot-criar-marcado" />}
        </button>)}
      </aside>
      <div className="ot-criar-conteudo">
        <div className="ot-criar-identificacao">
          <label className="ot-campo"><span className="ot-criar-rotulo">Nome do Quadro <b aria-hidden="true">*</b></span>
            <input value={nome} onChange={e => { setNome(e.target.value); setErro(''); }} maxLength={LIMITES.nomeQuadro}
              placeholder="Ex.: Planejamento 2026" autoFocus aria-invalid={Boolean(erro)} aria-describedby={erro ? 'ot-erro-nome' : undefined} />
            {erro && <span id="ot-erro-nome" className="ot-erro" role="alert">{erro}</span>}
          </label>
          <label className="ot-campo">Descrição
            <textarea value={descricao} onChange={e => setDescricao(e.target.value)} maxLength={300} rows={2} placeholder="Para que serve este quadro? (opcional)" />
            <small className="ot-criar-contador">{descricao.length} / 300</small>
          </label>
        </div>
        <fieldset className="ot-grupo-campos ot-criar-secao"><legend><LockKeyhole size={15} /> Visibilidade e Acesso</legend>
          <div className="ot-tipos">{TIPOS_QUADRO.map(item => {
            const Icone = ICONE_TIPO[item.id];
            return <label key={item.id} className={`ot-tipo${tipo === item.id ? ' ot-tipo--ativo' : ''}`}>
              <input type="radio" name="tipo-quadro" value={item.id} checked={tipo === item.id} onChange={() => setTipo(item.id)} />
              <span className="ot-tipo-icone"><Icone size={20} /></span><span className="ot-tipo-texto"><strong>{item.rotulo}</strong><span>{item.descricao}</span></span>
            </label>;
          })}</div>
          {tipo === 'compartilhado' && <div className="ot-criar-participantes">
            <p className="ot-muted">Convites e quadros são compartilhados somente neste navegador. Você também pode adicionar pessoas depois.</p>
            {participantes.length > 0 && <ul className="ot-pessoas ot-pessoas--compacta">{participantes.map(p => <li key={p.chave} className="ot-pessoa">
              <Avatar participante={{ id: p.chave, nome: p.nome || p.email || p.usuario }} tamanho={30} />
              <span className="ot-pessoa-dados"><strong>{p.nome || p.email || p.usuario}</strong><span className="ot-muted">{[p.email, p.usuario && `@${p.usuario}`].filter(Boolean).join(' · ') || 'Sem e-mail ou usuário'}</span></span>
              <span className="ot-chip">{rotuloPerfil(p.perfil)}</span><button type="button" className="ot-icone-botao" aria-label={`Remover ${p.nome || p.email || p.usuario}`} onClick={() => setParticipantes(atual => atual.filter(x => x.chave !== p.chave))}><Trash2 size={15} /></button>
            </li>)}</ul>}
            <FormularioParticipante existentes={participantes} aoAdicionar={adicionar} />
          </div>}
        </fieldset>
        <fieldset className="ot-grupo-campos ot-criar-secao"><legend><View size={15} /> Exibição inicial do quadro</legend>
          <div className="ot-criar-visoes">{VISOES.map(({ id, nome: rotulo, icone: Icone }) => <label key={id} className={`ot-criar-opcao${visaoInicial === id ? ' ot-criar-opcao--ativa' : ''}`}>
            <input type="radio" name="visao-inicial" value={id} checked={visaoInicial === id} onChange={() => setVisaoInicial(id)} /><Icone size={16} /> {rotulo}
          </label>)}</div>
        </fieldset>
        <div className="ot-criar-identidade">
          <fieldset className="ot-grupo-campos"><legend><Palette size={15} /> Cor e Identidade</legend>
            <div className="ot-cores" role="radiogroup" aria-label="Cor do quadro">{CORES_QUADRO.map(item => <label key={item} className={`ot-cor${cor === item ? ' ot-cor--ativa' : ''}`} style={{ background: item }}>
              <input type="radio" name="cor-quadro" value={item} checked={cor === item} onChange={() => setCor(item)} aria-label={`Cor ${item}`} />{cor === item && <Check size={14} />}
            </label>)}
              <label className={`ot-cor ot-cor--personalizada${!CORES_QUADRO.includes(cor) ? ' ot-cor--ativa' : ''}`} title="Escolher outra cor">
                <input type="color" value={cor} onChange={e => setCor(e.target.value)} aria-label="Escolher outra cor" />
                {!CORES_QUADRO.includes(cor) && <Check size={14} />}
              </label>
            </div>
          </fieldset>
          <fieldset className="ot-grupo-campos"><legend><Layers size={15} /> Ícone do Quadro</legend>
            <div className="ot-criar-icones">{ICONES.map(({ id, nome: rotulo, icone: Icone }) => <label key={id} className={`ot-criar-icone${icone === id ? ' ot-criar-opcao--ativa' : ''}`} title={rotulo}>
              <input type="radio" name="icone-quadro" value={id} checked={icone === id} onChange={() => setIcone(id)} aria-label={rotulo} /><Icone size={17} />
            </label>)}</div>
          </fieldset>
        </div>
        <fieldset className="ot-grupo-campos ot-criar-secao"><legend><View size={15} /> Etapas do Fluxo (Kanban)</legend>
          <p className="ot-muted">A última etapa representa a conclusão. Você pode alterar as etapas depois.</p>
          <div className="ot-criar-etapas">{etapas.map((etapa, i) => <span className="ot-criar-etapa" key={`${etapa}-${i}`}>{etapa}
            <button type="button" disabled={etapas.length <= 2} aria-label={`Remover etapa ${etapa}`} onClick={() => setEtapas(atual => atual.filter((_, n) => n !== i))}><X size={13} /></button>
          </span>)}</div>
          <div className="ot-criar-nova-etapa"><input className="ot-input" value={novaEtapa} onChange={e => { setNovaEtapa(e.target.value); setErroEtapa(''); }} maxLength={LIMITES.nomeEtapa} placeholder="Nome da nova etapa" aria-label="Nome da nova etapa" onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); adicionarEtapa(); } }} />
            <button type="button" className="ot-btn" onClick={adicionarEtapa}><Plus size={15} /> Adicionar etapa</button></div>
          {erroEtapa && <p className="ot-erro" role="alert">{erroEtapa}</p>}
        </fieldset>
        <fieldset className="ot-grupo-campos ot-criar-secao"><legend><Layers size={15} /> Recursos Adicionais</legend>
          <p className="ot-muted">Escolha os recursos exibidos nos detalhes das tarefas.</p>
          <div className="ot-criar-recursos">{RECURSOS.map(({ id, nome: rotulo, icone: Icone }) => <label key={id} className="ot-criar-recurso">
            <input type="checkbox" checked={recursos[id]} onChange={e => setRecursos(atual => ({ ...atual, [id]: e.target.checked }))} /><Icone size={15} /> {rotulo}
          </label>)}</div>
        </fieldset>
        <details className="ot-criar-avancado"><summary><Settings size={16} /> Configurações Avançadas</summary>
          <p>O criador é o proprietário. Em quadros compartilhados, defina o perfil de cada participante acima ou depois, em Compartilhar.</p>
        </details>
        <p className="ot-criar-nota"><FileText size={15} /> Os quadros e participantes permanecem armazenados neste navegador.</p>
      </div>
    </form>
  </DialogoBase>;
}

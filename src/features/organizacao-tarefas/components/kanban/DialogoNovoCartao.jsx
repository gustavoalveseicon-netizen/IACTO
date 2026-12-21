import { useId, useState } from 'react';
import { ClipboardList, Plus } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import { LIMITES, PRIORIDADES } from '../../lib/modelo.js';
import '../../styles/novo-cartao.css';

export default function DialogoNovoCartao({ ctx, etapaId, aoFechar }) {
  const { quadro } = ctx;
  const formId = useId();
  const [titulo, setTitulo] = useState(''), [descricao, setDescricao] = useState('');
  const [etapa, setEtapa] = useState(etapaId), [responsavel, setResponsavel] = useState('');
  const [prioridade, setPrioridade] = useState('media'), [prazo, setPrazo] = useState('');
  const [etiquetas, setEtiquetas] = useState(''), [estimativa, setEstimativa] = useState('');
  const [dependencias, setDependencias] = useState([]), [erro, setErro] = useState('');
  const habilitado = recurso => quadro.recursos?.[recurso] !== false;

  function criar(evento) {
    evento.preventDefault();
    const lista = etiquetas.split(',').map(e => e.trim()).filter(Boolean);
    if (lista.length > 20 || lista.some(e => e.length > 40)) {
      setErro('Use até 20 etiquetas de no máximo 40 caracteres cada.');
      return;
    }
    const dados = { titulo, descricao, etapaId: etapa, responsaveis: responsavel ? [responsavel] : [], prioridade, prazo: prazo || null, etiquetas: lista, estimativa, dependencias };
    if (ctx.despachar({ tipo: 'TAREFA_CRIAR', dados })) aoFechar();
    else setErro('Não foi possível criar o cartão. Confira os dados e suas permissões.');
  }

  return <DialogoBase titulo="Adicionar Cartão" subtitulo="Crie uma nova tarefa e defina os detalhes para o acompanhamento."
    icone={ClipboardList} largura="lg" className="ot-novo-cartao" aoFechar={aoFechar}
    rodape={<><button type="button" className="ot-btn" onClick={aoFechar}>Cancelar</button><button type="submit" form={formId} className="ot-btn ot-btn--primario"><Plus size={16} /> Adicionar Cartão</button></>}>
    <form id={formId} className="ot-novo-cartao-form" onSubmit={criar}>
      <label className="ot-campo ot-novo-cartao-largo">Título da tarefa *
        <input autoFocus required maxLength={LIMITES.titulo} value={titulo} onChange={e => setTitulo(e.target.value)} placeholder="Ex.: Configurar ambiente de homologação" />
      </label>
      <label className="ot-campo ot-novo-cartao-largo">Descrição
        <textarea maxLength={LIMITES.descricao} value={descricao} onChange={e => setDescricao(e.target.value)} placeholder="Descreva os detalhes da tarefa, objetivo e informações importantes..." />
      </label>
      {habilitado('responsaveis') && <label className="ot-campo">Responsável
        <select value={responsavel} onChange={e => setResponsavel(e.target.value)}><option value="">Selecione um responsável</option>{quadro.participantes.map(p => <option key={p.id} value={p.id}>{p.nome}</option>)}</select>
      </label>}
      <label className="ot-campo">Etapa (Coluna)
        <select value={etapa} onChange={e => setEtapa(e.target.value)}>{quadro.etapas.map(e => <option key={e.id} value={e.id}>{e.nome}</option>)}</select>
      </label>
      {habilitado('prioridade') && <label className="ot-campo">Prioridade
        <select value={prioridade} onChange={e => setPrioridade(e.target.value)}>{PRIORIDADES.map(p => <option key={p.id} value={p.id}>{p.rotulo}</option>)}</select>
      </label>}
      {habilitado('etiquetas') && <label className="ot-campo">Etiquetas
        <input value={etiquetas} onChange={e => setEtiquetas(e.target.value)} placeholder="Separe as etiquetas por vírgula" />
      </label>}
      {habilitado('prazo') && <label className="ot-campo">Prazo
        <input type="date" value={prazo} onChange={e => setPrazo(e.target.value)} />
      </label>}
      <label className="ot-campo">Estimativa
        <input value={estimativa} maxLength={80} onChange={e => setEstimativa(e.target.value)} placeholder="Ex.: 4h, 2 dias" />
      </label>
      <label className="ot-campo ot-novo-cartao-largo">Dependências
        <select multiple value={dependencias} onChange={e => setDependencias([...e.target.selectedOptions].map(o => o.value))}>
          {quadro.tarefas.map(t => <option key={t.id} value={t.id}>{t.titulo}</option>)}
        </select>
        <span className="ot-muted">Relacionamento informativo; não bloqueia a conclusão. Use Ctrl para selecionar mais de uma tarefa.</span>
      </label>
      <p className="ot-muted ot-novo-cartao-largo">Após criar o cartão, abra seus detalhes para adicionar anexos, checklist, subtarefas e comentários, quando habilitados no quadro.</p>
      {erro && <p className="ot-erro ot-novo-cartao-largo" role="alert">{erro}</p>}
    </form>
  </DialogoBase>;
}

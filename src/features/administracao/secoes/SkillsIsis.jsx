import { useState } from 'react';
import { BrainCircuit, Check, FileCode2, GraduationCap, Pencil, Plus, RefreshCw, Sparkles, Tag, Users, X } from 'lucide-react';
import { AvisoVisual, AvatarAdm, Painel, Selo } from '../components/blocos.jsx';
import { AGENTES, PROPOSTAS, SKILLS } from '../dados/inteligencia.js';
import '../styles/inteligencia.css';

const TOM_ORIGEM = { 'Repositório': 'neutro', Personalizada: 'info', 'Aprovada do aprendizado': 'roxo' };

const montarConteudo = (item, ehAgente) => `---
name: ${item.nome}
description: ${item.descricao}
version: ${item.versao}${ehAgente ? `\nskills: [${item.skills.join(', ')}]` : ''}
---

# ${item.titulo}

${ehAgente ? 'Você assume este papel e usa as skills listadas acima.' : '1. Entenda o pedido da pessoa.\n2. Execute os passos no módulo indicado.\n3. Resuma o resultado em linguagem simples.'}`;

// Seção "Skills e agentes da Ísis": propostas do modo aprendizado, abas Skills | Agentes e editor ilustrativo. Dados de exemplo.
export default function SkillsIsis() {
  const [aba, setAba] = useState('skills');
  const [propostas, setPropostas] = useState(PROPOSTAS);
  const [selecionadoId, setSelecionadoId] = useState('consultar-os');
  const ehAgente = aba === 'agentes';
  const itens = ehAgente ? AGENTES : SKILLS;
  const selecionado = itens.find((item) => item.id === selecionadoId) || itens[0];

  const trocarAba = (nova) => {
    setAba(nova);
    setSelecionadoId((nova === 'agentes' ? AGENTES : SKILLS)[0].id);
  };
  const decidir = (id) => setPropostas((lista) => lista.filter((proposta) => proposta.id !== id));

  return (
    <div className="adm-secao">
      <section className="adm-propostas" aria-label="Propostas do modo aprendizado">
        <header className="adm-propostas-topo">
          <span className="adm-propostas-icone" aria-hidden="true"><GraduationCap size={22} /></span>
          <div>
            <h3>Propostas do modo aprendizado — aguardando sua revisão</h3>
            <p>Skills ensinadas por usuários pelo botão “Ensinar” da Ísis. Ao aprovar, a skill entra no cardápio de todos.</p>
          </div>
          <span className="adm-propostas-contagem" aria-label={`${propostas.length} propostas`}>{propostas.length}</span>
        </header>
        {propostas.length ? (
          <ul className="adm-propostas-lista">
            {propostas.map((proposta) => (
              <li key={proposta.id}>
                <AvatarAdm nome={proposta.autor} tamanho={38} />
                <div className="adm-proposta-texto">
                  <div className="adm-proposta-linha"><strong>{proposta.titulo}</strong><Selo tom="aviso">Proposta</Selo></div>
                  <code>{proposta.nome}</code>
                  <small>Por <b>{proposta.autor}</b> · enviada em {proposta.enviada} · {proposta.passos} passos gravados</small>
                </div>
                <div className="adm-proposta-acoes">
                  <button type="button" className="adm-btn"><Pencil size={14} />Ler / editar</button>
                  <button type="button" className="adm-btn adm-btn--aprovar" onClick={() => decidir(proposta.id)}><Check size={14} />Aprovar</button>
                  <button type="button" className="adm-btn adm-btn--perigo" onClick={() => decidir(proposta.id)}><X size={14} />Rejeitar</button>
                </div>
              </li>
            ))}
          </ul>
        ) : (
          <div className="adm-vazio-elegante"><span aria-hidden="true"><Sparkles size={22} /></span><strong>Tudo revisado por aqui</strong><p>Quando alguém ensinar algo novo à Ísis, a proposta aparece nesta fila.</p></div>
        )}
      </section>

      <Painel
        titulo={ehAgente ? 'Agentes' : 'Skills'}
        descricao={ehAgente ? 'Um papel que agrupa skills.' : 'Uma operação que a Ísis sabe fazer.'}
        icone={BrainCircuit}
        acao={<><button type="button" className="adm-btn"><RefreshCw size={14} />Recarregar</button><button type="button" className="adm-btn adm-btn--primario"><Plus size={15} />{ehAgente ? 'Novo agente' : 'Nova skill'}</button></>}
      >
        <div className="adm-abas" role="tablist" aria-label="Skills e agentes">
          <button type="button" role="tab" aria-selected={!ehAgente} className={`adm-aba${!ehAgente ? ' adm-aba--ativa' : ''}`} onClick={() => trocarAba('skills')}><Sparkles size={15} />Skills<span>{SKILLS.length}</span></button>
          <button type="button" role="tab" aria-selected={ehAgente} className={`adm-aba${ehAgente ? ' adm-aba--ativa' : ''}`} onClick={() => trocarAba('agentes')}><Users size={15} />Agentes<span>{AGENTES.length}</span></button>
        </div>

        <ul className="adm-cartoes">
          {itens.map((item) => (
            <li key={item.id}>
              <button type="button" className={`adm-cartao-item${item.id === selecionado.id ? ' adm-cartao-item--ativo' : ''}`} onClick={() => setSelecionadoId(item.id)}>
                <span className="adm-cartao-topo">
                  <span className="adm-cartao-icone" aria-hidden="true">{ehAgente ? <Users size={17} /> : <Sparkles size={17} />}</span>
                  <span className="adm-cartao-nome"><strong>{item.titulo}</strong><code>{item.nome}</code></span>
                  <Selo tom={item.ativa ? 'ok' : 'neutro'}>{item.ativa ? 'Ativa' : 'Rascunho'}</Selo>
                </span>
                <span className="adm-cartao-desc">{item.descricao}</span>
                {ehAgente && <span className="adm-chips">{item.skills.map((skill) => <span key={skill} className="adm-chip">{skill}</span>)}</span>}
                <span className="adm-cartao-rodape"><span className="adm-versao"><Tag size={12} />v{item.versao}</span><Selo tom={TOM_ORIGEM[item.origem]}>{item.origem}</Selo></span>
              </button>
            </li>
          ))}
        </ul>
      </Painel>

      <Painel titulo="Conteúdo (Markdown com frontmatter)" descricao={`Editando ${selecionado.nome} — o servidor valida o formato ao salvar.`} icone={FileCode2} acao={<><button type="button" className="adm-btn adm-btn--perigo">Excluir</button><button type="button" className="adm-btn adm-btn--primario">Salvar</button></>}>
        <div className="adm-editor">
          <div className="adm-editor-barra"><span /><span /><span /><code>{selecionado.nome}.md</code></div>
          <textarea key={selecionado.id} className="adm-editor-texto" defaultValue={montarConteudo(selecionado, ehAgente)} spellCheck={false} aria-label="Conteúdo em Markdown" rows={11} />
        </div>
        <p className="adm-editor-dica">Nome: de 3 a 40 caracteres (minúsculas, números e hífen); não muda depois de criado.</p>
      </Painel>
      <AvisoVisual />
    </div>
  );
}

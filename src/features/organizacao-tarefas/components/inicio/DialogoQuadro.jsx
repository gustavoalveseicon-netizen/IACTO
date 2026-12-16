import { useState } from 'react';
import { Check, Trash2, User, Users } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import FormularioParticipante from '../quadro/FormularioParticipante.jsx';
import { Avatar } from '../Avatar.jsx';
import { CORES_QUADRO, LIMITES, TIPOS_QUADRO, rotuloPerfil } from '../../lib/modelo.js';
import '../../styles/inicio.css';
import '../../styles/compartilhar.css';

const ICONE_TIPO = { pessoal: User, compartilhado: Users };

// Janela "Criar quadro": nome, descrição, tipo, cor e, se compartilhado, as pessoas já convidadas.
export default function DialogoQuadro({ aoFechar, aoCriar }) {
  const [nome, setNome] = useState('');
  const [descricao, setDescricao] = useState('');
  const [tipo, setTipo] = useState('pessoal');
  const [cor, setCor] = useState(CORES_QUADRO[0]);
  const [participantes, setParticipantes] = useState([]);
  const [erro, setErro] = useState('');

  function enviar(evento) {
    evento.preventDefault();
    const nomeLimpo = nome.trim();
    if (!nomeLimpo) { setErro('Informe o nome do quadro.'); return; }
    aoCriar({
      nome: nomeLimpo, descricao: descricao.trim(), tipo, cor,
      participantes: tipo === 'compartilhado' ? participantes.map(({ nome: n, email, usuario, perfil }) => ({ nome: n || email || usuario, email, usuario, perfil })) : [],
    });
  }

  function adicionar(dados) {
    setParticipantes((atual) => [...atual, { chave: `${Date.now()}-${atual.length}`, ...dados }]);
    return true;
  }

  return (
    <DialogoBase
      titulo="Criar quadro" subtitulo="Escolha como o quadro será usado. Você será o proprietário." aoFechar={aoFechar}
      rodape={(
        <>
          <button type="button" className="ot-btn" onClick={aoFechar}>Cancelar</button>
          <button type="submit" form="ot-form-quadro" className="ot-btn ot-btn--primario">Criar quadro</button>
        </>
      )}
    >
      <form id="ot-form-quadro" className="ot-form-quadro" onSubmit={enviar} noValidate>
        <label className="ot-campo">Nome do quadro *
          <input
            value={nome} onChange={(e) => { setNome(e.target.value); setErro(''); }} maxLength={LIMITES.nomeQuadro}
            placeholder="Ex.: Planejamento 2026" autoFocus aria-invalid={Boolean(erro)} aria-describedby={erro ? 'ot-erro-nome' : undefined}
          />
          {erro && <span id="ot-erro-nome" className="ot-erro" role="alert">{erro}</span>}
        </label>
        <label className="ot-campo">Descrição
          <textarea value={descricao} onChange={(e) => setDescricao(e.target.value)} maxLength={300} rows={2} placeholder="Para que serve este quadro? (opcional)" />
        </label>

        <fieldset className="ot-grupo-campos">
          <legend>Tipo do quadro</legend>
          <div className="ot-tipos">
            {TIPOS_QUADRO.map((item) => {
              const Icone = ICONE_TIPO[item.id];
              return (
                <label key={item.id} className={`ot-tipo${tipo === item.id ? ' ot-tipo--ativo' : ''}`}>
                  <input type="radio" name="tipo-quadro" value={item.id} checked={tipo === item.id} onChange={() => setTipo(item.id)} />
                  <span className="ot-tipo-icone" aria-hidden="true"><Icone size={20} /></span>
                  <span className="ot-tipo-texto"><strong>{item.rotulo}</strong><span>{item.descricao}</span></span>
                </label>
              );
            })}
          </div>
        </fieldset>

        <fieldset className="ot-grupo-campos">
          <legend>Cor</legend>
          <div className="ot-cores" role="radiogroup" aria-label="Cor do quadro">
            {CORES_QUADRO.map((item) => (
              <label key={item} className={`ot-cor${cor === item ? ' ot-cor--ativa' : ''}`} style={{ background: item }}>
                <input type="radio" name="cor-quadro" value={item} checked={cor === item} onChange={() => setCor(item)} aria-label={`Cor ${item}`} />
                {cor === item && <Check size={14} aria-hidden="true" />}
              </label>
            ))}
          </div>
        </fieldset>

        {tipo === 'compartilhado' && (
          <fieldset className="ot-grupo-campos">
            <legend>Participantes (opcional)</legend>
            <p className="ot-muted">Pessoas com conta de teste (Gustavo Berreto e Isis Almeida) veem o quadro ao entrar; outras são apenas nomes simulados. Você também pode adicioná-las depois, em “Compartilhar”.</p>
            {participantes.length > 0 && (
              <ul className="ot-pessoas ot-pessoas--compacta">
                {participantes.map((p) => (
                  <li key={p.chave} className="ot-pessoa">
                    <Avatar participante={{ id: p.chave, nome: p.nome || p.email || p.usuario }} tamanho={30} />
                    <span className="ot-pessoa-dados">
                      <strong>{p.nome || p.email || p.usuario}</strong>
                      <span className="ot-muted">{[p.email, p.usuario && `@${p.usuario}`].filter(Boolean).join(' · ') || 'Sem e-mail ou usuário'}</span>
                    </span>
                    <span className="ot-chip">{rotuloPerfil(p.perfil)}</span>
                    <button type="button" className="ot-icone-botao" aria-label={`Remover ${p.nome || p.email || p.usuario}`} onClick={() => setParticipantes((atual) => atual.filter((x) => x.chave !== p.chave))}><Trash2 size={15} /></button>
                  </li>
                ))}
              </ul>
            )}
            <FormularioParticipante existentes={participantes} aoAdicionar={adicionar} />
          </fieldset>
        )}
      </form>
    </DialogoBase>
  );
}

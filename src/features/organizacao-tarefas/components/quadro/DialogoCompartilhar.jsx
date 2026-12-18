import { useState } from 'react';
import { Lock, Share2, Trash2, User, Users } from 'lucide-react';
import DialogoBase from '../DialogoBase.jsx';
import FormularioParticipante from './FormularioParticipante.jsx';
import { Avatar } from '../Avatar.jsx';
import { PERFIS, TIPOS_QUADRO, rotuloPerfil } from '../../lib/modelo.js';
import '../../styles/compartilhar.css';

const ICONE_TIPO = { pessoal: User, compartilhado: Users };
const PERFIS_EDITAVEIS = PERFIS.filter((perfil) => perfil.id !== 'proprietario');

// Janela "Compartilhar quadro": tipo do quadro, participantes e perfis, convite de pessoas e legenda de permissões.
export default function DialogoCompartilhar({ ctx, aoFechar }) {
  const { quadro, pode, atorId } = ctx;
  const compartilhado = quadro.tipo === 'compartilhado';
  const [confirmando, setConfirmando] = useState(null);
  const [aviso, setAviso] = useState('');
  const soProprietario = quadro.participantes.length <= 1;

  function mudarTipo(valor) {
    if (valor === quadro.tipo) return;
    if (valor === 'pessoal' && !soProprietario) return;
    setAviso(ctx.despachar({ tipo: 'QUADRO_TIPO', valor }) ? `O quadro agora é ${valor}.` : 'Não foi possível alterar o tipo do quadro.');
  }

  function mudarPerfil(participante, perfil) {
    setAviso(ctx.despachar({ tipo: 'PARTICIPANTE_PERFIL', participanteId: participante.id, perfil })
      ? `${participante.nome} agora é ${rotuloPerfil(perfil)}.` : 'Não foi possível alterar o perfil.');
  }

  function remover(participante) {
    setConfirmando(null);
    setAviso(ctx.despachar({ tipo: 'PARTICIPANTE_REMOVER', participanteId: participante.id })
      ? `${participante.nome} foi removido(a) do quadro.` : 'Não foi possível remover a pessoa.');
  }

  function adicionar(dados) {
    const feito = ctx.despachar({ tipo: 'PARTICIPANTE_ADICIONAR', dados });
    if (feito) setAviso(`${dados.nome || dados.email || dados.usuario} foi adicionado(a) como ${rotuloPerfil(dados.perfil)}.`);
    return feito;
  }

  return (
    <DialogoBase
      titulo="Compartilhar quadro" subtitulo={quadro.nome} largura="lg" aoFechar={aoFechar}
      rodape={<button type="button" className="ot-btn ot-btn--primario" onClick={aoFechar}>Concluir</button>}
    >
      <p className="ot-aviso-demo">
        Os usuários de teste <strong>Gustavo Barreto</strong> e <strong>Isis Almeida</strong> veem o quadro na própria conta; outras pessoas são <strong>simuladas</strong>. Para testar o que cada perfil pode fazer, use o seletor <strong>“Atuar como”</strong> no cabeçalho do quadro.
      </p>
      <div className="ot-sr-only" role="status" aria-live="polite">{aviso}</div>
      {aviso && <p className="ot-aviso-ok" aria-hidden="true">{aviso}</p>}

      <section className="ot-bloco" aria-labelledby="ot-comp-tipo">
        <h3 id="ot-comp-tipo">Tipo do quadro</h3>
        <div className="ot-tipos">
          {TIPOS_QUADRO.map((item) => {
            const Icone = ICONE_TIPO[item.id];
            const ativo = quadro.tipo === item.id;
            const bloqueado = item.id === 'pessoal' && !ativo && !soProprietario;
            return (
              <button
                key={item.id} type="button" className={`ot-tipo${ativo ? ' ot-tipo--ativo' : ''}`} aria-pressed={ativo}
                disabled={!pode.editarQuadro || (!ativo && bloqueado)} onClick={() => mudarTipo(item.id)}
              >
                <span className="ot-tipo-icone" aria-hidden="true"><Icone size={20} /></span>
                <span className="ot-tipo-texto"><strong>{item.rotulo}{ativo ? ' (atual)' : ''}</strong><span>{item.descricao}</span></span>
              </button>
            );
          })}
        </div>
        {!pode.editarQuadro && <p className="ot-muted">Somente o proprietário pode alterar o tipo do quadro.</p>}
        {pode.editarQuadro && compartilhado && !soProprietario && (
          <p className="ot-muted"><Lock size={12} aria-hidden="true" /> Para voltar a ser pessoal, o quadro não pode ter outros participantes: remova todos primeiro.</p>
        )}
      </section>

      <section className="ot-bloco" aria-labelledby="ot-comp-pessoas">
        <h3 id="ot-comp-pessoas">Participantes <span className="ot-grupo-contagem">{quadro.participantes.length}</span></h3>
        <ul className="ot-pessoas">
          {quadro.participantes.map((p) => {
            const dono = p.perfil === 'proprietario';
            const editavel = pode.gerenciarParticipantes && !dono;
            return (
              <li key={p.id} className="ot-pessoa">
                <Avatar participante={p} tamanho={34} />
                <span className="ot-pessoa-dados">
                  <strong>{p.nome}{p.id === atorId && p.nome !== 'Você' ? ' (você)' : ''}{p.convite === 'pendente' && <span className="ot-chip ot-chip--convite">Convite pendente</span>}</strong>
                  <span className="ot-muted">{[p.email, p.usuario && `@${p.usuario}`].filter(Boolean).join(' · ') || 'Sem e-mail ou usuário'}</span>
                </span>
                {editavel ? (
                  confirmando === p.id ? (
                    <span className="ot-confirma" role="group" aria-label={`Confirmar remoção de ${p.nome}`}>
                      <span>Remover {p.nome}?</span>
                      <button type="button" className="ot-btn ot-btn--perigo ot-btn--pequeno" onClick={() => remover(p)}>Remover</button>
                      <button type="button" className="ot-btn ot-btn--pequeno" onClick={() => setConfirmando(null)}>Cancelar</button>
                    </span>
                  ) : (
                    <>
                      <select className="ot-input ot-pessoa-perfil" aria-label={`Perfil de ${p.nome}`} value={p.perfil} onChange={(e) => mudarPerfil(p, e.target.value)}>
                        {PERFIS_EDITAVEIS.map((perfil) => <option key={perfil.id} value={perfil.id}>{perfil.rotulo}</option>)}
                      </select>
                      <button type="button" className="ot-icone-botao" aria-label={`Remover ${p.nome}`} onClick={() => setConfirmando(p.id)}><Trash2 size={16} /></button>
                    </>
                  )
                ) : (
                  <span className={`ot-chip ot-perfil ot-perfil--${p.perfil}`}>{rotuloPerfil(p.perfil)}</span>
                )}
              </li>
            );
          })}
        </ul>
        {!pode.gerenciarParticipantes && <p className="ot-muted">Você pode ver quem participa, mas só o proprietário altera perfis ou remove pessoas.</p>}
      </section>

      {pode.gerenciarParticipantes && (
        <section className="ot-bloco" aria-labelledby="ot-comp-add">
          <h3 id="ot-comp-add">Adicionar pessoa</h3>
          {compartilhado ? (
            <FormularioParticipante existentes={quadro.participantes} aoAdicionar={adicionar} />
          ) : (
            <div className="ot-vazio-compartilhar">
              <p className="ot-muted">Este quadro é pessoal: só você tem acesso. Torne-o compartilhado para convidar outras pessoas.</p>
              <button type="button" className="ot-btn ot-btn--primario" onClick={() => mudarTipo('compartilhado')}><Share2 size={15} /> Tornar compartilhado</button>
            </div>
          )}
        </section>
      )}

      <section className="ot-bloco" aria-labelledby="ot-comp-perm">
        <h3 id="ot-comp-perm">O que cada perfil pode fazer</h3>
        <dl className="ot-permissoes">
          {PERFIS.map((perfil) => (
            <div key={perfil.id} className="ot-permissao">
              <dt><span className={`ot-chip ot-perfil ot-perfil--${perfil.id}`}>{perfil.rotulo}</span></dt>
              <dd>{perfil.descricao}</dd>
            </div>
          ))}
        </dl>
      </section>
    </DialogoBase>
  );
}

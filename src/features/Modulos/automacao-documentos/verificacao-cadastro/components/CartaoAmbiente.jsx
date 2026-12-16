import { Fragment, useId, useState } from 'react';
import { CheckCircle2, ChevronDown, ChevronRight, ChevronUp, CircleHelp, KeyRound, Loader2, RefreshCw, SearchX, TriangleAlert } from 'lucide-react';
import { estadoDoCliente } from '../lib/agregacao.js';
import { ESTADOS } from '../lib/validacao.js';

const ICONES = { ok: CheckCircle2, neutro: SearchX, aviso: TriangleAlert, erro: CircleHelp };

function Pessoa({ pessoa, mostrarEstruturas }) {
  return (
    <li className="vc-pessoa">
      <div className="vc-pessoa-topo">
        <strong>{pessoa.nome}</strong>
        <span className="vc-pessoa-meta">CPF {pessoa.cpf} · {pessoa.email}</span>
        <span className={pessoa.exata ? 'vc-selo vc-selo--ok' : 'vc-selo vc-selo--aviso'}>{pessoa.exata ? 'Correspondência exata' : 'Nome parecido'}</span>
      </div>
      {mostrarEstruturas && (
        <div className="vc-estruturas">
          <h4>Estruturas organizacionais</h4>
          {pessoa.estruturas?.length ? (
            <ul>
              {pessoa.estruturas.map((estrutura) => (
                <li key={estrutura.codigo}>
                  <span>{estrutura.caminho.join(' › ')}</span>
                  <small>Vínculo: integrante{estrutura.gestor ? ' · atribuível a gestor' : ''}</small>
                </li>
              ))}
            </ul>
          ) : <p className="aos-muted">Nenhuma estrutura retornada para esta pessoa neste cliente.</p>}
        </div>
      )}
    </li>
  );
}

function AcessoAlternativo({ rotulo, aoEnviar, aoPular }) {
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');

  function enviar(event) {
    event.preventDefault();
    if (!usuario.trim() || !senha) return;
    const credencial = { usuario: usuario.trim(), senha };
    // A senha sai do estado antes mesmo de a consulta começar: nunca reaparece preenchida.
    setUsuario('');
    setSenha('');
    aoEnviar(credencial);
  }

  return (
    <form className="vc-acesso" onSubmit={enviar}>
      <h4><KeyRound size={15} /> Autenticação separada para {rotulo}</h4>
      <p className="aos-muted">A credencial é usada somente para esta solicitação; não é salva nem reaproveitada em outros ambientes. Uma tentativa por vez.</p>
      <label>Usuário deste ambiente<input value={usuario} onChange={(event) => setUsuario(event.target.value)} autoComplete="off" required /></label>
      <label>Senha<input type="password" value={senha} onChange={(event) => setSenha(event.target.value)} autoComplete="new-password" required /></label>
      <div className="vc-acoes">
        <button type="submit" className="aos-primary" disabled={!usuario.trim() || !senha}>Entrar e continuar</button>
        <button type="button" className="aos-secondary" onClick={aoPular}>Pular este ambiente</button>
      </div>
    </form>
  );
}

function LinhaCliente({ cliente, tipo, mostrarEstruturas, aberto, aoAlternar, aoRepetir }) {
  const consultando = cliente.fase === 'consultando';
  const resultado = cliente.resultado;
  const estado = resultado ? estadoDoCliente(resultado, tipo) : null;
  const definicao = estado ? ESTADOS[estado] : null;
  const pessoas = resultado?.correspondencias || [];
  const progresso = cliente.progresso;

  return (
    <Fragment>
      <tr>
        <td data-rotulo="Cliente"><strong>{cliente.nome}</strong></td>
        <td data-rotulo="Resultado">
          <span className={`vc-estado vc-estado--${consultando ? 'carregando' : definicao?.tom}`}>
            {consultando ? <><Loader2 size={12} className="vc-giro" aria-hidden="true" /> Consultando…</> : definicao?.rotulo}
          </span>
          <small className="vc-celula-motivo">
            {consultando
              ? (progresso?.total ? `Estruturas: ${progresso.feitas} de ${progresso.total}` : 'Entrando no cliente…')
              : resultado?.motivo}
          </small>
          {consultando && progresso?.total > 0 && <progress className="vc-barra" max={progresso.total} value={progresso.feitas} aria-label={`Progresso de ${cliente.nome}`} />}
        </td>
        <td data-rotulo="Ações" className="vc-celula-acoes">
          {pessoas.length > 0 && (
            <button type="button" className="aos-secondary vc-mini" aria-expanded={aberto} onClick={aoAlternar}>
              {aberto ? <><ChevronUp size={13} /> Ocultar</> : <><ChevronDown size={13} /> Detalhes</>}
            </button>
          )}
          {estado === 'nao_verificado' && <button type="button" className="aos-secondary vc-mini" onClick={aoRepetir}><RefreshCw size={13} /> Tentar novamente</button>}
        </td>
      </tr>
      {aberto && pessoas.length > 0 && (
        <tr className="vc-linha-detalhe"><td colSpan={3}><ul className="vc-pessoas">{pessoas.map((pessoa, indice) => <Pessoa key={`${pessoa.cpf}-${indice}`} pessoa={pessoa} mostrarEstruturas={mostrarEstruturas} />)}</ul></td></tr>
      )}
    </Fragment>
  );
}

// Cartão de um ambiente: login, tabela com um resultado por cliente e o resultado geral do ambiente.
export default function CartaoAmbiente({ rotulo, dados, resultado, tipo, mostrarEstruturas, incluirGrupos, aoRepetir, aoRepetirCliente, aoCredencial, aoPular }) {
  const [abertos, setAbertos] = useState({});
  const [expandido, setExpandido] = useState(false);
  const idCorpo = useId();
  const consultando = dados?.fase === 'consultando';
  const clientes = Object.values(dados?.clientes || {});
  const definicao = resultado?.estado ? ESTADOS[resultado.estado] : null;
  const Icone = definicao ? ICONES[definicao.tom] : Loader2;
  const pendentes = clientes.filter((cliente) => cliente.fase === 'consultando').length;
  const subtitulo = resultado?.motivo
    || (consultando ? (dados.progresso?.fase === 'login' || !clientes.length ? 'Entrando no ambiente…' : `Consultando ${pendentes} de ${clientes.length} cliente(s)…`) : '');
  // Fechado por padrão, para o cartão não ocupar a tela; abre sozinho quando pede outra credencial.
  const visivel = expandido || resultado?.estado === 'acesso_necessario';

  return (
    <li className={`vc-cartao vc-cartao--${definicao?.tom || 'carregando'}${visivel ? ' vc-cartao--aberto' : ''}`} aria-busy={consultando}>
      <button type="button" className="vc-cartao-topo" aria-expanded={visivel} aria-controls={idCorpo} onClick={() => setExpandido(!visivel)}>
        <ChevronRight size={18} className="vc-cartao-seta" aria-hidden="true" />
        <span className="vc-cartao-icone"><Icone size={18} className={!definicao ? 'vc-giro' : undefined} aria-hidden="true" /></span>
        <span className="vc-cartao-titulo">
          <strong>{rotulo}</strong>
          <small>{subtitulo}</small>
        </span>
        <span className={`vc-estado vc-estado--${definicao?.tom || 'carregando'}`}>{definicao?.rotulo || 'Consultando…'}</span>
      </button>

      <div id={idCorpo} className="vc-cartao-corpo" hidden={!visivel}>
        {clientes.length > 0 && (
          <div className="vc-tabela-rolagem">
            <table className="vc-tabela">
              <thead><tr><th>Cliente</th><th>Resultado</th><th>Ações</th></tr></thead>
              <tbody>
                {clientes.map((cliente) => (
                  <LinhaCliente
                    key={cliente.id} cliente={cliente} tipo={tipo} mostrarEstruturas={mostrarEstruturas}
                    aberto={abertos[cliente.id] ?? (cliente.resultado?.estado === 'encontrado')}
                    aoAlternar={() => setAbertos((atual) => ({ ...atual, [cliente.id]: !(atual[cliente.id] ?? (cliente.resultado?.estado === 'encontrado')) }))}
                    aoRepetir={() => aoRepetirCliente(cliente.id)}
                  />
                ))}
              </tbody>
            </table>
            <p className="aos-muted vc-rodape-tabela">Mostrando de 1 até {clientes.length} de {clientes.length} registros</p>
          </div>
        )}

        {resultado && incluirGrupos && resultado.grupos && (
          <p className="vc-grupos"><strong>Grupos e permissões:</strong> não foi possível consultar. {resultado.grupos.motivo}</p>
        )}

        {resultado?.estado === 'acesso_necessario' && <AcessoAlternativo rotulo={rotulo} aoEnviar={aoCredencial} aoPular={aoPular} />}

        {resultado?.estado === 'nao_verificado' && !clientes.length && (
          <button type="button" className="aos-secondary vc-repetir" onClick={aoRepetir}><RefreshCw size={14} /> Tentar novamente</button>
        )}
      </div>
    </li>
  );
}

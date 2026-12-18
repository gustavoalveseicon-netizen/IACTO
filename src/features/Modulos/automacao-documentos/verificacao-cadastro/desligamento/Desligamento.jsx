import { useState } from 'react';
import { ArrowLeft, Ban, Search, ShieldAlert } from 'lucide-react';
import { ambientes as AMBIENTES } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import ExecucaoVerificacao from '../components/ExecucaoVerificacao.jsx';
import useConsultas from '../hooks/useConsultas.js';
import { formatarCpf, normalizarNome, resumirCriterio, validarCriterio } from '../lib/validacao.js';
import { bloqueadosDe } from '../lib/acessos.js';

const rotuloDe = (chave) => AMBIENTES.find((item) => item.key === chave)?.label || chave;

// Revisão de cada ambiente antes de uma eventual ação. Sem API de desativação confirmada, nada é executável.
function situacaoNoAmbiente(resultado) {
  if (resultado?.estado === 'encontrado') {
    const clientes = [...new Set((resultado.correspondencias || []).map((pessoa) => pessoa.cliente))].join(', ');
    return { tom: 'erro', selo: 'Não executável', texto: `Conta encontrada em ${clientes || 'cliente não identificado'} · API de desativação ainda não confirmada neste ambiente.` };
  }
  if (resultado?.estado === 'nao_encontrado') return { tom: 'neutro', selo: 'Sem ação', texto: 'Conta não localizada pela consulta autorizada.' };
  return { tom: 'aviso', selo: 'Revisar', texto: 'Ambiente não verificado; nenhuma conclusão sobre a conta.' };
}

// Fluxo administrativo em etapas. As etapas 1 a 3 são reais (somente leitura); a execução (etapa 4) está bloqueada.
export default function Desligamento({ session, credenciais, acessos, aoSair, onExpirou }) {
  const consultas = useConsultas({ session, credenciais, onExpirou });
  const [etapa, setEtapa] = useState(1);
  const [cpf, setCpf] = useState('');
  const [selecionados, setSelecionados] = useState(() => new Set(AMBIENTES.map((item) => item.key)));
  const [pesquisados, setPesquisados] = useState([]);
  const [cpfBusca, setCpfBusca] = useState('');
  const [nomeDigitado, setNomeDigitado] = useState('');
  const [nomeConferido, setNomeConferido] = useState(false);
  const validacao = validarCriterio({ tipo: 'cpf', valor: cpf });

  const resultados = Object.fromEntries(pesquisados.map((chave) => [chave, consultas.resultadoDe(chave)]));
  const terminou = pesquisados.length > 0 && pesquisados.every((chave) => consultas.estado[chave]?.fase === 'concluido');
  const pessoas = pesquisados.flatMap((chave) => resultados[chave]?.estado === 'encontrado' ? resultados[chave].correspondencias : []);
  const nomes = [...new Map(pessoas.map((pessoa) => [normalizarNome(pessoa.nome), pessoa.nome])).values()];
  const resumo = resumirCriterio('cpf', cpfBusca);

  function pesquisar(event) {
    event.preventDefault();
    if (!validacao.ok || !selecionados.size) return;
    const ambientes = AMBIENTES.filter((item) => selecionados.has(item.key)).map((item) => item.key);
    setCpfBusca(validacao.valor);
    setPesquisados(ambientes);
    setNomeDigitado('');
    setNomeConferido(false);
    consultas.iniciar(ambientes, { tipo: 'cpf', valor: validacao.valor }, { incluirEstruturas: true }, bloqueadosDe(acessos));
    setEtapa(1.5);
  }

  function reiniciar() {
    consultas.limpar();
    setCpf('');
    setCpfBusca('');
    setPesquisados([]);
    setNomeDigitado('');
    setNomeConferido(false);
    setEtapa(1);
  }

  const nomeConfere = nomes.length === 1 && normalizarNome(nomeDigitado) === normalizarNome(nomes[0]);

  return (
    <div className="vc-desligamento">
      <div className="aos-warning" role="note">
        <ShieldAlert size={16} aria-hidden="true" />
        <span>A desativação de contas e a revogação de acessos <strong>não estão disponíveis</strong>: nenhuma API de desativação foi confirmada nos ambientes ACTO. Este fluxo localiza as contas e confere a identidade, mas não altera nada.</span>
      </div>

      {etapa === 1 && (
        <form className="aos-box vc-form" onSubmit={pesquisar} noValidate>
          <span className="eyebrow">ADMINISTRAÇÃO · ETAPA 1 DE 4</span>
          <h2>Qual é o CPF da pessoa?</h2>
          <p className="aos-muted">Pesquise as contas vinculadas a este CPF nos ambientes selecionados. A busca é somente leitura: não desativa nem remove nada.</p>
          <label className="vc-campo">CPF da pessoa
            <input value={cpf} onChange={(event) => setCpf(formatarCpf(event.target.value))} placeholder="000.000.000-00" inputMode="numeric" autoComplete="off" spellCheck="false" maxLength={14} />
          </label>
          <p className="vc-erro-campo" role={cpf && !validacao.ok && cpf.length >= 14 ? 'alert' : undefined}>{cpf && !validacao.ok && cpf.length >= 14 ? validacao.erro : ''}</p>
          <fieldset className="vc-incluir">
            <legend>Ambientes a pesquisar</legend>
            {AMBIENTES.map((item) => (
              <label key={item.key}>
                <input type="checkbox" checked={selecionados.has(item.key)} onChange={() => setSelecionados((atual) => { const novo = new Set(atual); if (novo.has(item.key)) novo.delete(item.key); else novo.add(item.key); return novo; })} />
                {item.label}
              </label>
            ))}
            <p className="aos-muted">Por segurança, mantenha todos selecionados para localizar todas as contas antes de prosseguir.</p>
          </fieldset>
          <div className="vc-acoes">
            <button type="submit" className="aos-primary" disabled={!validacao.ok || !selecionados.size}><Search size={15} /> Pesquisar contas</button>
            <button type="button" className="aos-secondary" onClick={aoSair}><Ban size={15} /> Cancelar</button>
          </div>
        </form>
      )}

      {etapa === 1.5 && (
        <>
          <ExecucaoVerificacao
            resumo={resumo} ambientes={pesquisados} estado={consultas.estado} tipo={consultas.tipo} resultadoDe={consultas.resultadoDe} opcoes={{ incluirEstruturas: true }}
            aoCancelar={consultas.cancelarPendentes} aoRepetir={consultas.repetir} aoRepetirCliente={(ambiente, clienteId) => consultas.repetir([ambiente], clienteId)}
            aoCredencial={consultas.comCredencial} aoPular={consultas.pular} aoNova={reiniciar}
          />
          {terminou && (
            <div className="vc-acoes">
              <button type="button" className="aos-primary" disabled={!pessoas.length} onClick={() => setEtapa(2)}>Continuar para conferir o nome</button>
              {!pessoas.length && <span className="aos-muted">Nenhuma conta foi encontrada; não há o que conferir.</span>}
            </div>
          )}
        </>
      )}

      {etapa === 2 && (
        <section className="aos-box vc-form" aria-labelledby="vc-nome-titulo">
          <span className="eyebrow">ADMINISTRAÇÃO · ETAPA 2 DE 4</span>
          <p className="vc-criterio">{resumo}</p>
          <h2 id="vc-nome-titulo">Confirme o nome da pessoa</h2>
          {nomes.length === 1 ? (
            <>
              <p className="aos-muted">Confira o nome retornado e digite-o para confirmar que selecionou a conta correta.</p>
              <p className="vc-nome-localizado">Nome localizado: <strong>{nomes[0]}</strong></p>
              <label className="vc-campo">Digite o nome completo exatamente como aparece
                <input value={nomeDigitado} onChange={(event) => { setNomeDigitado(event.target.value); setNomeConferido(false); }} autoComplete="off" spellCheck="false" onPaste={(event) => event.preventDefault()} />
              </label>
              <p className="aos-muted">Letras maiúsculas e acentos não são diferenciados. Colar o texto não é permitido de propósito.</p>
              {nomeConferido && !nomeConfere && <div className="aos-error" role="alert">O nome digitado não corresponde ao nome localizado.</div>}
            </>
          ) : (
            <div className="aos-error" role="alert">
              Os ambientes retornaram nomes diferentes para este CPF ({nomes.join(' · ')}). Pare e revise: não escolha uma conta apenas pelo nome.
            </div>
          )}
          <div className="vc-acoes">
            <button type="button" className="aos-secondary" onClick={() => setEtapa(1.5)}><ArrowLeft size={15} /> Voltar</button>
            <button type="button" className="aos-primary" disabled={nomes.length !== 1 || !nomeDigitado.trim()} onClick={() => { setNomeConferido(true); if (nomeConfere) setEtapa(3); }}>Confirmar identidade</button>
          </div>
        </section>
      )}

      {etapa === 3 && (
        <section className="aos-box vc-form" aria-labelledby="vc-rev-titulo">
          <span className="eyebrow">ADMINISTRAÇÃO · ETAPA 3 DE 4</span>
          <p className="vc-criterio">{resumo}</p>
          <h2 id="vc-rev-titulo">Confira onde o acesso seria encerrado</h2>
          <p className="aos-muted">Todos os ambientes pesquisados são exibidos antes de qualquer ação. Nenhuma alteração é feita nesta tela.</p>
          <ul className="vc-revisao">
            {pesquisados.map((chave) => {
              const situacao = situacaoNoAmbiente(resultados[chave]);
              return (
                <li key={chave} className={`vc-revisao-item vc-revisao-item--${situacao.tom}`}>
                  <div><strong>{rotuloDe(chave)}</strong><small>{situacao.texto}</small></div>
                  <span className={`vc-estado vc-estado--${situacao.tom}`}>{situacao.selo}</span>
                </li>
              );
            })}
          </ul>
          <div className="aos-warning" role="status">A desativação e a revogação de sessões não puderam ser executadas porque a API correspondente ainda não foi confirmada em nenhum ambiente. As contas encontradas continuam ativas e pendentes de tratamento pelo meio oficial.</div>
          <div className="vc-acoes">
            <button type="button" className="aos-secondary" onClick={() => setEtapa(2)}><ArrowLeft size={15} /> Voltar e revisar</button>
            <button type="button" className="aos-primary" disabled title="Desativação indisponível: nenhuma API confirmada">Desativar e revogar (indisponível)</button>
            <button type="button" className="aos-secondary" onClick={aoSair}>Concluir revisão</button>
          </div>
        </section>
      )}
    </div>
  );
}

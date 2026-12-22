import { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Loader2, Paperclip, Send, X } from 'lucide-react';
import { EXTENSOES_ANEXO, LIMITES, PRIORIDADES_RELATO, TIPOS_RELATO, formatarTamanho, linhasContexto, motivoRecusaAnexo, validarFormulario } from '../lib/relatos.js';
import { ambientes } from '../../../../../shared/api/acompanhamentoService.js';
import { enviarRelato, lerArquivoComoDataUrl } from '../services/relatosService.js';
import '../styles/reportar-problema.css';

const ACEITAR = EXTENSOES_ANEXO.map((ext) => `.${ext}`).join(',');

function navegadorAtual() {
  return { url: window.location.href, viewport: `${window.innerWidth}x${window.innerHeight}`, userAgent: navigator.userAgent };
}

function rotuloAmbiente(ambiente) {
  const chave = typeof ambiente === 'object' ? ambiente?.key : ambiente;
  return ambientes.find((item) => item.key === chave)?.label || chave;
}

export default function PainelReportar({ sessao, cliente, contexto, onFechar, onExpirou }) {
  const [tipo, setTipo] = useState('problema');
  const [prioridade, setPrioridade] = useState('media');
  const [descricao, setDescricao] = useState('');
  const [anexos, setAnexos] = useState([]);
  const [avisoAnexos, setAvisoAnexos] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState(null);
  const [enviado, setEnviado] = useState(null);
  const [aberturaEm, setAberturaEm] = useState(() => new Date());
  const [viewport, setViewport] = useState(() => navegadorAtual().viewport);
  const montado = useRef(true);
  const controlador = useRef(null);
  const trava = useRef(false);
  const entradaArquivo = useRef(null);
  const confirmacao = useRef(null);
  const proximoId = useRef(0);

  useEffect(() => {
    montado.current = true;
    return () => { montado.current = false; controlador.current?.abort(); };
  }, []);
  useEffect(() => { if (enviado) confirmacao.current?.focus(); }, [enviado]);

  const linhas = useMemo(() => linhasContexto({
    contexto, cliente, viewport, agora: aberturaEm,
    usuario: sessao?.usuario, ambiente: rotuloAmbiente(sessao?.ambiente),
  }), [contexto, cliente, viewport, aberturaEm, sessao]);

  const totalBytes = anexos.reduce((soma, item) => soma + item.tamanho, 0);
  const restantes = LIMITES.descricao - descricao.length;

  async function escolherArquivos(evento) {
    const arquivos = [...evento.target.files];
    evento.target.value = '';
    const aceitos = [];
    const recusados = [];
    for (const arquivo of arquivos) {
      const motivo = motivoRecusaAnexo(arquivo, [...anexos, ...aceitos.map((item) => ({ tamanho: item.size }))]);
      if (motivo) recusados.push(`${arquivo.name} (${motivo})`);
      else aceitos.push(arquivo);
    }
    const lidos = [];
    for (const arquivo of aceitos) {
      try {
        lidos.push({ id: ++proximoId.current, nome: arquivo.name, tamanho: arquivo.size, dados: await lerArquivoComoDataUrl(arquivo) });
      } catch {
        recusados.push(`${arquivo.name} (falha ao ler)`);
      }
    }
    if (!montado.current) return;
    setAnexos((atuais) => [...atuais, ...lidos]);
    setAvisoAnexos(recusados.length ? `Não anexado: ${recusados.join('; ')}.` : '');
  }

  async function enviar(evento) {
    evento.preventDefault();
    if (trava.current) return;
    const problema = validarFormulario({ descricao, tipo });
    if (problema) { setErro({ mensagem: problema, validacao: true }); return; }
    trava.current = true;
    controlador.current = new AbortController();
    setEnviando(true);
    setErro(null);
    const navegador = navegadorAtual();
    try {
      const resposta = await enviarRelato(sessao, {
        tipo, prioridade, descricao: descricao.trim(), contexto, cliente, anexos, navegador,
      }, { signal: controlador.current.signal });
      if (!montado.current) return;
      setEnviado({ id: resposta?.id, ocultados: Number(resposta?.ocultados) || 0 });
    } catch (falha) {
      if (!montado.current || falha?.name === 'AbortError') return;
      if (falha?.status === 401) {
        setErro({ mensagem: 'Sua sessão expirou. Entre novamente no módulo para enviar o relato; o texto digitado foi mantido enquanto este painel estiver aberto.', expirada: true });
        onExpirou?.();
      } else {
        setErro({ mensagem: falha?.message || 'Não foi possível enviar o relato.' });
      }
    } finally {
      trava.current = false;
      if (montado.current) setEnviando(false);
    }
  }

  function novoRelato() {
    setTipo('problema'); setPrioridade('media'); setDescricao(''); setAnexos([]); setAvisoAnexos(''); setErro(null); setEnviado(null);
    setAberturaEm(new Date());
    setViewport(navegadorAtual().viewport);
  }

  if (enviado) {
    return (
      <div className="io-rel">
        <section className="io-rel-ok" aria-labelledby="io-rel-ok-titulo">
          <CheckCircle2 size={26} color="#1f6b3a" aria-hidden="true" />
          <h3 id="io-rel-ok-titulo" ref={confirmacao} tabIndex={-1}>Relato registrado</h3>
          <p>Seu chamado foi aberto com o número:</p>
          <strong className="io-rel-id">{enviado.id || '—'}</strong>
          {enviado.ocultados > 0 && (
            <p className="io-rel-nota">{enviado.ocultados === 1 ? '1 trecho com dado pessoal ou segredo foi ocultado' : `${enviado.ocultados} trechos com dados pessoais ou segredos foram ocultados`} automaticamente antes de gravar.</p>
          )}
          <div className="io-rel-acoes">
            <button type="button" className="io-rel-botao io-rel-botao--sec" onClick={novoRelato}>Fazer outro relato</button>
            <button type="button" className="io-rel-botao" onClick={onFechar}>Fechar</button>
          </div>
        </section>
      </div>
    );
  }

  return (
    <form className="io-rel" onSubmit={enviar} noValidate>
      <p className="io-rel-intro">Reporte um problema ou uma melhoria. As informações da tela abaixo seguem junto com o relato.</p>

      <section className="io-rel-contexto" aria-labelledby="io-rel-contexto-titulo">
        <h3 id="io-rel-contexto-titulo">Contexto enviado automaticamente</h3>
        <dl>
          {linhas.map(({ rotulo, valor }) => (
            <div key={rotulo}><dt>{rotulo}</dt><dd>{valor}</dd></div>
          ))}
        </dl>
      </section>

      <div className="io-rel-campo">
        <label htmlFor="io-rel-tipo">Tipo de relato</label>
        <select id="io-rel-tipo" value={tipo} disabled={enviando} onChange={(evento) => setTipo(evento.target.value)}>
          {TIPOS_RELATO.map(item => <option key={item} value={item}>{item === 'problema' ? 'Problema' : 'Melhoria'}</option>)}
        </select>
      </div>
      <div className="io-rel-campo">
        <label htmlFor="io-rel-prioridade">Prioridade</label>
        <select id="io-rel-prioridade" value={prioridade} disabled={enviando} onChange={(evento) => setPrioridade(evento.target.value)}>
          {PRIORIDADES_RELATO.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}
        </select>
      </div>
      <div className="io-rel-campo">
        <label htmlFor="io-rel-descricao">{tipo === 'problema' ? 'Descreva o problema' : 'Descreva a melhoria'}</label>
        <textarea id="io-rel-descricao" value={descricao} maxLength={LIMITES.descricao} disabled={enviando} required
          aria-describedby="io-rel-contador" placeholder={tipo === 'problema' ? 'O que você estava fazendo e o que aconteceu?' : 'Conte o que poderia ser melhorado e como.'}
          onChange={(evento) => setDescricao(evento.target.value)} />
        <span id="io-rel-contador" className="io-rel-contador" data-perto={restantes <= 200 ? '' : undefined}>
          {descricao.length}/{LIMITES.descricao} caracteres
        </span>
      </div>

      <div className="io-rel-anexos">
        <span className="io-rel-anexos-titulo">Anexos <span className="io-rel-opcional">(opcional)</span></span>
        <input ref={entradaArquivo} type="file" multiple accept={ACEITAR} hidden tabIndex={-1} onChange={escolherArquivos} />
        <button type="button" className="io-rel-anexar" disabled={enviando || anexos.length >= LIMITES.anexosQtd}
          onClick={() => entradaArquivo.current?.click()}>
          <Paperclip size={15} aria-hidden="true" /> Anexar arquivos
        </button>
        {anexos.length > 0 && (
          <ul className="io-rel-arquivos" aria-label="Arquivos anexados">
            {anexos.map((anexo) => (
              <li key={anexo.id}>
                <span className="io-rel-arquivo-nome" title={anexo.nome}>{anexo.nome}</span>
                <span className="io-rel-arquivo-tamanho">{formatarTamanho(anexo.tamanho)}</span>
                <button type="button" className="io-rel-remover" aria-label={`Remover anexo ${anexo.nome}`} disabled={enviando}
                  onClick={() => setAnexos((atuais) => atuais.filter((item) => item.id !== anexo.id))}>
                  <X size={15} aria-hidden="true" />
                </button>
              </li>
            ))}
          </ul>
        )}
        <span className="io-rel-nota">
          {anexos.length ? `${anexos.length} de ${LIMITES.anexosQtd} arquivos · ${formatarTamanho(totalBytes)} de ${formatarTamanho(LIMITES.anexosTotalBytes)}. ` : ''}
          Até {LIMITES.anexosQtd} arquivos de {formatarTamanho(LIMITES.anexoBytes)} ({EXTENSOES_ANEXO.join(', ')}).
        </span>
        <div role="status" aria-live="polite">{avisoAnexos && <p className="io-rel-aviso">{avisoAnexos}</p>}</div>
      </div>

      <p className="io-rel-nota">CPF, CNPJ, e-mail, telefone, senhas e tokens que aparecerem na descrição são ocultados automaticamente. Anexos não são filtrados: confira se não contêm dados de clientes.</p>

      {erro && <p className="io-rel-erro" role="alert">{erro.mensagem}</p>}

      <div className="io-rel-acoes">
        <button type="button" className="io-rel-botao io-rel-botao--sec" onClick={onFechar}>Cancelar</button>
        <button type="submit" className="io-rel-botao" disabled={enviando} aria-busy={enviando}>
          {enviando ? <Loader2 size={15} className="io-rel-giro" aria-hidden="true" /> : <Send size={15} aria-hidden="true" />}
          {enviando ? 'Enviando…' : erro && !erro.expirada && !erro.validacao ? 'Tentar novamente' : 'Enviar para análise'}
        </button>
      </div>
    </form>
  );
}

import { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Paperclip, Send, X } from 'lucide-react';
import { EXTENSOES_ANEXO, LIMITES, PRIORIDADES_RELATO, TIPOS_RELATO, formatarTamanho, motivoRecusaAnexo, validarFormulario } from '../Modulos/automacao-documentos/inteligencia-organizacional/lib/relatos.js';
import { lerArquivoComoDataUrl } from '../Modulos/automacao-documentos/inteligencia-organizacional/services/relatosService.js';
import { enviarRelato } from './api.js';
import './reportar-problema.css';

export default function ReportarProblema({ usuario, modulo, capturaInicial, erroCaptura, onFechar }) {
  const dialogo = useRef(null);
  const controlador = useRef(null);
  const ativo = useRef(true);
  const bloqueio = useRef(false);
  const [captura, setCaptura] = useState(capturaInicial);
  const [tipo, setTipo] = useState('problema');
  const [prioridade, setPrioridade] = useState('media');
  const [descricao, setDescricao] = useState('');
  const [anexos, setAnexos] = useState([]), [aviso, setAviso] = useState(erroCaptura || '');
  const [erro, setErro] = useState(''), [enviando, setEnviando] = useState(false), [lendo, setLendo] = useState(false);
  const [numero, setNumero] = useState('');

  useEffect(() => {
    ativo.current = true;
    dialogo.current?.showModal();
    return () => { ativo.current = false; controlador.current?.abort(); };
  }, []);

  async function anexar(evento) {
    const arquivos = [...evento.target.files];
    evento.target.value = '';
    if (!arquivos.length || lendo) return;
    setLendo(true);
    const aceitos = [], rejeitados = [];
    for (const arquivo of arquivos) {
      const motivo = motivoRecusaAnexo(arquivo, [...anexos, ...aceitos]);
      if (motivo) { rejeitados.push(`${arquivo.name}: ${motivo}`); continue; }
      try {
        aceitos.push({ nome: arquivo.name, tamanho: arquivo.size, dados: await lerArquivoComoDataUrl(arquivo) });
      } catch {
        rejeitados.push(`${arquivo.name}: falha ao ler o arquivo`);
      }
    }
    if (!ativo.current) return;
    setAnexos(atuais => [...atuais, ...aceitos]);
    setAviso(rejeitados.length ? `Não anexado: ${rejeitados.join('; ')}.` : '');
    setLendo(false);
  }

  async function enviar(evento) {
    evento.preventDefault();
    if (bloqueio.current || lendo) return;
    const problema = validarFormulario({ descricao, tipo });
    if (problema) { setErro(problema); return; }
    bloqueio.current = true;
    controlador.current = new AbortController();
    setEnviando(true); setErro('');
    try {
      const resposta = await enviarRelato({ usuarioId: usuario.id, modulo, tipo, prioridade, descricao, captura, anexos }, controlador.current.signal);
      if (ativo.current) setNumero(resposta.id);
    } catch (falha) {
      if (ativo.current && falha.name !== 'AbortError') setErro(`${falha.message || 'Não foi possível registrar o relato.'}${falha.status ? '' : ' Confira a Administração antes de tentar novamente: o registro pode ter ocorrido.'}`);
    } finally {
      bloqueio.current = false;
      if (ativo.current) setEnviando(false);
    }
  }

  return <dialog ref={dialogo} className="rp-dialogo" aria-labelledby="rp-titulo" onClose={onFechar} onCancel={evento => { if (enviando) evento.preventDefault(); }}>
    <header className="rp-cabeca"><div><h2 id="rp-titulo">Reportar problema ou melhoria</h2><p>Ambiente de teste local</p></div>
      <button type="button" className="rp-fechar" aria-label="Fechar" disabled={enviando} onClick={onFechar}><X size={18} /></button>
    </header>
    {numero ? <section className="rp-sucesso" role="status"><CheckCircle2 size={28} /><h3>Relato registrado</h3>
      <p>Chamado <strong>{numero}</strong> disponível na Administração deste servidor.</p>
      <p>Nenhum e-mail foi enviado. O relato será apagado quando o servidor reiniciar.</p>
      <button type="button" className="rp-botao rp-botao--primario" onClick={onFechar}>Fechar</button>
    </section> : <form className="rp-form" onSubmit={enviar} noValidate>
      <div className="rp-contexto"><span>Módulo: <strong>{modulo}</strong></span><span>Usuário de teste: <strong>{usuario.nome}</strong></span></div>
      {captura ? <section className="rp-captura"><img src={captura} alt="Captura da tela no momento do relato" />
        <div><span>Captura automática da tela</span><button type="button" onClick={() => setCaptura(null)}>Remover captura</button></div>
      </section> : <p className="rp-nota">Nenhuma captura será enviada.</p>}
      <label className="rp-campo">Tipo de relato<select value={tipo} disabled={enviando} onChange={e => setTipo(e.target.value)}>{TIPOS_RELATO.map(item => <option key={item} value={item}>{item === 'problema' ? 'Problema' : 'Melhoria'}</option>)}</select></label>
      <label className="rp-campo">Prioridade<select value={prioridade} disabled={enviando} onChange={e => setPrioridade(e.target.value)}>{PRIORIDADES_RELATO.map(([valor, rotulo]) => <option key={valor} value={valor}>{rotulo}</option>)}</select></label>
      <label className="rp-campo">{tipo === 'problema' ? 'Descreva o problema' : 'Descreva a melhoria'} *<textarea autoFocus value={descricao} maxLength={LIMITES.descricao} disabled={enviando} onChange={e => setDescricao(e.target.value)} placeholder={tipo === 'problema' ? 'O que você estava fazendo e o que aconteceu?' : 'Conte o que poderia ser melhorado e como.'} />
        <small>{descricao.length}/{LIMITES.descricao} caracteres</small></label>
      <div className="rp-anexos">
        <label className="rp-botao"><Paperclip size={15} /> {lendo ? 'Lendo arquivos…' : 'Anexar arquivos'}
          <input type="file" multiple accept={EXTENSOES_ANEXO.map(ext => `.${ext}`).join(',')} disabled={enviando || lendo || anexos.length >= LIMITES.anexosQtd} onChange={anexar} /></label>
        <p className="rp-nota">Até {LIMITES.anexosQtd} arquivos de {formatarTamanho(LIMITES.anexoBytes)} cada e {formatarTamanho(LIMITES.anexosTotalBytes)} no total.</p>
        {anexos.length > 0 && <ul>{anexos.map((anexo, indice) => <li key={`${anexo.nome}-${indice}`}><span>{anexo.nome} · {formatarTamanho(anexo.tamanho)}</span>
          <button type="button" disabled={enviando || lendo} aria-label={`Remover ${anexo.nome}`} onClick={() => setAnexos(atuais => atuais.filter((_, i) => i !== indice))}><X size={15} /></button></li>)}</ul>}
      </div>
      <p className="rp-nota rp-privacidade">Confira a captura e os anexos: eles não são filtrados e podem conter dados sensíveis. Os relatos ficam somente na memória deste servidor local e não enviam e-mail.</p>
      {aviso && <p className="rp-alerta" role="status">{aviso}</p>}{erro && <p className="rp-erro" role="alert">{erro}</p>}
      <div className="rp-acoes"><button type="button" className="rp-botao" disabled={enviando} onClick={onFechar}>Cancelar</button>
        <button type="submit" className="rp-botao rp-botao--primario" disabled={enviando || lendo}><Send size={15} /> {enviando ? 'Registrando…' : 'Registrar relato'}</button></div>
    </form>}
  </dialog>;
}

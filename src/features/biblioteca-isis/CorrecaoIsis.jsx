import { useEffect, useRef, useState } from 'react';
import { requisitarBiblioteca, avisarMudanca } from './bibliotecaService.js';
import './biblioteca.css';

// "Ísis errou?": a correção vale direto e é aplicada no próximo QA deste fluxo.
export default function CorrecaoIsis({ sessao, achado, relatorio, aoFechar }) {
  const descartado = achado.isis?.veredito === 'descartado';
  const [correto, setCorreto] = useState(descartado ? 'e-erro' : 'nao-e-erro');
  const [explicacao, setExplicacao] = useState(''), [estado, setEstado] = useState(''), [erro, setErro] = useState('');
  const campo = useRef(null);
  useEffect(() => { campo.current?.focus(); }, []);
  const mensagem = achado.original || achado.mensagem.split(/ — (?:Ísis|Não verificado)/)[0];

  async function salvar(evento) {
    evento.preventDefault();
    setEstado('salvando'); setErro('');
    try {
      await requisitarBiblioteca(sessao, '/correcoes', { corpo: { codFluxo: Number(relatorio.svc.codFluxo),
        servico: relatorio.svc.nome, tipo: achado.tipo, mensagem, correto, explicacao } });
      setEstado('salvo');
      avisarMudanca();
    } catch (e) { setErro(e.message); setEstado(''); }
  }

  return <div className="biblioteca-fundo" onKeyDown={e => { if (e.key === 'Escape') aoFechar(); }}>
    <form className="biblioteca-correcao" role="dialog" aria-modal="true" aria-labelledby="correcao-titulo" onSubmit={salvar}>
      <h3 id="correcao-titulo">Corrigir a Ísis</h3>
      <p>{mensagem}</p>
      <p><small>Ela {descartado ? 'descartou' : achado.isis?.veredito === 'verificar' ? 'pediu verificação' : 'confirmou'}: {achado.isis?.motivo}</small></p>
      {estado === 'salvo' ? <p role="status">Correção salva na biblioteca. Ela vale a partir do próximo QA (use Reauditar).</p> : <>
        <label className="biblioteca-opcao"><input type="radio" name="correto" checked={correto === 'nao-e-erro'} onChange={() => setCorreto('nao-e-erro')} /> Não é um problema</label>
        <label className="biblioteca-opcao"><input type="radio" name="correto" checked={correto === 'e-erro'} onChange={() => setCorreto('e-erro')} /> É um problema</label>
        <label>Por quê?
          <textarea ref={campo} required value={explicacao} maxLength={600} rows={3} onChange={e => setExplicacao(e.target.value)} />
        </label>
        {erro && <p className="qa-erro" role="alert">{erro}</p>}
      </>}
      <div>
        <button type="button" onClick={aoFechar}>{estado === 'salvo' ? 'Fechar' : 'Cancelar'}</button>
        {estado !== 'salvo' && <button type="submit" disabled={estado === 'salvando' || !explicacao.trim()}>Salvar correção</button>}
      </div>
    </form>
  </div>;
}

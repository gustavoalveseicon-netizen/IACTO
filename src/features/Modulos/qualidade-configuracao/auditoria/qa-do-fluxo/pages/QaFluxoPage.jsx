import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, ShieldCheck } from 'lucide-react';
import AcessoActo from '../../../../solicitacoes/acoes-em-lote/components/AcessoActo.jsx';
import '../../../../solicitacoes/acoes-em-lote/styles/acoes-lote.css';
import AcessoIsis from '../isis/AcessoIsis.jsx';
import RevisaoIsis from '../isis/RevisaoIsis.jsx';
import QaOriginal from '../components/QaOriginal.jsx';
import BibliotecaIsis from '../../../../../biblioteca-isis/BibliotecaIsis.jsx';
import { requisitarQa } from '../services/qaService.js';
import '../styles/qa.css';

export default function QaFluxoPage({ onBack }) {
  const [sessao, setSessao] = useState(null), [conexao, setConexao] = useState(null), [erro, setErro] = useState('');
  const [verificando, setVerificando] = useState(false), [modelo, setModelo] = useState('');
  const conectar = useCallback(dados => setConexao(dados), []);
  useEffect(() => {
    if (!sessao) return;
    const ctrl = new AbortController();
    setVerificando(true); setErro('');
    requisitarQa(sessao, '/isis/status', { signal: ctrl.signal }).then(d => {
      if (!ctrl.signal.aborted) setConexao(d.conectado ? d : null);
    }).catch(e => { if (!ctrl.signal.aborted) setErro(e.message); })
      .finally(() => { if (!ctrl.signal.aborted) setVerificando(false); });
    return () => ctrl.abort();
  }, [sessao]);
  async function desconectar() {
    try { await requisitarQa(sessao, '/isis/sair', { metodo: 'POST' }); setConexao(null); }
    catch (e) { setErro(e.message); }
  }
  return <div className="qa-fluxo">
    <div className="qa-barra"><button onClick={onBack}><ArrowLeft size={16} /> Voltar para Auditoria</button>
      {sessao && <button onClick={() => { setSessao(null); setConexao(null); setErro(''); }}>Trocar conta / cliente ACTO</button>}
      {conexao && <button onClick={desconectar}>Desconectar Ísis</button>}</div>
    <header className="qa-hero"><div><span className="eyebrow">QUALIDADE &amp; CONFIGURAÇÃO · AUDITORIA</span>
      <h1><ShieldCheck size={30} /> QA do fluxo <span>+ Ísis QA</span></h1>
      <p>A configuração completa, o caminho dos dados e a evidência por trás de cada diagnóstico.</p>
      {sessao && <p>{sessao.cliente.nome || sessao.cliente.chave} · {sessao.usuario} · {conexao ? `Ísis conectada: ${conexao.login}` : 'Ísis não conectada (opcional)'}</p>}
    </div></header>
    {erro && <p className="qa-erro" role="alert">{erro}</p>}
    {!sessao ? <AcessoActo onPronto={setSessao} descricao="Entre no ACTO e selecione o cliente. Para a Ísis revisar o resultado, conecte-a antes de rodar o QA. A análise é somente leitura." /> : <>
      {verificando ? <p role="status">Verificando conexão da Ísis…</p> :
        !conexao ? <AcessoIsis sessao={sessao} aoConectar={conectar} /> :
          <RevisaoIsis sessao={sessao} login={conexao.login} modelo={modelo} aoEscolher={setModelo} />}
      <BibliotecaIsis sessao={sessao} />
      <QaOriginal sessao={sessao} conexao={conexao} modelo={modelo} />
    </>}
  </div>;
}

import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { requisitarAviso } from '../../features/aviso-previo/api.js';
import EntradaLogin from './entrada/EntradaLogin.jsx';
import LoginManual from './manual/LoginManual.jsx';
import AtualizacaoLogin from './atualizacao/AtualizacaoLogin.jsx';

export default function TelaLogin() {
  const [manual, setManual] = useState(false);
  const [manutencao, setManutencao] = useState(null), [dispensado, setDispensado] = useState(null);
  const [erro, setErro] = useState(''), [erroFechado, setErroFechado] = useState(false);
  useEffect(() => {
    // Atualiza o aviso visual sem bloquear o login se a consulta falhar.
    let ativo = true, timer;
    const controller = new AbortController();
    async function consultar() {
      try {
        const estado = await requisitarAviso('estado', { signal: controller.signal });
        if (ativo) {
          setManutencao(estado.manutencao ? `${estado.instancia}:${estado.manutencao.id}` : null);
          setErro(''); setErroFechado(false);
        }
      } catch (e) {
        if (ativo && !controller.signal.aborted) setErro(`Não foi possível verificar o aviso de atualização: ${e.message}`);
      } finally {
        if (ativo) timer = setTimeout(consultar, 10000);
      }
    }
    consultar();
    return () => { ativo = false; clearTimeout(timer); controller.abort(); };
  }, []);
  // Continuar dispensa apenas esta ativação; outra ativação recebe um novo identificador.
  if (manutencao && manutencao !== dispensado) {
    return <AtualizacaoLogin continuar={() => setDispensado(manutencao)} erro={erro} />;
  }
  return <>
    {manual ? <LoginManual voltar={() => setManual(false)} /> : <EntradaLogin abrirManual={() => setManual(true)} />}
    {erro && !erroFechado && <div className="atualizacao-login-status" role="status">{erro}
      <button type="button" onClick={() => setErroFechado(true)} aria-label="Fechar mensagem"><X size={17} /></button>
    </div>}
  </>;
}

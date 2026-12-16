import { useId, useState } from 'react';
import { ChevronRight, RefreshCw } from 'lucide-react';
import { ambientes as AMBIENTES } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import { resumirAcessos } from '../lib/acessos.js';

const ROTULOS = {
  ok: { texto: 'Acesso confirmado', tom: 'ok' },
  acesso_necessario: { texto: 'Acesso necessário', tom: 'erro' },
  indisponivel: { texto: 'Ambiente indisponível', tom: 'aviso' },
  verificando: { texto: 'Entrando…', tom: 'carregando' },
};

// Resultado do login automático em todos os ambientes, com os clientes que a conta enxerga em cada um.
export default function PainelAcessos({ acessos, aoAtualizar }) {
  const [aberto, setAberto] = useState(false);
  const idLista = useId();
  const chaves = AMBIENTES.map((item) => item.key);
  const resumo = resumirAcessos(chaves, acessos);

  return (
    <section className="aos-box vc-acessos" aria-labelledby="vc-acessos-titulo">
      <div className="vc-acessos-topo">
        <div>
          <h2 id="vc-acessos-titulo">
            <button type="button" className="vc-recolher" aria-expanded={aberto} aria-controls={idLista} onClick={() => setAberto(!aberto)}>
              <ChevronRight size={18} className={`vc-cartao-seta${aberto ? ' vc-cartao-seta--aberta' : ''}`} aria-hidden="true" /> Acesso por ambiente
            </button>
          </h2>
          <p className="aos-muted" role="status">
            {resumo.verificando
              ? 'Entrando em todos os ambientes com a sua conta…'
              : `${resumo.ok} de ${chaves.length} ambientes acessados · ${resumo.clientes} cliente(s) disponíveis.`}
          </p>
        </div>
        <button type="button" className="aos-secondary" onClick={aoAtualizar} disabled={resumo.verificando > 0}><RefreshCw size={14} /> Entrar novamente</button>
      </div>
      <ul id={idLista} className="vc-acessos-lista" hidden={!aberto}>
        {AMBIENTES.map((item) => {
          const acesso = acessos[item.key];
          const rotulo = ROTULOS[acesso?.estado || 'verificando'];
          return (
            <li key={item.key} className={`vc-acesso-item vc-acesso-item--${rotulo.tom}`}>
              <div className="vc-acesso-cabeca">
                <strong>{item.label}</strong>
                <span className={`vc-estado vc-estado--${rotulo.tom}`}>{rotulo.texto}</span>
              </div>
              {acesso?.estado === 'ok' && (
                acesso.clientes.length
                  ? <ul className="vc-clientes-chips" aria-label={`Clientes de ${item.label}`}>{acesso.clientes.map((cliente) => <li key={cliente.id}>{cliente.nome}</li>)}</ul>
                  : <small>{acesso.motivo}</small>
              )}
              {acesso && acesso.estado !== 'ok' && <small>{acesso.motivo}</small>}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

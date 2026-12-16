import { useEffect, useRef, useState } from 'react';
import { Ban, RefreshCw, RotateCcw } from 'lucide-react';
import { ambientes as AMBIENTES } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import { resumirResultados } from '../lib/validacao.js';
import { montarResultadoFinal } from '../lib/resultadoFinal.js';
import CartaoAmbiente from './CartaoAmbiente.jsx';
import ResultadoFinal from './ResultadoFinal.jsx';
import PopupResultado from './PopupResultado.jsx';

const rotuloDe = (chave) => AMBIENTES.find((item) => item.key === chave)?.label || chave;
const hora = (iso) => new Date(iso).toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit', second: '2-digit' });

// Telas 04 e 06 · execução ao vivo e resumo. Cada ambiente atualiza quando responde.
// Ao terminar, o resultado aparece num popup e fica também no fim da página.
export default function ExecucaoVerificacao({ resumo, ambientes, estado, tipo, resultadoDe, opcoes, aoCancelar, aoRepetir, aoRepetirCliente, aoCredencial, aoPular, aoNova }) {
  const consultando = ambientes.filter((chave) => estado[chave]?.fase === 'consultando');
  const concluidos = ambientes.filter((chave) => estado[chave]?.fase === 'concluido');
  const resultados = Object.fromEntries(ambientes.map((chave) => [chave, resultadoDe(chave)]));
  const contagem = resumirResultados(ambientes, resultados);
  const aguardandoAcesso = ambientes.filter((chave) => resultados[chave]?.estado === 'acesso_necessario');
  const naoVerificados = ambientes.filter((chave) => resultados[chave]?.estado === 'nao_verificado');
  const terminou = !consultando.length && concluidos.length === ambientes.length;
  const ultima = concluidos.map((chave) => estado[chave].concluidoEm).filter(Boolean).sort().at(-1);

  const [popupAberto, setPopupAberto] = useState(false);
  const jaTerminou = useRef(false);
  const final = terminou ? montarResultadoFinal({ ambientes, estado, resultados, tipo, rotuloDe }) : null;

  // O popup abre uma vez a cada vez que a consulta passa de "em andamento" para "concluída" (inclui "tentar novamente").
  useEffect(() => {
    if (terminou && !jaTerminou.current) setPopupAberto(true);
    jaTerminou.current = terminou;
  }, [terminou]);

  function verNaPagina() {
    document.getElementById('vc-resultado-final')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  return (
    <section className="aos-box vc-execucao" aria-labelledby="vc-exec-titulo">
      <span className="eyebrow">{terminou ? `CONCLUÍDA${ultima ? ` · ${hora(ultima)}` : ''}` : 'CONSULTANDO AGORA'}</span>
      <p className="vc-criterio">{resumo}</p>
      <h2 id="vc-exec-titulo">{terminou ? 'Resumo da verificação' : 'Verificação em andamento'}</h2>
      <p className="aos-muted" role="status">
        {terminou
          ? 'Resultados recebidos ao vivo · esta consulta não foi salva e some ao sair da tela.'
          : `${concluidos.length} de ${ambientes.length} ambientes concluídos · as respostas aparecem sem esperar os demais.`}
      </p>

      <dl className="vc-indicadores" aria-label="Indicadores da verificação">
        {terminou ? (
          <>
            <div className="vc-indicador vc-indicador--ok"><dt>Cadastro encontrado</dt><dd>{contagem.encontrados}</dd></div>
            <div className="vc-indicador vc-indicador--neutro"><dt>Não encontrado</dt><dd>{contagem.naoEncontrados}</dd></div>
            {contagem.revisar > 0 && <div className="vc-indicador vc-indicador--aviso"><dt>Revisar</dt><dd>{contagem.revisar}</dd></div>}
            <div className="vc-indicador vc-indicador--erro"><dt>Não verificado</dt><dd>{contagem.naoVerificados}</dd></div>
          </>
        ) : (
          <>
            <div className="vc-indicador vc-indicador--ok"><dt>Concluídos</dt><dd>{concluidos.length}</dd></div>
            <div className="vc-indicador vc-indicador--carregando"><dt>Em andamento</dt><dd>{consultando.length}</dd></div>
            <div className="vc-indicador vc-indicador--erro"><dt>Aguardando acesso</dt><dd>{aguardandoAcesso.length}</dd></div>
          </>
        )}
      </dl>

      <ul className="vc-cartoes">
        {ambientes.map((chave) => (
          <CartaoAmbiente
            key={chave} rotulo={rotuloDe(chave)} dados={estado[chave]} resultado={resultados[chave]} tipo={tipo}
            mostrarEstruturas={opcoes.incluirEstruturas} incluirGrupos={opcoes.incluirGrupos}
            aoRepetir={() => aoRepetir([chave])} aoRepetirCliente={(clienteId) => aoRepetirCliente(chave, clienteId)}
            aoCredencial={(credencial) => aoCredencial(chave, credencial)} aoPular={() => aoPular(chave)}
          />
        ))}
      </ul>

      {final && (
        <section id="vc-resultado-final" className="vc-final-secao" aria-labelledby="vc-final-titulo">
          <h3 id="vc-final-titulo">Resultado final</h3>
          <ResultadoFinal resumo={resumo} resultado={final} />
        </section>
      )}

      <div className="vc-acoes">
        {consultando.length > 0 && <button type="button" className="aos-secondary" onClick={aoCancelar}><Ban size={15} /> Cancelar consultas pendentes</button>}
        {terminou && naoVerificados.length > 0 && <button type="button" className="aos-secondary" onClick={() => aoRepetir(naoVerificados)}><RefreshCw size={15} /> Tentar novamente os não verificados</button>}
        {terminou && <button type="button" className="aos-primary" onClick={aoNova}><RotateCcw size={15} /> Nova verificação</button>}
      </div>
      {popupAberto && final && <PopupResultado resumo={resumo} resultado={final} aoFechar={() => setPopupAberto(false)} aoVerNaPagina={verNaPagina} />}
    </section>
  );
}

import { useState } from 'react';
import { Activity, CircleAlert, Clock3, Eye, EyeOff, FlaskConical, ListChecks, Play, Save, ScrollText, SendHorizontal, UploadCloud } from 'lucide-react';
import { AvisoVisual, Campo, Indicador, Painel, Selo } from '../components/Blocos.jsx';
import { FALHAS_RECENTES } from '../dados/operacao.js';
import '../styles/operacao.css';

// Seção "Envio de logs de falhas": destino dos registros, indicadores e últimas falhas. Só visual.
export default function LogsFalhas() {
  const [formato, setFormato] = useState('json');
  const [mostrar, setMostrar] = useState(false);

  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--3">
        <Indicador icone={UploadCloud} rotulo="Pendentes de envio" valor="12" detalhe="na fila agora" tom="laranja" />
        <Indicador icone={SendHorizontal} rotulo="Enviados hoje" valor="1.284" detalhe="em 26 lotes" tom="verde" />
        <Indicador icone={CircleAlert} rotulo="Última falha de envio" valor="13:42" detalhe="Tempo esgotado no destino" tom="rosa" />
      </div>

      <div className="adm-grade adm-grade--2-1">
        <Painel titulo="Destino dos logs" descricao="Para onde os registros de falha são enviados." icone={ScrollText} acao={<Selo tom="ok"><span className="adm-pulso" />Envio ativo</Selo>}>
          <div className="adm-formulario">
            <Campo rotulo="URL do destino (HTTPS)" dica="Somente endereços seguros são aceitos.">
              <input type="url" defaultValue="https://logs.exemplo.com.br/v1/eventos" />
            </Campo>
            <div className="adm-linha-campos">
              <Campo rotulo="Cabeçalho de autorização">
                <input type="text" defaultValue="Authorization" />
              </Campo>
              <Campo rotulo="Valor do cabeçalho">
                <div className="adm-senha-linha">
                  <input type={mostrar ? 'text' : 'password'} defaultValue="Bearer exemplo-fixo-1234" autoComplete="off" />
                  <button type="button" className="adm-btn adm-btn--icone" onClick={() => setMostrar(!mostrar)} aria-label={mostrar ? 'Ocultar valor' : 'Mostrar valor'}>{mostrar ? <EyeOff size={16} /> : <Eye size={16} />}</button>
                </div>
              </Campo>
            </div>
            <div className="adm-campo">
              <span>Formato do envio</span>
              <div className="adm-filtros" role="group" aria-label="Formato do envio">
                {[['json', 'JSON'], ['ndjson', 'NDJSON']].map(([id, rotulo]) => (
                  <button key={id} type="button" className={`adm-filtro${formato === id ? ' adm-filtro--ativo' : ''}`} aria-pressed={formato === id} onClick={() => setFormato(id)}>{rotulo}</button>
                ))}
              </div>
              <small>{formato === 'json' ? 'Um único arquivo JSON com a lista de eventos do lote.' : 'Um evento JSON por linha, ideal para ferramentas de coleta.'}</small>
            </div>
            <div className="adm-linha-campos adm-linha-campos--3">
              <Campo rotulo="Eventos por lote">
                <input type="number" min="1" max="1000" defaultValue={50} />
              </Campo>
              <Campo rotulo="Intervalo de envio (segundos)">
                <input type="number" min="5" defaultValue={60} />
              </Campo>
              <Campo rotulo="Reenviar a partir de">
                <input type="datetime-local" defaultValue="2026-12-16T00:00" />
              </Campo>
            </div>
            <div className="adm-formulario-acoes adm-formulario-acoes--grade adm-formulario-acoes--rodape">
              <button type="button" className="adm-btn"><FlaskConical size={15} /> Testar destino</button>
              <button type="button" className="adm-btn"><Play size={15} /> Enviar pendentes agora</button>
              <button type="button" className="adm-btn"><ListChecks size={15} /> Ver últimas falhas</button>
              <button type="button" className="adm-btn adm-btn--primario"><Save size={15} /> Salvar destino</button>
            </div>
          </div>
        </Painel>

        <Painel titulo="Últimas falhas" descricao="Registros mais recentes recebidos." icone={Activity}>
          <ul className="adm-falhas">
            {FALHAS_RECENTES.map((falha) => (
              <li key={falha.id} className={`adm-falha adm-falha--${falha.tom}`}>
                <span className="adm-falha-ponto" aria-hidden="true" />
                <div>
                  <strong>{falha.titulo}</strong>
                  <small>{falha.origem}</small>
                  <span className="adm-falha-rodape">
                    <span className="adm-falha-hora"><Clock3 size={12} /> {falha.horario}</span>
                    <Selo tom={falha.tom}>{falha.nivel}</Selo>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        </Painel>
      </div>
      <AvisoVisual />
    </div>
  );
}

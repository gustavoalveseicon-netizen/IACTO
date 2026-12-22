import { useMemo, useState } from 'react';
import { ChevronDown, FileDown, FileJson, FileSpreadsheet, SlidersHorizontal, Table2 } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Selo, Vazio } from '../../components/blocos.jsx';
import JanelaConfigurarStatus from './JanelaConfigurarStatus.jsx';
import { INDEXADORES, LINHAS } from './dados.js';

const CHAVE_ORDEM = { cartas: (linha) => linha.carta?.codigo, catalogo: (linha) => linha.servico?.nome, fluxos: (linha) => linha.fluxo?.nome };
const Ausente = ({ children }) => <span className="aud-cat-ausente">{children}</span>;

// Janela "Cartas x Catálogo x Fluxo": só visual. O indexador e o filtro "Só ativos" reorganizam a tabela de exemplo.
export default function JanelaCartasCatalogo({ aoFechar }) {
  const [indexador, setIndexador] = useState('cartas');
  const [soAtivos, setSoAtivos] = useState(false);
  const [status, setStatus] = useState(false);

  const linhas = useMemo(() => {
    const chave = CHAVE_ORDEM[indexador];
    return LINHAS.filter((linha) => !soAtivos || linha.servico?.ativo !== false)
      .sort((a, b) => (chave(a) ? 0 : 1) - (chave(b) ? 0 : 1) || String(chave(a) || '').localeCompare(String(chave(b) || ''), 'pt-BR'));
  }, [indexador, soAtivos]);
  const contagem = useMemo(() => linhas.reduce((total, { status: item }) => ({ ...total, [item.rotulo]: { tom: item.tom, qtd: (total[item.rotulo]?.qtd || 0) + 1 } }), {}), [linhas]);

  return (
    <>
      <DialogoAud
        titulo="Cartas x Catálogo x Fluxo" subtitulo="Cliente ativo · dados de exemplo" icone={Table2} largura="xl" aoFechar={aoFechar}
        rodape={<>
          <BotaoDev acao="Baixar JSON"><FileJson size={15} /> Baixar JSON</BotaoDev>
          <BotaoDev acao="Baixar Excel (.xlsx)"><FileSpreadsheet size={15} /> Baixar Excel (.xlsx)</BotaoDev>
          <BotaoDev acao="Baixar PDF"><FileDown size={15} /> Baixar PDF</BotaoDev>
          <button type="button" className="aud-btn" onClick={aoFechar}>Fechar</button>
        </>}
      >
        <div className="aud-cat-janela">
          <div className="aud-cat-barra-ferramentas">
            <div className="aud-cat-indexador">
              <span id="aud-cat-indexar">Indexar por</span>
              <div className="aud-cat-segmentos" role="radiogroup" aria-labelledby="aud-cat-indexar">
                {INDEXADORES.map(({ id, rotulo }) => (
                  <button key={id} type="button" role="radio" aria-checked={indexador === id} className={indexador === id ? 'aud-cat-segmento aud-cat-segmento--ativo' : 'aud-cat-segmento'} onClick={() => setIndexador(id)}>{rotulo}</button>
                ))}
              </div>
            </div>
            <label className="aud-cat-opcao"><input type="checkbox" checked={soAtivos} onChange={(evento) => setSoAtivos(evento.target.checked)} /> Só ativos</label>
            <button type="button" className="aud-btn aud-cat-config" onClick={() => setStatus(true)}><SlidersHorizontal size={15} /> Configurar status</button>
          </div>

          <details className="aud-cat-explica">
            <summary><ChevronDown size={15} aria-hidden="true" /> Como ler este relatório</summary>
            <p>Cruza o <strong>cadastro de cartas de serviço</strong>, a <strong>configuração do catálogo</strong> e os <strong>fluxos</strong>, um contra o outro (full outer join). O <strong>indexador</strong> escolhe de onde a busca parte e quem ancora a linha: por <strong>cartas</strong>, cada carta puxa o serviço e o fluxo; por <strong>catálogo</strong>, cada serviço puxa a carta e o fluxo; por <strong>fluxos</strong>, cada fluxo puxa seus serviços e as cartas deles (o serviço usado por dois fluxos sai em ambos). Todo registro do cadastro indexado aparece pelo menos uma vez, mesmo sem par do outro lado, e o que sobra dos outros entra no fim — nenhum modo esconde dado, o que muda é a unidade da linha e a ordem. A coluna <strong>Observação</strong> traz só o que a auditoria consegue afirmar sozinha, precedido do <strong>status</strong> que você configurar (botão “Configurar status”); fica em branco no resto para você preencher o parecer na planilha.</p>
          </details>

          <div className="aud-cat-contagem" aria-label="Resumo por status">
            <span>{linhas.length} linhas</span>
            {Object.entries(contagem).map(([rotulo, { tom, qtd }]) => <Selo key={rotulo} tom={tom}>{rotulo} · {qtd}</Selo>)}
          </div>

          {linhas.length ? (
            <div className="aud-cat-tabela-rolagem">
              <table className="aud-cat-tabela">
                <thead><tr><th>Carta</th><th>Serviço</th><th>Fluxo</th><th>Observação</th></tr></thead>
                <tbody>
                  {linhas.map((linha) => (
                    <tr key={linha.id}>
                      <td>{linha.carta ? <><strong>{linha.carta.nome}</strong><small>{linha.carta.codigo}</small></> : <Ausente>Sem carta</Ausente>}</td>
                      <td>{linha.servico ? <><strong>{linha.servico.nome}</strong><small>{linha.servico.ativo ? 'Ativo' : 'Inativo'}</small></> : <Ausente>Sem serviço</Ausente>}</td>
                      <td>{linha.fluxo ? <strong>{linha.fluxo.nome}</strong> : <Ausente>Sem fluxo</Ausente>}</td>
                      <td><div className="aud-cat-obs"><Selo tom={linha.status.tom}>{linha.status.rotulo}</Selo>{linha.obs && <span>{linha.obs}</span>}</div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <Vazio icone={Table2} titulo="Nenhuma linha para mostrar">Desmarque “Só ativos” para ver todos os registros.</Vazio>}
        </div>
      </DialogoAud>
      {status && <JanelaConfigurarStatus aoFechar={() => setStatus(false)} />}
    </>
  );
}

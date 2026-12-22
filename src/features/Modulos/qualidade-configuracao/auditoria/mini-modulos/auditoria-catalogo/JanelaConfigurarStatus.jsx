import { GripVertical, SlidersHorizontal, Trash2 } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Selo } from '../../components/Blocos.jsx';
import { COLUNAS_REGRA, REGRAS_STATUS } from './dados.js';

// Janela "Configurar status — Cartas x Catálogo x Fluxo": regras de exemplo; nada é salvo.
export default function JanelaConfigurarStatus({ aoFechar }) {
  return (
    <DialogoAud
      titulo="Configurar status — Cartas x Catálogo x Fluxo" icone={SlidersHorizontal} largura="lg" aoFechar={aoFechar}
      subtitulo="Cada status é gravado no início da coluna Observação quando todas as suas condições são verdadeiras."
      rodape={<>
        <BotaoDev acao="Novo status" className="aud-btn aud-cat-novo">+ Novo status</BotaoDev>
        <button type="button" className="aud-btn" onClick={aoFechar}>Cancelar</button>
        <BotaoDev acao="Salvar e aplicar" className="aud-btn aud-btn--primario">Salvar e aplicar</BotaoDev>
      </>}
    >
      <p className="aud-cat-regras-texto">As regras são avaliadas de cima para baixo e a <strong>primeira</strong> que casar define o status da linha. A comparação ignora maiúsculas e acentos e usa o texto exibido na coluna (ex.: “Sim”, “Não”, “Selecionada”). As regras ficam salvas no servidor, por cliente, e valem para todos que usam a Auditoria.</p>
      <ol className="aud-cat-regras">
        {REGRAS_STATUS.map((regra, indice) => (
          <li key={regra.id} className="aud-cat-regra">
            <header>
              <span className="aud-cat-regra-ordem" aria-hidden="true"><GripVertical size={15} />{indice + 1}</span>
              <label className="aud-cat-regra-nome"><span>Status</span><input type="text" defaultValue={regra.status} /></label>
              <Selo tom={regra.tom}>{regra.status}</Selo>
              <BotaoDev acao="Remover status" className="aud-icone-botao" aria-label={`Remover status ${regra.status}`}><Trash2 size={15} /></BotaoDev>
            </header>
            <div className="aud-cat-condicoes">
              <span className="aud-cat-condicoes-rotulo">Quando todas forem verdadeiras</span>
              {regra.condicoes.map((condicao, posicao) => (
                <div key={`${condicao.coluna}-${posicao}`} className="aud-cat-condicao">
                  <select defaultValue={condicao.coluna} aria-label="Coluna">{COLUNAS_REGRA.map((coluna) => <option key={coluna}>{coluna}</option>)}</select>
                  <span>é igual a</span>
                  <input type="text" defaultValue={condicao.valor} aria-label="Valor" />
                </div>
              ))}
            </div>
          </li>
        ))}
      </ol>
    </DialogoAud>
  );
}

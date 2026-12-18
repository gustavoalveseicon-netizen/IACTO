import { useState } from 'react';
import { AlertTriangle, BellRing, Check, CirclePause, CirclePlay, Clock3, ExternalLink, Link2, MessageSquareText, MonitorSmartphone, Plus, Save, Send, X } from 'lucide-react';
import { AvisoVisual, Campo, Painel, Selo } from '../components/blocos.jsx';
import '../styles/operacao.css';

const ESTADOS = {
  ativa: { selo: 'ok', rotulo: 'Contagem ativa', digitos: ['00', '14', '32'], progresso: 52 },
  pausada: { selo: 'aviso', rotulo: 'Contagem pausada', digitos: ['00', '14', '32'], progresso: 52 },
  inativa: { selo: 'neutro', rotulo: 'Sem contagem', digitos: ['00', '00', '00'], progresso: 0 },
};
const UNIDADES = ['horas', 'minutos', 'segundos'];

// Seção "Aviso prévio de atualização": contagem regressiva, contato exibido e prévia do aviso. Só visual.
export default function AvisoPrevio() {
  const [estado, setEstado] = useState('ativa');
  const [textoBotao, setTextoBotao] = useState('Falar com Yuri no Teams');
  const atual = ESTADOS[estado];
  const [horas, minutos, segundos] = atual.digitos;
  const rotuloPrevia = textoBotao.trim() || 'Falar com Yuri no Teams';

  return (
    <div className="adm-secao">
      <Painel className="adm-aviso-cartao" titulo="Atualização do IACTO" descricao="Avisa todos os usuários online antes da atualização, sem interromper o trabalho deles." icone={BellRing} acao={<Selo tom={atual.selo}>{estado === 'ativa' && <i className="adm-pulso" />}{atual.rotulo}</Selo>}>
        <div className="adm-aviso-corpo">
          <div className={`adm-contagem adm-contagem--${estado}`}>
            <span className="adm-contagem-rotulo"><Clock3 size={14} /> Tempo restante para a atualização</span>
            <div className="adm-contagem-digitos" role="timer" aria-label={`${horas} horas, ${minutos} minutos e ${segundos} segundos`}>
              {[horas, minutos, segundos].map((valor, indice) => (
                <div key={UNIDADES[indice]} className="adm-contagem-bloco">
                  <strong>{valor}</strong>
                  <small>{UNIDADES[indice]}</small>
                </div>
              ))}
            </div>
            <div className="adm-contagem-progresso">
              <div className="adm-progresso" role="img" aria-label={`${atual.progresso}% do tempo já passou`}><span style={{ width: `${atual.progresso}%` }} /></div>
              <div className="adm-contagem-marcos"><span>Iniciada às 13:50</span><span>{atual.progresso}% decorrido</span><span>Previsão 14:30</span></div>
            </div>
          </div>

          <div className="adm-aviso-controles">
            <Campo rotulo="Tempo adicional em minutos" dica="De 1 a 1.440 minutos por ação.">
              <input type="number" min="1" max="1440" defaultValue={10} />
            </Campo>
            <div className="adm-aviso-botoes">
              <button type="button" className="adm-btn adm-btn--primario" disabled={estado !== 'inativa'} onClick={() => setEstado('ativa')}><Send size={15} /> Iniciar contagem</button>
              <button type="button" className="adm-btn" disabled={estado === 'inativa'}><Plus size={15} /> Aumentar tempo</button>
              {estado === 'pausada'
                ? <button type="button" className="adm-btn" onClick={() => setEstado('ativa')}><CirclePlay size={15} /> Retomar</button>
                : <button type="button" className="adm-btn" disabled={estado === 'inativa'} onClick={() => setEstado('pausada')}><CirclePause size={15} /> Pausar</button>}
              <button type="button" className="adm-btn adm-btn--perigo" disabled={estado === 'inativa'} onClick={() => setEstado('inativa')}><X size={15} /> Cancelar contagem</button>
            </div>
            <p className="adm-aviso-nota"><AlertTriangle size={14} /> O aviso só informa: a atualização não é iniciada nem interrompida por aqui.</p>
          </div>
        </div>
      </Painel>

      <div className="adm-grade adm-grade--2-1 adm-grade--aviso">
        <Painel titulo="Prévia do aviso" descricao="Assim o aviso aparece, no topo da tela, para quem está usando o IACTO." icone={MonitorSmartphone}>
          <div className="adm-janela" aria-hidden="true">
            <div className="adm-janela-barra"><i /><i /><i /><span>iacto.exemplo.com.br</span></div>
            <div className="adm-janela-topo"><strong>acto</strong><span>Início</span><span>Consultas</span><span>Tarefas</span><em>Gustavo Barreto</em></div>
            <div className={`adm-faixa-aviso${estado === 'inativa' ? ' adm-faixa-aviso--oculta' : ''}${estado === 'pausada' ? ' adm-faixa-aviso--pausada' : ''}`}>
              <AlertTriangle size={18} />
              <div>
                <strong>{estado === 'pausada' ? 'Contagem pausada pelo administrador' : `Atualização do sistema em ${minutos}:${segundos}`}</strong>
                <span>{estado === 'pausada' ? 'A atualização não será iniciada enquanto o aviso estiver pausado.' : 'Salve seu trabalho. Em caso de processo demorado, fale com a equipe.'}</span>
              </div>
              <span className="adm-faixa-contato"><ExternalLink size={13} /> {rotuloPrevia}</span>
              <X size={16} className="adm-faixa-fechar" />
            </div>
            <div className="adm-janela-tela"><span /><span /><span /></div>
          </div>
          {estado === 'inativa' && <p className="adm-previa-nota">Nenhum aviso está sendo exibido: inicie uma contagem para que ele apareça.</p>}
          <ul className="adm-previa-regras">
            {['Aparece acima de qualquer módulo aberto', 'Não bloqueia nem reinicia a tela do usuário', 'O × oculta a faixa só naquela tela'].map((regra) => <li key={regra}><Check size={13} strokeWidth={3} /> {regra}</li>)}
          </ul>
        </Painel>

        <Painel titulo="Contato exibido no aviso" descricao="Botão que leva o usuário até quem pode ajudar." icone={MessageSquareText}>
          <div className="adm-formulario">
            <Campo rotulo="Texto do botão" dica='Ex.: "Falar com Yuri no Teams".'>
              <input type="text" value={textoBotao} onChange={(evento) => setTextoBotao(evento.target.value)} maxLength={40} />
            </Campo>
            <Campo rotulo="Link de destino" dica="Endereço aberto ao clicar no botão.">
              <input type="url" defaultValue="https://teams.microsoft.com/l/chat/0/0?users=yuri@exemplo.com.br" />
            </Campo>
            <div className="adm-previa-botao">
              <span><Link2 size={13} /> Prévia do botão</span>
              <button type="button" className="adm-btn adm-btn--contato"><ExternalLink size={14} /> {rotuloPrevia}</button>
            </div>
            <button type="button" className="adm-btn adm-btn--primario"><Save size={15} /> Salvar contato</button>
          </div>
        </Painel>
      </div>
      <AvisoVisual />
    </div>
  );
}

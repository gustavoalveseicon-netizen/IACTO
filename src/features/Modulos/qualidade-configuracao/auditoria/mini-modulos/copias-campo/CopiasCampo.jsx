import { useState } from 'react';
import { Network, Plus } from 'lucide-react';
import { Painel, Selo } from '../../components/Blocos.jsx';
import DialogoCopias from './DialogoCopias.jsx';
import { RESUMO_EXEMPLO } from './dados.js';
import './estilos.css';

// Auditoria de cópias de campo (visual): a janela abre de verdade; os números mostrados são só um exemplo fixo.
export default function CopiasCampo() {
  const [aberto, setAberto] = useState(false);

  return (
    <div className="aud-cop">
      <Painel
        titulo="Auditoria de cópias de campo entre serviços" icone={Network}
        descricao="Entre serviços de origem e destino"
        acao={<button type="button" className="aud-btn aud-btn--primario" onClick={() => setAberto(true)}><Plus size={15} /> Auditar cópias</button>}
      >
        <p className="aud-cop-texto">
          Selecione um serviço de origem e um ou mais serviços de destino para ver quais cópias de campo existem entre eles, identificar
          cópias duplicadas, conflitos e receber sugestões de cópias que podem ser criadas com base nos campos compatíveis disponíveis
          em ambos os fluxos.
        </p>
      </Painel>

      <Painel
        titulo="O que a auditoria apresenta" icone={Network}
        descricao="Prévia ilustrativa do resumo que aparece depois da análise."
        acao={<Selo tom="neutro">Exemplo</Selo>}
      >
        <div className="aud-cop-cartoes">
          {RESUMO_EXEMPLO.map(({ id, tom, icone: Icone, rotulo, valor, itens }) => (
            <article key={id} className={`aud-cop-cartao aud-cop-cartao--${tom}`}>
              <header>
                <span className="aud-cop-cartao-icone" aria-hidden="true"><Icone size={20} /></span>
                <div>
                  <span>{rotulo}</span>
                  <strong>{valor}</strong>
                </div>
              </header>
              <ul>
                {itens.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </article>
          ))}
        </div>
      </Painel>

      {aberto && <DialogoCopias aoFechar={() => setAberto(false)} />}
    </div>
  );
}

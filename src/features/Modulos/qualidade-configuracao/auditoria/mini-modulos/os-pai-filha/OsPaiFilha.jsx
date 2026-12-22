import { useState } from 'react';
import { FileBarChart, GitCompareArrows, ListChecks, ScanSearch, Search } from 'lucide-react';
import { Painel, Selo } from '../../components/Blocos.jsx';
import PreviaRelatorio from './PreviaRelatorio.jsx';
import JanelaOsPaiFilha from './JanelaOsPaiFilha.jsx';
import './estilos.css';

const PASSOS = [
  { icone: ListChecks, titulo: 'Escolha os serviços pai e o período', texto: 'Um ou mais serviços “pai” e o intervalo em que as OSs foram criadas.' },
  { icone: Search, titulo: 'Varredura ao vivo no ACTO', texto: 'Acha as OSs que geraram OS filha (“Serviços Agrupados”) e lê os campos que a cópia de campo do fluxo manda copiar.' },
  { icone: GitCompareArrows, titulo: 'Confere se o valor chegou igual', texto: 'Compara pai e filha campo a campo e monta o relatório do período com o KPI de acertos x erros.' },
];

export default function OsPaiFilha() {
  const [janela, setJanela] = useState(false);

  return (
    <>
      <Painel
        titulo="Auditoria de OS pai e filha" icone={ScanSearch}
        descricao={'Selecione um ou mais serviços "pai" e um período: a auditoria varre, ao vivo no ACTO, as OSs desses serviços que geraram OS filha ("Serviços Agrupados"), pega os campos que a cópia de campo do fluxo manda copiar para o serviço da filha e confere se o valor chegou igual. Ao final monta o relatório do período com o KPI de acertos x erros. Nada é persistido no servidor.'}
        acao={<button type="button" className="aud-btn aud-btn--primario" onClick={() => setJanela(true)}>+ Auditar OS pai/filha</button>}
      >
        <ol className="aud-osf-passos">
          {PASSOS.map(({ icone: Icone, titulo, texto }, indice) => (
            <li key={titulo} className="aud-osf-passo">
              <span className="aud-osf-passo-icone" aria-hidden="true"><Icone size={19} /><i>{indice + 1}</i></span>
              <div><strong>{titulo}</strong><p>{texto}</p></div>
            </li>
          ))}
        </ol>
      </Painel>

      <Painel
        titulo="Prévia do relatório" icone={FileBarChart}
        descricao="É assim que o resultado do período será apresentado depois de rodar a auditoria."
        acao={<Selo tom="roxo">Exemplo</Selo>}
      >
        <PreviaRelatorio />
      </Painel>

      {janela && <JanelaOsPaiFilha aoFechar={() => setJanela(false)} />}
    </>
  );
}

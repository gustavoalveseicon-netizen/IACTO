import { useState } from 'react';
import { AlertTriangle, Check, GitCompareArrows, Minus, Plus, X } from 'lucide-react';
import { Indicador, Painel, Selo } from '../../components/Blocos.jsx';
import DialogoComparar from './DialogoComparar.jsx';
import { COLUNAS_EXEMPLO, DIVERGENCIAS_EXEMPLO, INTEGRACOES_EXEMPLO } from './dados.js';
import './estilos.css';

const CELULA = {
  tem: { classe: 'tem', icone: Check, rotulo: 'Possui' },
  falta: { classe: 'falta', icone: X, rotulo: 'Não possui' },
  diverge: { classe: 'diverge', icone: AlertTriangle, rotulo: 'Diverge' },
};

// Comparador de integrações (visual): a janela abre de verdade; a comparação mostrada é só um exemplo fixo.
export default function ComparadorIntegracoes() {
  const [aberto, setAberto] = useState(false);
  const total = INTEGRACOES_EXEMPLO.length;
  const faltas = INTEGRACOES_EXEMPLO.reduce((soma, i) => soma + i.celulas.filter((c) => c.estado === 'falta').length, 0);
  const divergentes = INTEGRACOES_EXEMPLO.filter((i) => i.celulas.some((c) => c.estado === 'diverge')).length;

  return (
    <div className="aud-cmp">
      <Painel
        titulo="Comparador de integrações entre formulários" icone={GitCompareArrows}
        descricao="Entre formulários, lado a lado"
        acao={<button type="button" className="aud-btn aud-btn--primario" onClick={() => setAberto(true)}><Plus size={15} /> Comparar formulários</button>}
      >
        <p className="aud-cmp-texto">
          Selecione 2 ou mais formulários (do cliente ativo) para ver, lado a lado, quais integrações cada um tem, quais faltam e onde os
          parâmetros mapeados divergem — e extrair um relatório.
        </p>
      </Painel>

      <Painel
        titulo="Comparação lado a lado" icone={GitCompareArrows}
        descricao="Prévia ilustrativa de como o resultado será apresentado."
        acao={<Selo tom="neutro">Exemplo</Selo>}
      >
        <div className="aud-grade aud-grade--3 aud-cmp-resumo">
          <Indicador icone={GitCompareArrows} rotulo="Integrações comparadas" valor={total} tom="azul" />
          <Indicador icone={X} rotulo="Ausências" valor={faltas} detalhe="integrações que faltam" tom="rosa" />
          <Indicador icone={AlertTriangle} rotulo="Com divergência" valor={divergentes} detalhe="parâmetros diferentes" tom="laranja" />
        </div>

        <div className="aud-cmp-tabela-caixa" role="region" aria-label="Comparação de exemplo" tabIndex={0}>
          <table className="aud-cmp-tabela">
            <thead>
              <tr>
                <th scope="col">Integração</th>
                {COLUNAS_EXEMPLO.map((coluna) => <th key={coluna} scope="col">{coluna}</th>)}
              </tr>
            </thead>
            <tbody>
              {INTEGRACOES_EXEMPLO.map((linha) => (
                <tr key={linha.nome}>
                  <th scope="row">{linha.nome}</th>
                  {linha.celulas.map((celula, indice) => {
                    const { classe, icone: Icone, rotulo } = CELULA[celula.estado];
                    return (
                      <td key={indice}>
                        <span className={`aud-cmp-celula aud-cmp-celula--${classe}`} title={rotulo}>
                          <Icone size={14} aria-hidden="true" />
                          <span>{celula.detalhe || rotulo}</span>
                        </span>
                      </td>
                    );
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="aud-cmp-diverg">
          <h4><AlertTriangle size={15} aria-hidden="true" /> Divergências de parâmetros</h4>
          <ul>
            {DIVERGENCIAS_EXEMPLO.map((d) => (
              <li key={`${d.integracao}-${d.parametro}`}>
                <span><strong>{d.integracao}</strong> · parâmetro <code>{d.parametro}</code></span>
                <span className="aud-cmp-valores">
                  {d.valores.map((valor, i) => <span key={valor}>{i > 0 && <Minus size={12} aria-hidden="true" />}<code>{valor}</code></span>)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      </Painel>

      {aberto && <DialogoComparar aoFechar={() => setAberto(false)} />}
    </div>
  );
}

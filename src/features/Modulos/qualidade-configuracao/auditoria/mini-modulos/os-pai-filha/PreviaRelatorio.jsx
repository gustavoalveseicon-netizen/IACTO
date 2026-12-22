import { ArrowRight, Check, X } from 'lucide-react';
import { Selo } from '../../components/Blocos.jsx';
import { CAMPOS_EXEMPLO, KPI_EXEMPLO, OS_EXEMPLO } from './dados.js';

// Prévia ilustrativa do relatório do período: KPI de acertos x erros, OSs auditadas e campos comparados.
export default function PreviaRelatorio() {
  const { acertos, erros } = KPI_EXEMPLO;
  const total = acertos + erros;
  const taxa = Math.round((acertos / total) * 100);
  const [osAberta] = OS_EXEMPLO;

  return (
    <div className="aud-osf-previa">
      <aside className="aud-osf-kpi" aria-label="KPI de acertos x erros">
        <div className="aud-osf-anel" style={{ '--taxa': `${taxa}%` }} role="img" aria-label={`${taxa}% de acerto`}>
          <div><strong>{taxa}%</strong><span>de acerto</span></div>
        </div>
        <ul className="aud-osf-legenda">
          <li><i className="aud-osf-ponto aud-osf-ponto--ok" /> Acertos <strong>{acertos}</strong></li>
          <li><i className="aud-osf-ponto aud-osf-ponto--erro" /> Erros <strong>{erros}</strong></li>
          <li className="aud-osf-legenda-total">{total} campos conferidos em {OS_EXEMPLO.length} OSs</li>
        </ul>
      </aside>

      <div className="aud-osf-detalhe">
        <div className="aud-osf-tabela-rolagem">
          <table className="aud-osf-tabela">
            <thead>
              <tr><th>OS pai</th><th>OS filha</th><th>Serviço pai</th><th>Campos</th><th>Resultado</th></tr>
            </thead>
            <tbody>
              {OS_EXEMPLO.map((os) => (
                <tr key={os.pai}>
                  <td><strong>{os.pai}</strong></td>
                  <td>{os.filha}</td>
                  <td>{os.servico}</td>
                  <td>{os.conferidos - os.erros}/{os.conferidos}</td>
                  <td>{os.erros === 0 ? <Selo tom="ok"><Check size={12} /> Tudo igual</Selo> : <Selo tom="erro"><X size={12} /> {os.erros} divergente{os.erros > 1 ? 's' : ''}</Selo>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="aud-osf-campos">
          <h4>Campos comparados <span>{osAberta.pai} <ArrowRight size={13} aria-hidden="true" /> {osAberta.filha}</span></h4>
          <ul>
            {CAMPOS_EXEMPLO.map((item) => (
              <li key={item.campo} className={item.ok ? 'aud-osf-campo--ok' : 'aud-osf-campo--erro'}>
                <span className="aud-osf-campo-marca" aria-label={item.ok ? 'Igual' : 'Diferente'}>{item.ok ? <Check size={14} /> : <X size={14} />}</span>
                <div>
                  <strong>{item.campo}</strong>
                  <small>{item.ok ? item.pai : <>{item.pai} <ArrowRight size={11} aria-hidden="true" /> <b>{item.filha}</b></>}</small>
                </div>
              </li>
            ))}
          </ul>
        </div>
      </div>
    </div>
  );
}

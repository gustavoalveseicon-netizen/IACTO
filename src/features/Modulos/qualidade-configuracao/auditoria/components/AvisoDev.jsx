import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { Construction } from 'lucide-react';
import DialogoAud from './DialogoAud.jsx';

// AVISO "SERVIÇO EM DESENVOLVIMENTO" · a Auditoria é só visual por enquanto: qualquer ação que iria mexer no ACTO
// chama `avisar('nome da ação')` e abre este aviso, em vez de fazer algo.
const Contexto = createContext({ avisar: () => {} });
export const useAvisoDev = () => useContext(Contexto);

export function ProvedorAvisoDev({ children }) {
  const [acao, setAcao] = useState(null);
  const avisar = useCallback((nome) => setAcao(nome || 'Esta ação'), []);
  const valor = useMemo(() => ({ avisar }), [avisar]);

  return (
    <Contexto.Provider value={valor}>
      {children}
      {acao && (
        <DialogoAud
          titulo="Serviço em desenvolvimento" icone={Construction} largura="sm" aoFechar={() => setAcao(null)}
          rodape={<button type="button" className="aud-btn aud-btn--primario" autoFocus onClick={() => setAcao(null)}>Entendi</button>}
        >
          <div className="aud-dev">
            <span className="aud-dev-icone" aria-hidden="true"><Construction size={34} /></span>
            <p><strong>{acao}</strong> ainda está sendo preparado para o novo IACTO.</p>
            <small>Por enquanto esta tela é só visual: nada é lido nem gravado no ACTO.</small>
          </div>
        </DialogoAud>
      )}
    </Contexto.Provider>
  );
}

// Botão que, ao ser clicado, mostra o aviso de serviço em desenvolvimento. `acao` é o nome citado no aviso.
export function BotaoDev({ acao, className = 'aud-btn', children, ...resto }) {
  const { avisar } = useAvisoDev();
  return <button type="button" className={className} onClick={() => avisar(acao)} {...resto}>{children}</button>;
}

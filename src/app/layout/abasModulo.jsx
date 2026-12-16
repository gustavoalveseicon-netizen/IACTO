import { createContext, useContext, useEffect, useMemo, useState } from 'react';

// Permite que um módulo ofereça seus próprios painéis nas abas laterais "!" (reportar problema) e "?" (assistente).
// Sem registro, as abas mostram a mensagem padrão "em desenvolvimento".
const RegistroContext = createContext({ registro: null, registrar: () => {} });

export function AbasModuloProvider({ children }) {
  const [registro, setRegistro] = useState(null);
  const valor = useMemo(() => ({ registro, registrar: setRegistro }), [registro]);
  return <RegistroContext.Provider value={valor}>{children}</RegistroContext.Provider>;
}

export function useRegistroAbas() {
  return useContext(RegistroContext).registro;
}

// `config`: { modulo, reporte?: { Componente, props }, assistente?: { Componente, props } }.
// Cada Componente recebe `props` e `onFechar`. Passe um objeto memoizado (useMemo): ele é o que dispara o registro.
export function useAbasModulo(config) {
  const { registrar } = useContext(RegistroContext);
  useEffect(() => {
    registrar(config);
    return () => registrar(null);
  }, [config, registrar]);
}

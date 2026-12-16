import { useCallback, useRef, useState } from 'react';

// Estado do React com espelho síncrono em ref: fluxos assíncronos (gravações, releituras) precisam ler o valor
// mais recente logo depois de defini-lo, sem esperar a próxima renderização.
export default function useEstadoRef(inicial) {
  const [valor, definirValor] = useState(inicial);
  const ref = useRef(valor);
  const definir = useCallback(novo => {
    ref.current = typeof novo === 'function' ? novo(ref.current) : novo;
    definirValor(ref.current);
  }, []);
  return [valor, definir, ref];
}

import { useCallback, useEffect, useRef, useState } from 'react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { limparCacheVinculos } from '../services/estruturasService.js';
import { montarIndice } from '../services/vinculosService.js';

const INTERVALO_PROGRESSO_MS = 300;

// Monta o índice de vínculos só quando pedido (abrir o bloco não consulta o ACTO antes disso).
// A tela só é redesenhada a cada 300 ms durante a indexação; ao desmontar tudo é cancelado.
export default function useIndiceVinculos({ sessao, cliente, onExpirou }) {
  const [estado, setEstado] = useState({ retrato: null, indexando: false, erro: '' });
  const geracaoRef = useRef(0);
  const ultimoRef = useRef(null);
  const esperaRef = useRef(null);
  const sessaoRef = useRef(sessao);
  const clienteRef = useRef(cliente);
  const expirouRef = useRef(onExpirou);
  useEffect(() => {
    sessaoRef.current = sessao;
    clienteRef.current = cliente;
    expirouRef.current = onExpirou;
  });

  useEffect(() => () => {
    geracaoRef.current++;
    clearTimeout(esperaRef.current);
    esperaRef.current = null;
  }, []);

  const indexar = useCallback(async ({ forcar = false } = {}) => {
    const minha = ++geracaoRef.current;
    const cancelado = () => minha !== geracaoRef.current;
    clearTimeout(esperaRef.current);
    esperaRef.current = null;
    if (forcar) limparCacheVinculos(sessaoRef.current, clienteRef.current);
    setEstado({ retrato: null, indexando: true, erro: '' });
    let final = null;
    try {
      final = await montarIndice(sessaoRef.current, clienteRef.current, {
        cancelado,
        aoProgresso: parcial => {
          if (cancelado()) return;
          ultimoRef.current = parcial;
          if (esperaRef.current) return;
          esperaRef.current = setTimeout(() => {
            esperaRef.current = null;
            if (!cancelado()) setEstado({ retrato: ultimoRef.current, indexando: true, erro: '' });
          }, INTERVALO_PROGRESSO_MS);
        },
      });
    } catch (e) {
      if (cancelado()) return;
      clearTimeout(esperaRef.current);
      esperaRef.current = null;
      if (e instanceof ErroHttp && e.status === 401) { geracaoRef.current++; expirouRef.current?.(); return; }
      setEstado({ retrato: null, indexando: false, erro: e.message || 'erro desconhecido' });
      return;
    }
    if (cancelado() || !final) return;
    clearTimeout(esperaRef.current);
    esperaRef.current = null;
    setEstado({ retrato: final, indexando: false, erro: '' });
  }, []);

  return { ...estado, indexar };
}

import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { TEMA_CLARO, TEMA_ESCURO } from './paginasComTema.js';
import { useAutenticacao } from '../autenticacao/AutenticacaoProvider.jsx';

// Guarda a ESCOLHA da pessoa (claro ou escuro) e a lembra neste navegador.
// Só a preferência é salva (a palavra "claro" ou "escuro"); nenhum dado de módulo ou de conta.
// Usuário com `temaInicial` (ver usuariosTeste.js) já entra nesse tema; a troca dele vale só até sair (não é salva).

const CHAVE = 'iacto.tema';
const TemaContext = createContext({ tema: TEMA_CLARO, alternar: () => {} });

function lerPreferencia() {
  try {
    return window.localStorage.getItem(CHAVE) === TEMA_ESCURO ? TEMA_ESCURO : TEMA_CLARO;
  } catch {
    return TEMA_CLARO; // armazenamento bloqueado: segue o padrão claro
  }
}

const temaDoUsuario = (usuario) => (usuario?.temaInicial === TEMA_ESCURO ? TEMA_ESCURO : lerPreferencia());

export function TemaProvider({ children }) {
  const { usuario } = useAutenticacao();
  const [tema, setTema] = useState(() => temaDoUsuario(usuario));
  const [idDoTema, setIdDoTema] = useState(usuario?.id);

  // Ao trocar de usuário (entrar ou sair), o tema volta a ser o dele: ajuste feito durante a renderização, sem piscar.
  if (usuario?.id !== idDoTema) {
    setIdDoTema(usuario?.id);
    setTema(temaDoUsuario(usuario));
  }

  const alternar = useCallback(() => {
    setTema((atual) => {
      const proximo = atual === TEMA_ESCURO ? TEMA_CLARO : TEMA_ESCURO;
      if (!usuario?.temaInicial) {
        try { window.localStorage.setItem(CHAVE, proximo); } catch { /* sem armazenamento: vale só nesta sessão */ }
      }
      return proximo;
    });
  }, [usuario]);

  const valor = useMemo(() => ({ tema, alternar }), [tema, alternar]);
  return <TemaContext.Provider value={valor}>{children}</TemaContext.Provider>;
}

export const useTema = () => useContext(TemaContext);

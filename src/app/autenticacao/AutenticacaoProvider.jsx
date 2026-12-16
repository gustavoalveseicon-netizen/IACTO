import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { usuarioPorId, senhaConfere } from './usuariosTeste.js';

// SESSÃO · quem está logado. Guarda só o id do usuário de teste, na ABA do navegador (sessionStorage):
// cada aba tem a sua sessão, então dá para abrir duas abas e entrar como pessoas diferentes.
const CHAVE = 'iacto.sessao';
const AutenticacaoContext = createContext({ usuario: null, entrar: () => false, sair: () => {} });

function lerSessao() {
  try {
    return usuarioPorId(window.sessionStorage.getItem(CHAVE));
  } catch {
    return null; // armazenamento bloqueado: pede o login de novo
  }
}

export function AutenticacaoProvider({ children }) {
  const [usuario, setUsuario] = useState(lerSessao);

  // Devolve true quando entrou; false se o usuário não existe ou a senha não confere.
  const entrar = useCallback((id, senha = '') => {
    const escolhido = usuarioPorId(id);
    if (!escolhido || !senhaConfere(escolhido.id, senha)) return false;
    try { window.sessionStorage.setItem(CHAVE, escolhido.id); } catch { /* vale só até recarregar */ }
    setUsuario(escolhido);
    return true;
  }, []);

  const sair = useCallback(() => {
    try { window.sessionStorage.removeItem(CHAVE); } catch { /* nada a limpar */ }
    setUsuario(null);
  }, []);

  const valor = useMemo(() => ({ usuario, entrar, sair }), [usuario, entrar, sair]);
  return <AutenticacaoContext.Provider value={valor}>{children}</AutenticacaoContext.Provider>;
}

export const useAutenticacao = () => useContext(AutenticacaoContext);

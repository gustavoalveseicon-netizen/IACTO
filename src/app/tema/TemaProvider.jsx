import { createContext, useCallback, useContext, useMemo, useState } from 'react';
import { TEMA_CLARO, TEMA_ESCURO } from './paginasComTema.js';
import { useAutenticacao } from '../autenticacao/AutenticacaoProvider.jsx';
import { resolverVisualInicial, VISUAIS, VISUAL_BASICO, VISUAL_CLARO_MODERNO, VISUAL_ESCURO_MODERNO, VISUAL_ESCURO_CLASSICO } from './visuais.js';

const CHAVE = 'iacto.visual';
const TemaContext = createContext({ tema: TEMA_CLARO, visual: VISUAL_BASICO, alternar: () => {}, definirVisual: () => {}, erroVisual: '' });

function lerPreferencia() {
  try {
    const salvo = window.localStorage.getItem(CHAVE);
    if (salvo !== null && !VISUAIS.includes(salvo)) console.warn('Preferência de visual inválida; usando o visual Básico.');
    return resolverVisualInicial(salvo);
  } catch (erro) {
    console.warn('Não foi possível ler a preferência de visual.', erro);
    return VISUAL_BASICO;
  }
}

export function TemaProvider({ children }) {
  const { usuario } = useAutenticacao();
  const [visual, setVisual] = useState(lerPreferencia);
  const [idDoTema, setIdDoTema] = useState(usuario?.id);
  const [erroVisual, setErroVisual] = useState('');
  const tema = visual === VISUAL_ESCURO_MODERNO || visual === VISUAL_ESCURO_CLASSICO ? TEMA_ESCURO : TEMA_CLARO;

  // Releitura ao entrar/sair: sem escolha salva, todas as contas começam no Básico.
  if (usuario?.id !== idDoTema) {
    setIdDoTema(usuario?.id);
    setVisual(lerPreferencia());
    setErroVisual('');
  }

  const definirVisual = useCallback((proximo) => {
    if (!VISUAIS.includes(proximo)) throw new Error('Visual inválido.');
    setVisual(proximo);
    try {
      window.localStorage.setItem(CHAVE, proximo);
      setErroVisual('');
    } catch (erro) {
      console.warn('Não foi possível salvar a preferência de visual.', erro);
      setErroVisual('Não foi possível salvar seu visual neste navegador. A escolha vale apenas nesta sessão.');
    }
  }, []);

  const alternar = useCallback(() => {
    definirVisual(visual === VISUAL_ESCURO_MODERNO ? VISUAL_CLARO_MODERNO : VISUAL_ESCURO_MODERNO);
  }, [visual, definirVisual]);

  const valor = useMemo(() => ({ tema, visual, alternar, definirVisual, erroVisual }), [tema, visual, alternar, definirVisual, erroVisual]);
  return <TemaContext.Provider value={valor}>{children}</TemaContext.Provider>;
}

export const useTema = () => useContext(TemaContext);

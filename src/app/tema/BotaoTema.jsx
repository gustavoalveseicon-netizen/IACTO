import { Moon, Sun } from 'lucide-react';
import { useTema } from './TemaProvider.jsx';
import { TEMA_ESCURO } from './paginasComTema.js';

// Botão discreto do modo escuro (só o ícone), na barra superior, nas telas que aceitam o tema.
export default function BotaoTema() {
  const { tema, alternar } = useTema();
  const escuro = tema === TEMA_ESCURO;
  const Icone = escuro ? Sun : Moon;
  const rotulo = escuro ? 'Voltar ao modo claro' : 'Ativar o modo escuro (disponível apenas na Home por enquanto)';

  return (
    <button type="button" className="botao-tema" onClick={alternar} aria-pressed={escuro} aria-label="Modo escuro" title={rotulo}>
      <Icone size={14} aria-hidden="true" />
    </button>
  );
}

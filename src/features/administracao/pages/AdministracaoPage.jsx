import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { GRUPOS, SECOES, secaoPorId } from '../secoes/index.js';
import { Selo } from '../components/blocos.jsx';
import '../styles/base.css';

// Aba "Administração" (só administradores). Hoje é toda VISUAL: menu de seções à esquerda e o conteúdo da seção à direita.
// As seções ficam em ../secoes (registro em secoes/index.js); nada aqui chama servidor.
export default function AdministracaoPage() {
  const [ativaId, setAtivaId] = useState(SECOES[0].id);
  const ativa = secaoPorId(ativaId);
  const Conteudo = ativa.componente;

  return (
    <div className="adm">
      <header className="adm-cabeca">
        <span className="adm-cabeca-icone"><ShieldCheck size={28} /></span>
        <div>
          <span className="eyebrow">PAINEL DO ADMINISTRADOR</span>
          <h1>Administração</h1>
          <p>Controle quem entra no IACTO, o que cada pessoa pode usar e como o ambiente funciona.</p>
        </div>
        <div className="adm-cabeca-selos"><Selo tom="info">Somente administradores</Selo><Selo tom="neutro">Tela ilustrativa</Selo></div>
      </header>

      <div className="adm-corpo">
        <nav className="adm-menu" aria-label="Seções da administração">
          {GRUPOS.map((grupo) => (
            <div className="adm-menu-grupo" key={grupo.id}>
              <span className="adm-menu-titulo">{grupo.titulo}</span>
              {SECOES.filter((secao) => secao.grupo === grupo.id).map(({ id, rotulo, icone: Icone, contagem }) => (
                <button key={id} type="button" className={`adm-menu-item${id === ativa.id ? ' adm-menu-item--ativo' : ''}`} aria-current={id === ativa.id ? 'page' : undefined} onClick={() => setAtivaId(id)}>
                  <Icone size={17} aria-hidden="true" />
                  <span>{rotulo}</span>
                  {contagem != null && <span className="adm-menu-contagem">{contagem}</span>}
                </button>
              ))}
            </div>
          ))}
        </nav>

        <main className="adm-conteudo" aria-labelledby="adm-secao-titulo">
          <div className="adm-secao-titulo">
            <div>
              <h2 id="adm-secao-titulo">{ativa.titulo}</h2>
              <p>{ativa.descricao}</p>
            </div>
          </div>
          <Conteudo />
        </main>
      </div>
    </div>
  );
}

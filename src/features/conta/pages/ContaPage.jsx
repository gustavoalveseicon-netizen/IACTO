import { Check, CircleUserRound, LayoutTemplate, LogOut, Mail, Moon, Palette, ShieldCheck, Sun, UserRound } from 'lucide-react';
import { abasDoUsuario } from '../../../app/autenticacao/acessoAbas.js';
import { useTema } from '../../../app/tema/TemaProvider.jsx';
import { VISUAL_BASICO, VISUAL_CLARO_MODERNO, VISUAL_ESCURO_MODERNO, VISUAL_ESCURO_CLASSICO } from '../../../app/tema/visuais.js';
import { iniciais } from '../../organizacao-tarefas/lib/consultas.js';
import '../styles/conta.css';

const Informacao = ({ rotulo, valor, icone: Icone }) => (
  <div className="conta-info">
    <span className="conta-info-icone" aria-hidden="true"><Icone size={16} /></span>
    <div><span>{rotulo}</span><strong>{valor}</strong></div>
  </div>
);

const opcoesVisuais = [
  { valor: VISUAL_CLARO_MODERNO, nome: 'Claro moderno', descricao: 'Fundo claro com linhas conectadas e detalhes dourados.', icone: Sun },
  { valor: VISUAL_ESCURO_MODERNO, nome: 'Escuro moderno', descricao: 'Fundo azul-escuro com linhas conectadas e detalhes dourados.', icone: Moon },
  { valor: VISUAL_BASICO, nome: 'Básico', descricao: 'Visual original, com fundos simples, cartão de ajuda e cabeçalho ao lado do menu.', icone: LayoutTemplate },
  { valor: VISUAL_ESCURO_CLASSICO, nome: 'Escuro clássico', descricao: 'Layout original com fundos simples e paleta escura, sem as linhas modernas.', icone: Moon },
];

// Aba "Configuração da conta" (abre ao clicar no nome, na barra superior). Mostra as informações da conta e do acesso;
// não há troca de senha porque o login passará a ser feito pela conta Microsoft.
export default function ContaPage({ usuario, onSair }) {
  const { visual, definirVisual, erroVisual } = useTema();
  const abas = abasDoUsuario(usuario);
  const perfil = usuario.admin ? 'Administrador' : 'Usuário';

  return (
    <div className="conta">
      <header className="conta-cabeca">
        <span className="conta-avatar" aria-hidden="true">{iniciais(usuario.nome)}</span>
        <div>
          <span className="eyebrow">CONFIGURAÇÃO DA CONTA</span>
          <h1>{usuario.nome}</h1>
          <p>@{usuario.usuario} · {usuario.email}</p>
        </div>
        <div className="conta-selos">
          <span className={`conta-selo ${usuario.admin ? 'conta-selo--roxo' : 'conta-selo--azul'}`}>{usuario.admin && <ShieldCheck size={13} />} {perfil}</span>
          <span className="conta-selo conta-selo--verde"><Check size={13} /> Conta ativa</span>
        </div>
      </header>

      <div className="conta-grade">
        <section className="conta-cartao">
          <h2><CircleUserRound size={17} aria-hidden="true" /> Informações da conta</h2>
          <p className="conta-sub">Dados cadastrados para o seu acesso ao IACTO.</p>
          <div className="conta-infos">
            <Informacao rotulo="Nome" valor={usuario.nome} icone={UserRound} />
            <Informacao rotulo="Usuário" valor={usuario.usuario} icone={UserRound} />
            <Informacao rotulo="E-mail" valor={usuario.email} icone={Mail} />
            <Informacao rotulo="Perfil" valor={perfil} icone={ShieldCheck} />
          </div>
        </section>

        <section className="conta-cartao conta-cartao--microsoft">
          <h2><ShieldCheck size={17} aria-hidden="true" /> Login e segurança</h2>
          <p className="conta-sub">Como você entra no IACTO.</p>
          <div className="conta-microsoft">
            <span className="conta-ms-logo" aria-hidden="true"><i /><i /><i /><i /></span>
            <div>
              <strong>Entrar com a conta Microsoft</strong>
              <p>Em breve o acesso será feito com a sua conta corporativa Microsoft, sem senha própria do IACTO.</p>
            </div>
            <span className="conta-selo conta-selo--aviso">Em breve</span>
          </div>
          <p className="conta-nota">Hoje o IACTO usa um login de teste. Quando a integração estiver ativa, a senha e a segurança da conta passam a ser gerenciadas pela Microsoft.</p>
        </section>

        <section className="conta-cartao conta-cartao--largo">
          <h2><Check size={17} aria-hidden="true" /> Acesso e permissões</h2>
          <p className="conta-sub">O que está liberado para você no menu.</p>
          <ul className="conta-abas">
            {abas.map(({ label, icon: Icone }) => <li key={label}><Icone size={15} aria-hidden="true" />{label}</li>)}
            {usuario.admin && <li className="conta-abas--admin"><ShieldCheck size={15} aria-hidden="true" />Administração</li>}
          </ul>
        </section>

        <section className="conta-cartao conta-cartao--largo">
          <h2><Palette size={17} aria-hidden="true" /> Defina seu visual</h2>
          <p className="conta-sub">Escolha o visual do IACTO. Sua preferência fica salva neste navegador.</p>
          <div className="conta-tema conta-visuais" role="group" aria-label="Defina seu visual">
            {opcoesVisuais.map(({ valor, nome, descricao, icone: Icone }) => (
              <button key={valor} type="button" className={visual === valor ? 'conta-tema--ativo' : ''} aria-pressed={visual === valor} onClick={() => definirVisual(valor)}>
                <Icone size={22} aria-hidden="true" />
                <span><strong>{nome}</strong><small>{descricao}</small></span>
                {visual === valor && <Check size={18} aria-hidden="true" />}
              </button>
            ))}
          </div>
          {erroVisual && <p className="conta-nota" role="alert">{erroVisual}</p>}
        </section>

        <section className="conta-cartao">
          <h2><LogOut size={17} aria-hidden="true" /> Sessão</h2>
          <p className="conta-sub">Você está conectado neste navegador.</p>
          <button type="button" className="conta-sair" onClick={onSair}><LogOut size={15} /> Sair da conta</button>
        </section>
      </div>
    </div>
  );
}

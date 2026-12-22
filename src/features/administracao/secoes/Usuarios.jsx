import { useMemo, useState } from 'react';
import { Crown, Info, Lock, Pencil, Plus, Search, SearchX, Trash2, UserPlus, UserRound } from 'lucide-react';
import { AvatarAdm, AvisoVisual, Campo, Interruptor, Painel, Selo } from '../components/blocos.jsx';
import { ChipsModulos } from '../components/acesso.jsx';
import { GRUPOS_ACESSO, MODULOS_LIBERAVEIS, USUARIOS, grupoPorId, modulosDoUsuario } from '../dados/acesso.js';
import '../styles/acesso.css';

const FILTROS = [
  { id: 'todos', rotulo: 'Todos', testa: () => true },
  { id: 'ativos', rotulo: 'Ativos', testa: (u) => u.ativo },
  { id: 'inativos', rotulo: 'Inativos', testa: (u) => !u.ativo },
  { id: 'admins', rotulo: 'Administradores', testa: (u) => u.perfil === 'admin' },
];

const semAcento = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function LinhaUsuario({ usuario }) {
  const admin = usuario.perfil === 'admin';
  const ids = modulosDoUsuario(usuario);
  return (
    <li className={`adm-usu-linha${usuario.ativo ? '' : ' adm-usu-linha--inativo'}`}>
      <div className="adm-pessoa adm-usu-pessoa">
        <AvatarAdm nome={usuario.nome} tamanho={42} />
        <div>
          <strong>{usuario.nome}{usuario.eu && <span className="adm-usu-eu">Você</span>}</strong>
          <small>@{usuario.login} · {usuario.email}</small>
        </div>
      </div>
      <div className="adm-usu-perfil">
        {admin ? <Selo tom="roxo"><Crown size={12} /> Administrador</Selo> : <Selo tom="info"><UserRound size={12} /> Usuário</Selo>}
        <small>{admin ? 'Todos os módulos' : grupoPorId[usuario.grupo]?.nome || 'Personalizado'}</small>
      </div>
      <div className="adm-usu-modulos"><span className="adm-usu-modulos-rotulo">Módulos</span>
        {admin ? <span className="adm-chip adm-chip--todos">{ids.length} módulos liberados</span> : <ChipsModulos ids={ids} max={4} />}
      </div>
      <div className="adm-usu-status">
        <Selo tom={usuario.ativo ? 'ok' : 'neutro'}>{usuario.ativo ? 'Ativo' : 'Inativo'}</Selo>
        <small>Criado em {usuario.criado}</small>
      </div>
      <div className="adm-acoes adm-usu-acoes">
        <button type="button" className="adm-btn adm-btn--icone" aria-label={`Editar ${usuario.nome}`} title="Editar"><Pencil size={15} /></button>
        {usuario.eu
          ? <span className="adm-usu-trava" title="Você não pode excluir a própria conta"><Lock size={14} /></span>
          : <button type="button" className="adm-btn adm-btn--icone adm-btn--perigo" aria-label={`Excluir ${usuario.nome}`} title="Excluir"><Trash2 size={15} /></button>}
      </div>
    </li>
  );
}

function FormularioNovoUsuario() {
  const [perfil, setPerfil] = useState('usuario');
  const [grupo, setGrupo] = useState('');
  const [personalizados, setPersonalizados] = useState(['operacao', 'painel']);

  const travado = perfil === 'admin' || grupo !== '';
  const marcados = perfil === 'admin' ? MODULOS_LIBERAVEIS.map((m) => m.id) : grupo ? grupoPorId[grupo].modulos : personalizados;
  const alternar = (id) => setPersonalizados((atual) => (atual.includes(id) ? atual.filter((item) => item !== id) : [...atual, id]));
  const dica = perfil === 'admin' ? 'Administrador tem acesso a todos os módulos e ignora o grupo.' : grupo ? `Usando os módulos do grupo ${grupoPorId[grupo].nome}.` : 'Personalizado: marque módulo a módulo.';

  return (
    <Painel
      titulo="Novo usuário"
      descricao="Cadastre uma pessoa e escolha o que ela pode usar."
      icone={UserPlus}
      acao={<Selo tom="neutro">Exemplo ilustrativo</Selo>}
      className="adm-usu-form-painel"
    >
      <form className="adm-usu-form" onSubmit={(evento) => evento.preventDefault()}>
        <div className="adm-usu-form-dados">
          <div className="adm-linha-campos">
            <Campo rotulo="Usuário (login) *" dica="Não muda depois."><input type="text" placeholder="nome.sobrenome" autoComplete="off" /></Campo>
            <Campo rotulo="Nome completo *"><input type="text" placeholder="Ex.: Maria Oliveira" autoComplete="off" /></Campo>
          </div>
          <div className="adm-linha-campos">
            <Campo rotulo="E-mail"><input type="email" placeholder="maria@empresa.com.br" autoComplete="off" /></Campo>
            <Campo rotulo="Senha *" dica="Mínimo de 8 caracteres."><input type="password" placeholder="••••••••" autoComplete="new-password" /></Campo>
          </div>
          <div className="adm-linha-campos">
            <Campo rotulo="Perfil">
              <select value={perfil} onChange={(evento) => setPerfil(evento.target.value)}>
                <option value="usuario">Usuário</option>
                <option value="admin">Administrador</option>
              </select>
            </Campo>
            <Campo rotulo="Grupo de acesso">
              <select value={grupo} onChange={(evento) => setGrupo(evento.target.value)} disabled={perfil === 'admin'}>
                <option value="">Personalizado</option>
                {GRUPOS_ACESSO.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
            </Campo>
          </div>
          <div className="adm-campo">
            <span>Status</span>
            <div className="adm-usu-ativo">
              <Interruptor inicial rotulo="Usuário ativo" />
              <div><strong>Usuário ativo</strong><small>Desativar impede o login sem apagar o cadastro.</small></div>
            </div>
          </div>
        </div>

        <div className="adm-usu-form-modulos">
          <div className="adm-usu-modulos-topo">
            <div><strong>Módulos permitidos</strong><small>{dica}</small></div>
            <Selo tom="info">{marcados.length} de {MODULOS_LIBERAVEIS.length}</Selo>
          </div>
          <div className={`adm-mod-grade${travado ? ' adm-mod-grade--travada' : ''}`}>
            {MODULOS_LIBERAVEIS.map(({ id, nome, icone: Icone }) => {
              const marcado = marcados.includes(id);
              return (
                <label key={id} className={`adm-mod-opcao${marcado ? ' adm-mod-opcao--marcado' : ''}`}>
                  <input type="checkbox" checked={marcado} disabled={travado} onChange={() => alternar(id)} />
                  <Icone size={15} aria-hidden="true" />
                  <span>{nome}</span>
                </label>
              );
            })}
          </div>
        </div>

        <footer className="adm-usu-form-rodape">
          <p><Info size={14} aria-hidden="true" /> Ao cadastrar, a pessoa já pode entrar com o login e a senha informados.</p>
          <div className="adm-acoes">
            <button type="button" className="adm-btn">Limpar</button>
            <button type="submit" className="adm-btn adm-btn--primario"><UserPlus size={15} /> Criar usuário</button>
          </div>
        </footer>
      </form>
    </Painel>
  );
}

// Seção "Usuários": busca, filtros, lista de pessoas e formulário de novo usuário. Dados de exemplo.
export default function Usuarios() {
  const [filtro, setFiltro] = useState('todos');
  const [busca, setBusca] = useState('');

  const visiveis = useMemo(() => {
    const termo = semAcento(busca.trim());
    const regra = FILTROS.find((item) => item.id === filtro).testa;
    return USUARIOS.filter((u) => regra(u) && (!termo || semAcento(`${u.nome} ${u.login} ${u.email}`).includes(termo)));
  }, [busca, filtro]);

  return (
    <div className="adm-secao">
      <Painel titulo="Pessoas cadastradas" descricao={`${visiveis.length} de ${USUARIOS.length} usuários`} icone={UserRound} acao={<button type="button" className="adm-btn adm-btn--primario"><Plus size={16} /> Novo usuário</button>}>
        <div className="adm-barra">
          <label className="adm-busca">
            <Search size={16} aria-hidden="true" />
            <input type="search" placeholder="Buscar por nome, usuário ou e-mail" value={busca} onChange={(evento) => setBusca(evento.target.value)} aria-label="Buscar usuários" />
          </label>
          <div className="adm-filtros" role="group" aria-label="Filtrar usuários">
            {FILTROS.map((item) => (
              <button key={item.id} type="button" className={`adm-filtro${item.id === filtro ? ' adm-filtro--ativo' : ''}`} aria-pressed={item.id === filtro} onClick={() => setFiltro(item.id)}>
                {item.rotulo} <span className="adm-filtro-contagem">{USUARIOS.filter(item.testa).length}</span>
              </button>
            ))}
          </div>
          
        </div>
        {visiveis.length ? (
          <ul className="adm-usu-lista">{visiveis.map((usuario) => <LinhaUsuario key={usuario.login} usuario={usuario} />)}</ul>
        ) : (
          <div className="adm-vazio-bonito">
            <span><SearchX size={26} /></span>
            <strong>Nenhum usuário encontrado</strong>
            <p>Tente outro nome ou volte para o filtro “Todos”.</p>
          </div>
        )}

        <p className="adm-nota-seguranca"><Lock size={14} aria-hidden="true" /> Por segurança, você não pode rebaixar, desativar nem excluir a própria conta.</p>
      </Painel>

      <FormularioNovoUsuario />
      <AvisoVisual />
    </div>
  );
}

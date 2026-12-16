import { useId, useState } from 'react';
import { UserPlus } from 'lucide-react';
import { PERFIS } from '../../lib/modelo.js';
import { USUARIOS_TESTE } from '../../../../app/autenticacao/usuariosTeste.js';
import { useAutenticacao } from '../../../../app/autenticacao/AutenticacaoProvider.jsx';
import { podeAbrir } from '../../../../app/autenticacao/acessoAbas.js';
import { tarefasItem } from '../../../../app/navigation.js';
import '../../styles/compartilhar.css';

const VAZIO = { nome: '', email: '', usuario: '', perfil: 'editor' };
const PERFIS_CONVIDADO = PERFIS.filter((perfil) => perfil.id !== 'proprietario');
const EMAIL_VALIDO = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const normalizar = (texto) => String(texto || '').trim().toLowerCase();

// Valida os dados de uma pessoa a adicionar; devolve a mensagem de erro (pt-BR) ou ''.
export function validarParticipante(dados, existentes = []) {
  const nome = dados.nome.trim();
  const email = normalizar(dados.email);
  const usuario = normalizar(dados.usuario);
  if (!nome && !email && !usuario) return 'Informe o nome, o e-mail ou o usuário da pessoa.';
  if (email && !EMAIL_VALIDO.test(email)) return 'O e-mail informado não é válido.';
  if (existentes.some((p) => (email && normalizar(p.email) === email) || (usuario && normalizar(p.usuario) === usuario))) {
    return 'Essa pessoa já participa deste quadro (e-mail ou usuário repetido).';
  }
  return '';
}

// Mini-formulário "nome / e-mail / usuário + perfil". `aoAdicionar(dados)` devolve true quando a pessoa foi aceita.
export default function FormularioParticipante({ existentes, aoAdicionar, rotulo = 'Adicionar' }) {
  const [dados, setDados] = useState(VAZIO);
  const [erro, setErro] = useState('');
  const id = useId();
  const { usuario: logado } = useAutenticacao();
  const sugestoes = USUARIOS_TESTE.filter((u) => u.id !== logado?.id && podeAbrir(u, tarefasItem.label) && !existentes.some((p) => p.id === u.id || normalizar(p.email) === normalizar(u.email)));
  const mudar = (campo) => (evento) => { setDados((atual) => ({ ...atual, [campo]: evento.target.value })); setErro(''); };

  function adicionar() {
    const problema = validarParticipante(dados, existentes);
    if (problema) { setErro(problema); return; }
    if (aoAdicionar({ ...dados, nome: dados.nome.trim(), email: dados.email.trim(), usuario: dados.usuario.trim() })) {
      setDados((atual) => ({ ...VAZIO, perfil: atual.perfil }));
      setErro('');
    } else {
      setErro('Não foi possível adicionar: essa pessoa já participa do quadro ou os dados são inválidos.');
    }
  }

  function teclar(evento) {
    if (evento.key === 'Enter') { evento.preventDefault(); adicionar(); }
  }

  return (
    <div className="ot-form-pessoa" role="group" aria-label="Adicionar pessoa" onKeyDown={teclar}>
      {sugestoes.length > 0 && (
        <div className="ot-sugestoes" aria-label="Usuários do IACTO">
          <span>Usuários do IACTO:</span>
          {sugestoes.map((usuario) => (
            <button key={usuario.id} type="button" className="ot-sugestao" onClick={() => { setDados((atual) => ({ ...atual, nome: usuario.nome, email: usuario.email, usuario: usuario.usuario })); setErro(''); }}>
              {usuario.nome}
            </button>
          ))}
        </div>
      )}
      <label className="ot-campo" htmlFor={`${id}-nome`}>Nome
        <input id={`${id}-nome`} value={dados.nome} onChange={mudar('nome')} maxLength={80} placeholder="Ex.: Maria Souza" autoComplete="off" />
      </label>
      <label className="ot-campo" htmlFor={`${id}-email`}>E-mail
        <input id={`${id}-email`} value={dados.email} onChange={mudar('email')} maxLength={120} placeholder="maria@exemplo.com" autoComplete="off" />
      </label>
      <label className="ot-campo" htmlFor={`${id}-usuario`}>Usuário
        <input id={`${id}-usuario`} value={dados.usuario} onChange={mudar('usuario')} maxLength={60} placeholder="maria.souza" autoComplete="off" />
      </label>
      <label className="ot-campo" htmlFor={`${id}-perfil`}>Perfil
        <select id={`${id}-perfil`} value={dados.perfil} onChange={mudar('perfil')}>
          {PERFIS_CONVIDADO.map((perfil) => <option key={perfil.id} value={perfil.id}>{perfil.rotulo} — {perfil.descricao}</option>)}
        </select>
      </label>
      <button type="button" className="ot-btn ot-form-pessoa-botao" onClick={adicionar}><UserPlus size={15} /> {rotulo}</button>
      {erro && <p className="ot-erro ot-form-pessoa-erro" role="alert">{erro}</p>}
    </div>
  );
}

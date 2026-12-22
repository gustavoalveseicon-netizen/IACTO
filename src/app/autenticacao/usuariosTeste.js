// USUÁRIOS DE TESTE · contas fictícias usadas na tela de login (não há senha nem servidor de autenticação ainda).
// Para ligar o login real do IACTO no futuro, troque a origem desta lista pelo usuário autenticado e mantenha o formato:
//   { id, nome, usuario, email, papel, abas?, modulos? }
// O `id` é a identidade usada nos dados (por exemplo, participante de um quadro de tarefas).
export const USUARIOS_TESTE = [
  // `admin: true` mostra o botão e a aba Administração.
  { id: 'gustavo-berreto', nome: 'Gustavo Barreto', usuario: 'gustavo.berreto', email: 'gustavo.berreto@teste.iacto', papel: 'Usuário de teste · administrador', admin: true },
  { id: 'isis-almeida', nome: 'Isis Almeida', usuario: 'isis.almeida', email: 'isis.almeida@teste.iacto', papel: 'Usuário de teste · administradora', admin: true },
  // `abas` limita o menu lateral (ver acessoAbas.js); sem `abas` o usuário vê todas as abas.
  { id: 'douglas', nome: 'Douglas', usuario: 'douglas', email: 'douglas@teste.iacto', papel: 'Acesso: Home e Automação & Documentos', abas: ['Home', 'Automação & Documentos'] },
  { id: 'matheus-arsenes', nome: 'Matheus Arsenes', usuario: 'matheus.arsenes', email: 'matheus.arsenes@teste.iacto', papel: 'Acesso de teste: Home e Auditoria', abas: ['Home', 'Qualidade & Configuração'], modulos: ['auditoria'] },
];

export const usuarioPorId = (id) => USUARIOS_TESTE.find((usuario) => usuario.id === id) || null;

// SENHAS DE TESTE · fixas e só para este ambiente de teste (não é segurança real). Usuário sem senha aqui entra direto.
const SENHAS_TESTE = { 'gustavo-berreto': '4321', 'isis-almeida': '4321' };

export const exigeSenha = (id) => id in SENHAS_TESTE;
export const senhaConfere = (id, senha) => !exigeSenha(id) || SENHAS_TESTE[id] === senha;

const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();

// Procura um usuário conhecido por nome, e-mail ou usuário (usado ao adicionar participantes em quadros compartilhados).
export function localizarUsuario({ nome = '', email = '', usuario = '' } = {}) {
  const n = semAcento(nome);
  const e = semAcento(email);
  const u = semAcento(usuario);
  return USUARIOS_TESTE.find((item) => (e && semAcento(item.email) === e) || (u && semAcento(item.usuario) === u) || (n && semAcento(item.nome) === n)) || null;
}

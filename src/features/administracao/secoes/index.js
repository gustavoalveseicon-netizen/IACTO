import { Activity, AppWindow, BellRing, BookOpen, Bot, BrainCircuit, Link2, ScrollText, ShieldAlert, UserCog, UsersRound, LayoutDashboard } from 'lucide-react';
import VisaoGeral from './VisaoGeral.jsx';
import Usuarios from './Usuarios.jsx';
import Grupos from './Grupos.jsx';
import Modulos from './Modulos.jsx';
import AssistenteIa from './AssistenteIa.jsx';
import SkillsIsis from './SkillsIsis.jsx';
import Problemas from './Problemas.jsx';
import AvisoPrevio from './AvisoPrevio.jsx';
import ConexaoActo from './ConexaoActo.jsx';
import LogsFalhas from './LogsFalhas.jsx';
import DocumentacaoApi from './DocumentacaoApi.jsx';
import Atividades from './Atividades.jsx';

// SEÇÕES DA ADMINISTRAÇÃO · a ordem e os grupos daqui viram o menu lateral da página.
// Para criar uma seção nova: crie o componente em esta pasta e acrescente uma linha abaixo.
export const GRUPOS = [
  { id: 'geral', titulo: 'Visão geral' },
  { id: 'acesso', titulo: 'Pessoas e acesso' },
  { id: 'ia', titulo: 'Inteligência' },
  { id: 'operacao', titulo: 'Operação do ambiente' },
  { id: 'documentacao', titulo: 'Documentação' },
];

export const SECOES = [
  { id: 'visao-geral', grupo: 'geral', rotulo: 'Visão geral', titulo: 'Visão geral', descricao: 'Quem está online, uso dos módulos e o que pede atenção.', icone: LayoutDashboard, componente: VisaoGeral },
  { id: 'atividades', grupo: 'geral', rotulo: 'Atividades recentes', titulo: 'Atividades recentes', descricao: 'Linha do tempo do que as pessoas fizeram no IACTO.', icone: Activity, contagem: 13, componente: Atividades },
  { id: 'usuarios', grupo: 'acesso', rotulo: 'Usuários', titulo: 'Usuários', descricao: 'Cadastre pessoas e defina o perfil, o grupo e os módulos de cada uma.', icone: UserCog, contagem: 12, componente: Usuarios },
  { id: 'grupos', grupo: 'acesso', rotulo: 'Grupos de acesso', titulo: 'Grupos de acesso', descricao: 'Reúna módulos em grupos para liberar acessos de uma só vez.', icone: UsersRound, contagem: 5, componente: Grupos },
  { id: 'modulos', grupo: 'acesso', rotulo: 'Catálogo de módulos', titulo: 'Catálogo de módulos', descricao: 'Veja e ative os módulos que existem no IACTO.', icone: AppWindow, contagem: 14, componente: Modulos },
  { id: 'assistente-ia', grupo: 'ia', rotulo: 'Assistente de IA', titulo: 'Assistente de IA', descricao: 'Provedor, chave e modelo usados pela IA compartilhada.', icone: Bot, componente: AssistenteIa },
  { id: 'skills-isis', grupo: 'ia', rotulo: 'Skills e agentes da Ísis', titulo: 'Skills e agentes da Ísis', descricao: 'Mantenha as skills e agentes e revise as propostas enviadas.', icone: BrainCircuit, contagem: 3, componente: SkillsIsis },
  { id: 'problemas', grupo: 'operacao', rotulo: 'Problemas reportados', titulo: 'Problemas reportados', descricao: 'Acompanhe o que as pessoas reportaram nas telas.', icone: ShieldAlert, contagem: 5, componente: Problemas },
  { id: 'aviso-previo', grupo: 'operacao', rotulo: 'Aviso prévio de atualização', titulo: 'Aviso prévio de atualização', descricao: 'Avise todos antes de uma atualização do IACTO.', icone: BellRing, componente: AvisoPrevio },
  { id: 'conexao-acto', grupo: 'operacao', rotulo: 'Conexão com o ACTO', titulo: 'Conexão com o ACTO', descricao: 'Conta de serviço e carga diária das estruturas organizacionais.', icone: Link2, componente: ConexaoActo },
  { id: 'logs-falhas', grupo: 'operacao', rotulo: 'Envio de logs de falhas', titulo: 'Envio de logs de falhas', descricao: 'Destino para onde os registros de falha são enviados.', icone: ScrollText, componente: LogsFalhas },
  { id: 'documentacao-api', grupo: 'documentacao', rotulo: 'Documentação da API', titulo: 'Documentação da API', descricao: 'Referência das rotas do IACTO e das APIs do ACTO.', icone: BookOpen, componente: DocumentacaoApi },
];

export const secaoPorId = (id) => SECOES.find((secao) => secao.id === id) || SECOES[0];

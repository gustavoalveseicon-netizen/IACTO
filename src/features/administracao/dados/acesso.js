// DADOS DE EXEMPLO · Usuários, Grupos de acesso e Catálogo de módulos da Administração.
// Tudo fixo e ilustrativo: nenhuma chamada de servidor.
import {
  Activity, BadgeCheck, ClipboardCheck, ClipboardList, Cog, Database, HeartPulse, Layers,
  LayoutDashboard, Network, Rocket, ShieldCheck, Webhook, Workflow,
} from 'lucide-react';

// Categorias do catálogo. tom: azul | roxo | verde | laranja | rosa
export const CATEGORIAS = [
  { id: 'solicitacoes', titulo: 'Solicitações', descricao: 'Receber, acompanhar e tratar as solicitações.', tom: 'azul', icone: Workflow },
  { id: 'qualidade', titulo: 'Qualidade & Configuração', descricao: 'Revisar, configurar e implantar fluxos.', tom: 'roxo', icone: ClipboardCheck },
  { id: 'monitoracao', titulo: 'Monitoração & Saúde', descricao: 'Enxergar a saúde do ambiente e das integrações.', tom: 'verde', icone: Activity },
  { id: 'automacao', titulo: 'Automação & Documentos', descricao: 'Automatizar rotinas e organizar o conhecimento.', tom: 'laranja', icone: Cog },
];

// estado: 'estavel' | 'dev' | 'beta' | 'novo'. livre: sempre liberado (não entra na escolha de permissões).
export const MODULOS = [
  { id: 'operacao', categoria: 'solicitacoes', nome: 'Operação', curto: 'Operação', icone: Workflow, descricao: 'Consulta e trata as solicitações do dia a dia, com filtros e ações rápidas.', acessos: 9, estado: 'estavel', ativo: true },
  { id: 'painel', categoria: 'solicitacoes', nome: 'Painel de Acompanhamento', curto: 'Painel', icone: LayoutDashboard, descricao: 'Visão em tempo real de filas, prazos e volume por etapa.', acessos: 7, estado: 'estavel', ativo: true },
  { id: 'lote', categoria: 'solicitacoes', nome: 'Ações em Lote', curto: 'Lote', icone: Layers, descricao: 'Executa a mesma ação em várias solicitações de uma só vez.', acessos: 4, estado: 'estavel', ativo: true },

  { id: 'auditoria', categoria: 'qualidade', nome: 'Auditoria', curto: 'Auditoria', icone: ClipboardCheck, descricao: 'Confere regras, evidências e conformidade dos processos.', acessos: 5, estado: 'estavel', ativo: true },
  { id: 'implantacao', categoria: 'qualidade', nome: 'Implantação IA', curto: 'Implantação', icone: Rocket, descricao: 'Guia a implantação de novos fluxos com skills e agentes da Ísis.', acessos: 4, estado: 'dev', ativo: false },

  { id: 'monitoracao', categoria: 'monitoracao', nome: 'Monitoração', curto: 'Monitoração', icone: Activity, descricao: 'Indicadores de execução, falhas e tendências dos fluxos.', acessos: 6, estado: 'estavel', ativo: true },
  { id: 'api', categoria: 'monitoracao', nome: 'Monitoração de API', curto: 'API', icone: Webhook, descricao: 'Acompanha chamadas, tempos de resposta e erros das integrações.', acessos: 4, estado: 'estavel', ativo: true },
  { id: 'saude', categoria: 'monitoracao', nome: 'Saúde do Ambiente', curto: 'Saúde', icone: HeartPulse, descricao: 'Mostra o estado dos serviços, filas e conexões do ambiente.', acessos: 5, estado: 'estavel', ativo: true },
  { id: 'oss', categoria: 'monitoracao', nome: 'Acompanhamento de OSs', curto: 'OSs', icone: ClipboardList, descricao: 'Segue o andamento das ordens de serviço até a conclusão.', acessos: 8, estado: 'novo', ativo: true },

  { id: 'automacao', categoria: 'automacao', nome: 'Automação', curto: 'Automação', icone: Cog, descricao: 'Agenda e executa rotinas automáticas sem intervenção manual.', acessos: 3, estado: 'estavel', ativo: true },
  { id: 'coleta', categoria: 'automacao', nome: 'Coleta de Dados', curto: 'Coleta', icone: Database, descricao: 'Reúne dados de várias fontes para análises e relatórios.', acessos: 2, estado: 'estavel', ativo: true },
  { id: 'inteligencia', categoria: 'automacao', nome: 'Inteligência Organizacional', curto: 'Inteligência', icone: Network, descricao: 'Mapeia estruturas, pessoas e relações da organização.', acessos: 4, estado: 'dev', ativo: false },
  { id: 'verificacao', categoria: 'automacao', nome: 'Verificação de Cadastro', curto: 'Verificação', icone: BadgeCheck, descricao: 'Confere dados cadastrais e aponta divergências para correção.', acessos: 5, estado: 'novo', ativo: true },
];

export const MODULOS_LIBERAVEIS = MODULOS.filter((modulo) => !modulo.livre);
export const modulosPorId = Object.fromEntries(MODULOS.map((modulo) => [modulo.id, modulo]));

export const ESTADOS = {
  estavel: { rotulo: 'Estável', tom: 'ok' },
  beta: { rotulo: 'Beta', tom: 'info' },
  novo: { rotulo: 'Novo', tom: 'roxo' },
  dev: { rotulo: 'Em desenvolvimento', tom: 'aviso' },
};

// Grupos de acesso. tom: azul | roxo | verde | laranja | rosa
export const GRUPOS_ACESSO = [
  { id: 'operacao', nome: 'Operação', descricao: 'Equipe que trata as solicitações no dia a dia.', tom: 'azul', icone: Workflow, modulos: ['operacao', 'painel', 'lote', 'oss'] },
  { id: 'implantacao', nome: 'Implantação', descricao: 'Quem monta e coloca novos fluxos no ar.', tom: 'roxo', icone: Rocket, modulos: ['implantacao', 'automacao', 'verificacao'] },
  { id: 'monitoracao', nome: 'Monitoração', descricao: 'Acompanha a saúde do ambiente e das integrações.', tom: 'verde', icone: HeartPulse, modulos: ['monitoracao', 'api', 'saude', 'oss'] },
  { id: 'auditoria', nome: 'Auditoria', descricao: 'Confere conformidade e qualidade dos processos.', tom: 'laranja', icone: ClipboardCheck, modulos: ['auditoria', 'painel', 'coleta'] },
  { id: 'administracao', nome: 'Administração', descricao: 'Suporte com visão ampla do ambiente, sem ser administrador.', tom: 'rosa', icone: ShieldCheck, modulos: ['operacao', 'painel', 'auditoria', 'monitoracao', 'api', 'saude', 'inteligencia'] },
];
export const grupoPorId = Object.fromEntries(GRUPOS_ACESSO.map((grupo) => [grupo.id, grupo]));

// Usuários. grupo: id de grupo ou null (Personalizado). Administrador ignora o grupo e vê todos os módulos.
export const USUARIOS = [
  { login: 'gustavo.berreto', nome: 'Gustavo Barreto', email: 'gustavo.berreto@empresa.com.br', perfil: 'admin', grupo: null, ativo: true, criado: '12/03/2025', eu: true },
  { login: 'douglas.martins', nome: 'Douglas Martins', email: 'douglas.martins@empresa.com.br', perfil: 'admin', grupo: null, ativo: true, criado: '12/03/2025' },
  { login: 'matheus.arsenes', nome: 'Matheus Arsenes', email: 'matheus.arsenes@teste.iacto', perfil: 'usuario', grupo: null, modulos: ['auditoria'], ativo: true, criado: '22/12/2026' },
  { login: 'isis.almeida', nome: 'Isis Almeida', email: 'isis.almeida@empresa.com.br', perfil: 'usuario', grupo: 'implantacao', ativo: true, criado: '21/04/2025' },
  { login: 'marina.souza', nome: 'Marina Souza', email: 'marina.souza@empresa.com.br', perfil: 'usuario', grupo: 'operacao', ativo: true, criado: '02/05/2025' },
  { login: 'carlos.lima', nome: 'Carlos Lima', email: 'carlos.lima@empresa.com.br', perfil: 'usuario', grupo: 'monitoracao', ativo: true, criado: '19/05/2025' },
  { login: 'fernanda.rocha', nome: 'Fernanda Rocha', email: 'fernanda.rocha@empresa.com.br', perfil: 'usuario', grupo: 'auditoria', ativo: true, criado: '03/06/2025' },
  { login: 'rafael.nunes', nome: 'Rafael Nunes', email: 'rafael.nunes@empresa.com.br', perfil: 'usuario', grupo: null, modulos: ['painel', 'oss'], ativo: true, criado: '17/06/2025' },
  { login: 'juliana.prado', nome: 'Juliana Prado', email: 'juliana.prado@empresa.com.br', perfil: 'usuario', grupo: 'operacao', ativo: true, criado: '08/07/2025' },
  { login: 'bruno.teixeira', nome: 'Bruno Teixeira', email: 'bruno.teixeira@empresa.com.br', perfil: 'usuario', grupo: 'implantacao', ativo: false, criado: '25/07/2025' },
  { login: 'patricia.alves', nome: 'Patrícia Alves', email: 'patricia.alves@empresa.com.br', perfil: 'usuario', grupo: 'administracao', ativo: true, criado: '11/08/2025' },
  { login: 'thiago.mendes', nome: 'Thiago Mendes', email: 'thiago.mendes@empresa.com.br', perfil: 'usuario', grupo: 'monitoracao', ativo: true, criado: '29/08/2025' },
  { login: 'larissa.campos', nome: 'Larissa Campos', email: 'larissa.campos@empresa.com.br', perfil: 'usuario', grupo: 'administracao', ativo: false, criado: '15/09/2025' },
];

// Módulos que a pessoa realmente enxerga (administrador vê todos; grupo manda; senão, os personalizados).
export function modulosDoUsuario(usuario) {
  if (usuario.perfil === 'admin') return MODULOS_LIBERAVEIS.map((modulo) => modulo.id);
  if (usuario.grupo) return grupoPorId[usuario.grupo].modulos;
  return usuario.modulos || [];
}

export const usuariosDoGrupo = (grupoId) => USUARIOS.filter((usuario) => usuario.perfil !== 'admin' && usuario.grupo === grupoId);

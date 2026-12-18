// DADOS DE EXEMPLO · Atividades recentes (Administração). Registro ilustrativo do que as pessoas fizeram no IACTO.
// Tudo fixo: nenhuma chamada de servidor. tipo: acesso | consulta | configuracao | usuarios | exportacao | tarefas. resultado: ok | falha.
import { Download, KeyRound, LayoutGrid, ListChecks, Search, Settings2, UserCog } from 'lucide-react';

export const TIPOS_ATIVIDADE = {
  acesso: { rotulo: 'Acesso', tom: 'info', icone: KeyRound },
  consulta: { rotulo: 'Consulta', tom: 'roxo', icone: Search },
  configuracao: { rotulo: 'Configuração', tom: 'aviso', icone: Settings2 },
  usuarios: { rotulo: 'Usuários', tom: 'ok', icone: UserCog },
  exportacao: { rotulo: 'Exportação', tom: 'neutro', icone: Download },
  tarefas: { rotulo: 'Tarefas', tom: 'info', icone: ListChecks },
};

export const ICONE_PADRAO = LayoutGrid;

export const ATIVIDADES = [
  { id: 1, tipo: 'acesso', usuario: 'Gustavo Barreto', modulo: 'IACTO', acao: 'Entrou no IACTO', detalhe: 'Login local com sessão aberta no navegador.', quando: 'Hoje, 15:42', ip: '10.12.4.21', resultado: 'ok' },
  { id: 2, tipo: 'consulta', usuario: 'Gustavo Barreto', modulo: 'Verificação de Cadastro', acao: 'Verificou um cadastro por CPF', detalhe: '5 ambientes consultados · 1 cadastro encontrado.', quando: 'Hoje, 15:38', ip: '10.12.4.21', resultado: 'ok' },
  { id: 3, tipo: 'tarefas', usuario: 'Isis Almeida', modulo: 'Organização de Tarefas', acao: 'Aceitou o convite do quadro “Projeto de Melhoria”', detalhe: 'Entrou como Editor.', quando: 'Hoje, 15:21', ip: '10.12.4.37', resultado: 'ok' },
  { id: 4, tipo: 'acesso', usuario: 'Carlos Lima', modulo: 'IACTO', acao: 'Tentativa de login recusada', detalhe: 'Senha incorreta (2ª tentativa seguida).', quando: 'Hoje, 14:57', ip: '10.12.5.9', resultado: 'falha' },
  { id: 5, tipo: 'usuarios', usuario: 'Gustavo Barreto', modulo: 'Administração', acao: 'Alterou o grupo de Juliana Prado', detalhe: 'De “Operação” para “Implantação”.', quando: 'Hoje, 14:30', ip: '10.12.4.21', resultado: 'ok' },
  { id: 6, tipo: 'consulta', usuario: 'Marina Souza', modulo: 'Acompanhamento de OSs', acao: 'Consultou o painel de OSs', detalhe: 'Serviço “Alvará” · 312 OSs no período.', quando: 'Hoje, 13:48', ip: '10.12.4.52', resultado: 'ok' },
  { id: 7, tipo: 'exportacao', usuario: 'Isis Almeida', modulo: 'Inteligência Organizacional', acao: 'Exportou a estrutura organizacional', detalhe: 'Arquivo CSV com 1.204 linhas.', quando: 'Hoje, 11:16', ip: '10.12.4.37', resultado: 'ok' },
  { id: 8, tipo: 'configuracao', usuario: 'Gustavo Barreto', modulo: 'Administração', acao: 'Salvou a conexão com o ACTO', detalhe: 'Ambiente “ACTO (Padrão)” · conta de serviço atualizada.', quando: 'Hoje, 10:02', ip: '10.12.4.21', resultado: 'ok' },
  { id: 9, tipo: 'consulta', usuario: 'Thiago Mendes', modulo: 'Verificação de Cadastro', acao: 'Consulta não concluída', detalhe: 'Ambiente “CREA-SP” não respondeu a tempo.', quando: 'Ontem, 17:44', ip: '10.12.5.18', resultado: 'falha' },
  { id: 10, tipo: 'tarefas', usuario: 'Gustavo Barreto', modulo: 'Organização de Tarefas', acao: 'Criou o quadro “Projeto de Melhoria”', detalhe: 'Quadro compartilhado · 2 participantes.', quando: 'Ontem, 16:05', ip: '10.12.4.21', resultado: 'ok' },
  { id: 11, tipo: 'configuracao', usuario: 'Gustavo Barreto', modulo: 'Administração', acao: 'Programou o aviso prévio de atualização', detalhe: 'Contagem de 15 minutos para a atualização.', quando: 'Ontem, 15:31', ip: '10.12.4.21', resultado: 'ok' },
  { id: 12, tipo: 'usuarios', usuario: 'Gustavo Barreto', modulo: 'Administração', acao: 'Desativou o usuário Bruno Teixeira', detalhe: 'Acesso removido; dados mantidos.', quando: 'Ontem, 11:09', ip: '10.12.4.21', resultado: 'ok' },
  { id: 13, tipo: 'acesso', usuario: 'Patrícia Alves', modulo: 'IACTO', acao: 'Saiu do IACTO', detalhe: 'Sessão encerrada pelo botão Sair.', quando: 'Ontem, 09:12', ip: '10.12.5.44', resultado: 'ok' },
];

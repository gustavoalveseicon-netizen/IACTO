// DADOS DE EXEMPLO · Documentação da API (Administração). Baseado nos documentos "Referência da API interna do IACTO"
// e "APIs do ACTO". Tudo fixo e ilustrativo: a tela não chama nenhum desses endpoints.
import { Building2, FileText, KeyRound, LayoutGrid, ScrollText, Server, ShieldCheck, Workflow } from 'lucide-react';

export const DOCUMENTOS = [
  { id: 'interna', titulo: 'Referência da API interna do IACTO', descricao: 'Todas as rotas do servidor do IACTO: sessão, administração, login ACTO, operação, logs e alertas.', formato: 'Markdown', atualizado: '10/12/2026', icone: Server, tom: 'azul' },
  { id: 'acto', titulo: 'APIs do ACTO', descricao: 'Como o IACTO usa as APIs do ACTO, autenticação, endpoints mais usados e armadilhas conhecidas.', formato: 'Markdown', atualizado: '04/12/2026', icone: FileText, tom: 'roxo' },
  { id: 'arquitetura', titulo: 'Arquitetura de produção', descricao: 'Visão dos componentes, ambientes e do caminho de uma requisição até o ACTO. Somente administradores.', formato: 'PDF', atualizado: '28/11/2026', icone: ShieldCheck, tom: 'verde' },
];

// Cada grupo vira um bloco recolhível. metodo: GET | POST | PUT | DELETE.
export const GRUPOS_API = [
  {
    id: 'sessao', titulo: 'Sessão', descricao: 'Entrar, sair e consultar quem está logado.', icone: KeyRound,
    rotas: [
      { metodo: 'GET', caminho: '/health', descricao: 'Verifica se o servidor está no ar.' },
      { metodo: 'POST', caminho: '/api/siga/login', descricao: 'Abre a sessão do IACTO com usuário e senha.' },
      { metodo: 'POST', caminho: '/api/siga/logout', descricao: 'Encerra a sessão atual.' },
      { metodo: 'GET', caminho: '/api/siga/me', descricao: 'Devolve a pessoa logada, o perfil e os módulos liberados.' },
      { metodo: 'POST', caminho: '/api/siga/change-password', descricao: 'Troca a senha da conta local.' },
    ],
  },
  {
    id: 'administracao', titulo: 'Administração', descricao: 'Usuários, módulos e configurações (somente administradores).', icone: ShieldCheck,
    rotas: [
      { metodo: 'GET', caminho: '/api/admin/users', descricao: 'Lista os usuários cadastrados.' },
      { metodo: 'POST', caminho: '/api/admin/users', descricao: 'Cria um usuário com perfil, grupo e módulos.' },
      { metodo: 'PUT', caminho: '/api/admin/users/{id}', descricao: 'Altera dados, perfil, status ou módulos de um usuário.' },
      { metodo: 'DELETE', caminho: '/api/admin/users/{id}', descricao: 'Exclui um usuário (nunca a própria conta).' },
      { metodo: 'GET', caminho: '/api/admin/modules', descricao: 'Lista o catálogo de módulos.' },
      { metodo: 'GET', caminho: '/api/admin/settings', descricao: 'Lê as configurações gerais, como a IA compartilhada.' },
      { metodo: 'PUT', caminho: '/api/admin/settings', descricao: 'Grava as configurações gerais.' },
    ],
  },
  {
    id: 'login-acto', titulo: 'Login ACTO', descricao: 'Autenticação nos ambientes do ACTO.', icone: Building2,
    rotas: [
      { metodo: 'POST', caminho: '/api/auth/login', descricao: 'Entra no ambiente ACTO escolhido e devolve os clientes.' },
      { metodo: 'POST', caminho: '/api/acto/select-client', descricao: 'Escolhe o cliente que será consultado.' },
      { metodo: 'GET', caminho: '/api/auth/status', descricao: 'Mostra se a sessão ACTO continua válida.' },
      { metodo: 'POST', caminho: '/api/auth/auto-login', descricao: 'Refaz o login ACTO com a credencial guardada na sessão.' },
    ],
  },
  {
    id: 'operacao', titulo: 'Operação', descricao: 'Serviços, consultas e integrações das solicitações.', icone: Workflow,
    rotas: [
      { metodo: 'POST', caminho: '/api/operacao/login', descricao: 'Abre a sessão de operação no ACTO.' },
      { metodo: 'POST', caminho: '/api/operacao/cliente', descricao: 'Define o cliente da operação.' },
      { metodo: 'GET', caminho: '/api/operacao/servicos', descricao: 'Lista os serviços do catálogo do cliente.' },
      { metodo: 'POST', caminho: '/api/operacao/consultar', descricao: 'Consulta solicitações com filtros.' },
      { metodo: 'GET', caminho: '/api/operacao/abertura/{codCatalogo}', descricao: 'Devolve o formulário de abertura de um serviço.' },
      { metodo: 'GET', caminho: '/api/operacao/fluxo/{seqFluxo}/{codCatalogo}', descricao: 'Devolve as etapas do fluxo de um serviço.' },
      { metodo: 'POST', caminho: '/api/operacao/integracao', descricao: 'Executa uma integração em uma solicitação.' },
      { metodo: 'POST', caminho: '/api/operacao/integracao/lote', descricao: 'Executa a integração em várias solicitações.' },
    ],
  },
  {
    id: 'validador', titulo: 'Validador', descricao: 'Consultas salvas e agendador.', icone: LayoutGrid,
    rotas: [
      { metodo: 'GET', caminho: '/api/queries', descricao: 'Lista as consultas salvas.' },
      { metodo: 'POST', caminho: '/api/queries', descricao: 'Cria uma consulta.' },
      { metodo: 'PUT', caminho: '/api/queries/{id}', descricao: 'Altera uma consulta.' },
      { metodo: 'DELETE', caminho: '/api/queries/{id}', descricao: 'Exclui uma consulta.' },
      { metodo: 'POST', caminho: '/api/queries/{id}/run', descricao: 'Executa uma consulta agora.' },
      { metodo: 'GET', caminho: '/api/scheduler/status', descricao: 'Mostra o estado do agendador.' },
    ],
  },
  {
    id: 'logs', titulo: 'Logs e falhas', descricao: 'Registros do sistema e envio ao destino.', icone: ScrollText,
    rotas: [
      { metodo: 'GET', caminho: '/api/logs', descricao: 'Consulta os registros.' },
      { metodo: 'GET', caminho: '/api/logs/export.csv', descricao: 'Exporta os registros em CSV.' },
      { metodo: 'GET', caminho: '/api/admin/conexao/logs/falhas', descricao: 'Consulta as falhas detalhadas, com filtros.' },
      { metodo: 'PUT', caminho: '/api/admin/conexao/logs-destino', descricao: 'Grava o destino de envio de logs.' },
      { metodo: 'POST', caminho: '/api/admin/conexao/logs-destino/testar', descricao: 'Envia um evento de teste ao destino.' },
      { metodo: 'POST', caminho: '/api/admin/conexao/logs-destino/enviar', descricao: 'Envia agora os eventos pendentes.' },
    ],
  },
];

export const ARMADILHAS = [
  { titulo: 'Erro 500 em escrita', texto: 'Quase sempre é o formato do payload, não o servidor. Compare com uma chamada que funciona.' },
  { titulo: 'Paginação', texto: 'Só confie no resultado depois de provar que a segunda página existe e traz dados diferentes.' },
  { titulo: 'Campo vazio em 100% dos registros', texto: 'Costuma indicar caminho errado do campo, não ausência de dado.' },
  { titulo: 'Lentidão em Osasco', texto: 'O ambiente responde devagar: aumente o tempo limite antes de concluir que houve falha.' },
];

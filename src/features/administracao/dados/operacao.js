// DADOS DE EXEMPLO · seções de operação da Administração (aviso prévio, conexão com o ACTO, logs e senha). Nada vem de servidor.

export const AMBIENTES_ACTO = [
  { id: 'padrao', nome: 'ACTO (Padrão)', endereco: 'acto.exemplo.com.br', estado: 'ok', ultimoLogin: 'Hoje, 03:00', estruturas: 1842, carga: { estado: 'ok', horario: 'Hoje, 03:04', duracao: '4 min 12 s' } },
  { id: 'manaus', nome: 'Prefeitura Municipal de Manaus', endereco: 'manaus.acto.exemplo.com.br', estado: 'ok', ultimoLogin: 'Hoje, 03:01', estruturas: 926, carga: { estado: 'ok', horario: 'Hoje, 03:09', duracao: '2 min 47 s' } },
  { id: 'ribeirao', nome: 'Prefeitura Municipal de Ribeirão das Neves', endereco: 'ribeiraodasneves.acto.exemplo.com.br', estado: 'aviso', ultimoLogin: 'Ontem, 03:02', estruturas: 413, carga: { estado: 'aviso', horario: 'Ontem, 03:11', duracao: '1 min 58 s' } },
  { id: 'crea', nome: 'CREA-SP', endereco: 'creasp.acto.exemplo.com.br', estado: 'ok', ultimoLogin: 'Hoje, 03:02', estruturas: 1275, carga: { estado: 'ok', horario: 'Hoje, 03:14', duracao: '3 min 36 s' } },
  { id: 'interno', nome: 'ACTO (Interno V2)', endereco: 'v2.interno.acto.exemplo.com.br', estado: 'ok', ultimoLogin: 'Hoje, 03:03', estruturas: 588, carga: { estado: 'ok', horario: 'Hoje, 03:17', duracao: '1 min 41 s' } },
];

export const FALHAS_RECENTES = [
  { id: 1, titulo: 'Tempo esgotado ao consultar a OS 48213', origem: 'Acompanhamento de OSs', horario: 'Hoje, 13:42', tom: 'erro', nivel: 'Erro' },
  { id: 2, titulo: 'Resposta inesperada do ACTO (HTTP 502)', origem: 'Verificação de Cadastro', horario: 'Hoje, 12:15', tom: 'erro', nivel: 'Erro' },
  { id: 3, titulo: 'Reenvio do lote de eventos necessário', origem: 'Envio de logs', horario: 'Hoje, 09:03', tom: 'aviso', nivel: 'Alerta' },
  { id: 4, titulo: 'Sessão expirada durante o upload de anexo', origem: 'Organização de Tarefas', horario: 'Ontem, 17:48', tom: 'aviso', nivel: 'Alerta' },
];

export const statusOs = [
  { codigo: -2, nome: 'Todos os status' },
  { codigo: -1, nome: 'Pendente / Em atendimento' },
  { codigo: 0, nome: 'Pendente' },
  { codigo: 1, nome: 'Em atendimento' },
  { codigo: 2, nome: 'Finalizado' },
  { codigo: 3, nome: 'Cancelado' },
];

export function nomeStatus(valor) {
  if (valor == null || (typeof valor === 'string' && !valor.trim())) return 'Não informado';
  if (!['string', 'number'].includes(typeof valor)) return 'Formato de status não suportado';
  const codigo = String(valor).trim();
  const status = statusOs.find(item => item.codigo >= 0 && String(item.codigo) === codigo);
  return status ? status.nome : String(valor);
}

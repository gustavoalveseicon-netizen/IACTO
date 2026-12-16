import { normalizarNome } from './validacao.js';

const MAX_PESSOAS = 25;

// Estado de um conjunto de clientes de UM ambiente. `clientes` = resultados por cliente
// ({ nome, estado, motivo, correspondencias, parcial }). Função pura, usada pelo servidor e pela tela.
export function agregarClientes(clientes, tipo) {
  const achados = clientes.flatMap((cliente) => (cliente.correspondencias || []).map((pessoa) => ({ cliente: cliente.nome, ...pessoa })));
  const identidades = new Set(achados.map((pessoa) => `${normalizarNome(pessoa.nome)}|${pessoa.cpf !== '—' ? pessoa.cpf : pessoa.email}`));
  const semResposta = clientes.filter((cliente) => cliente.estado === 'nao_verificado').length;
  const parcial = clientes.some((cliente) => cliente.parcial) || (achados.length > 0 && semResposta > 0);

  if (achados.length) {
    const ambigua = tipo === 'nome' && identidades.size > 1;
    let motivo;
    if (ambigua) motivo = 'Mais de uma pessoa corresponde ao nome. Confirme com CPF ou e-mail antes de concluir qualquer coisa.';
    else if (tipo === 'nome') motivo = 'Correspondência por nome; só o CPF ou o e-mail confirmam a identidade.';
    else motivo = `Correspondência por ${tipo === 'cpf' ? 'CPF' : 'e-mail'}.`;
    if (parcial) motivo += ' A consulta ficou parcial: alguns clientes ou estruturas não responderam.';
    return { estado: ambigua ? 'revisar' : 'encontrado', motivo, parcial, correspondencias: achados.slice(0, MAX_PESSOAS), totalCorrespondencias: achados.length };
  }
  if (clientes.length && clientes.every((cliente) => cliente.estado === 'nao_encontrado')) {
    return { estado: 'nao_encontrado', motivo: 'Consulta concluída em todos os clientes, sem correspondência.', parcial: false, correspondencias: [], totalCorrespondencias: 0 };
  }
  return {
    estado: 'nao_verificado',
    motivo: 'A consulta não foi concluída em todos os clientes ou estruturas; nenhuma conclusão sobre o cadastro. Tente novamente.',
    parcial: true, correspondencias: [], totalCorrespondencias: 0,
  };
}

// Estado exibido para um cliente isolado (inclui "revisar" quando o nome traz mais de uma pessoa).
export function estadoDoCliente(cliente, tipo) {
  return cliente.estado === 'nao_verificado' ? 'nao_verificado' : agregarClientes([cliente], tipo).estado;
}

// Resultado de um ambiente a partir do que a tela recebeu: `dados` = { fase, resultado, clientes: { id: {...} } }.
// null enquanto ainda há consulta em andamento.
export function resultadoDoAmbiente(dados, tipo) {
  if (!dados) return null;
  const clientes = Object.values(dados.clientes || {});
  if (dados.resultado && (!clientes.length || dados.resultado.estado === 'acesso_necessario')) return dados.resultado;
  if (dados.fase === 'consultando' || clientes.some((cliente) => cliente.fase === 'consultando')) return null;
  if (!clientes.length) return dados.resultado || null;
  return { ambiente: dados.resultado?.ambiente, grupos: dados.resultado?.grupos, ...agregarClientes(clientes.map((cliente) => cliente.resultado), tipo) };
}

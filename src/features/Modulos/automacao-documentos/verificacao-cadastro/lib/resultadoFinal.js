import { estadoDoCliente } from './agregacao.js';
import { ESTADOS, resumirResultados } from './validacao.js';

const estadoVisual = (estado) => ESTADOS[estado] || ESTADOS.nao_verificado;

// Resultado final de uma verificação, pronto para exibir (popup e fim da página). Função pura.
// `estado` = estado por ambiente vindo de useConsultas; `resultados` = resultado agregado por ambiente.
export function montarResultadoFinal({ ambientes, estado, resultados, tipo, rotuloDe }) {
  const lista = ambientes.map((chave) => {
    const resultado = resultados[chave];
    const visual = estadoVisual(resultado?.estado);
    const clientes = Object.values(estado[chave]?.clientes || {}).map((cliente) => {
      const estadoCliente = cliente.resultado ? estadoDoCliente(cliente.resultado, tipo) : 'nao_verificado';
      return {
        id: cliente.id,
        nome: cliente.nome,
        estado: estadoCliente,
        rotuloEstado: estadoVisual(estadoCliente).rotulo,
        tom: estadoVisual(estadoCliente).tom,
        motivo: cliente.resultado?.motivo || '',
        pessoas: cliente.resultado?.correspondencias || [],
      };
    });
    return {
      chave, rotulo: rotuloDe(chave), estado: resultado?.estado || 'nao_verificado',
      rotuloEstado: visual.rotulo, tom: visual.tom, motivo: resultado?.motivo || '', clientes,
    };
  });
  return {
    contagem: resumirResultados(ambientes, resultados),
    ambientes: lista,
    totalPessoas: lista.reduce((soma, ambiente) => soma + ambiente.clientes.reduce((parcial, cliente) => parcial + cliente.pessoas.length, 0), 0),
  };
}

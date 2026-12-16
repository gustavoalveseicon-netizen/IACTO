import { request, ErroApi } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

// Nome usado pelas telas portadas do IACTO original.
export const ErroHttp = ErroApi;

const ROTA = '/api/inteligencia/acto';

// Leitura (GET) no ACTO pela sessão do usuário. `caminho` pode trazer a query string
// (`/api/Estrutura/Pesquisar?estrutura=`); o servidor só aceita caminhos da lista permitida.
// Resposta com result:false vira erro, nunca lista vazia.
export async function actoGet(sessao, caminho, { signal, timeoutMs = 60000 } = {}) {
  const [rota, texto = ''] = caminho.split('?');
  const consulta = Object.fromEntries(new URLSearchParams(texto));
  const dados = await request(ROTA, {
    method: 'POST', token: sessao.token, signal, timeoutMs,
    body: { metodo: 'GET', caminho: rota, ...(Object.keys(consulta).length ? { consulta } : {}) },
  });
  if (dados && dados.result === false) throw new ErroHttp(dados.message || 'O ACTO recusou a consulta.', 422);
  return dados;
}

// Chamada de escrita (POST/PUT/DELETE). Devolve a resposta bruta do ACTO; quem chama decide o que é
// recusa (ErroHttp 4xx) e o que é incerteza (rede, tempo esgotado, 5xx).
export function actoEnviar(sessao, metodo, caminho, { consulta, corpo, signal, timeoutMs = 45000 } = {}) {
  return request(ROTA, {
    method: 'POST', token: sessao.token, signal, timeoutMs,
    body: { metodo, caminho, ...(consulta ? { consulta } : {}), ...(corpo !== undefined ? { corpo } : {}) },
  });
}

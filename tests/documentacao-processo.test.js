import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { criarApp } from '../server/app.js';
import { baixarDocumentacao, baixarMapaProcesso } from '../src/features/Modulos/qualidade-configuracao/auditoria/mini-modulos/documentacao-processo/documentacaoPdf.js';

function actoDeTeste() {
  const chamadas = [];
  return {
    chamadas,
    async entrar(username, password, ambiente) {
      return {
        ambiente, refreshToken: 'refresh', bearerToken: 'bearer', codUsuario: '9',
        clientes: [{ id: 8, valor: 8, nome: 'Cliente fictício' }], clientId: null, preScoped: false,
      };
    },
    async selecionarCliente(sessao, clientId) {
      sessao.clientId = String(clientId);
    },
    async consultar(sessao, caminho, metodo, corpo, signal) {
      signal?.throwIfAborted();
      chamadas.push({ cliente: sessao.clientId, caminho, metodo, corpo });
      const url = new URL(caminho, 'http://localhost');
      let data = [];
      if (url.pathname === '/api/Catalogo/ObterCatalogoServico') {
        data = [{ codCatalogo: 7, nome: 'Serviço fictício', ativo: 1 }];
      } else if (url.pathname === '/api/Catalogo/PesquisarCatalogosTreeView') {
        data = [{ id: 10, label: 'Portal', tipo: 0, children: [{ id: 11, label: 'Obras', tipo: 0,
          children: [{ codCatalogo: 7, label: 'Serviço fictício', tipo: 1, ativo: 1 }] }] }];
      } else if (url.pathname === '/api/Fluxo/PesquisarServicosFluxoPrimeiros') {
        data = [{ codFluxo: 3, nome: 'Fluxo fictício', servicos: [{ codCatalogo: 7, nome: 'Serviço fictício' }] }];
      } else if (url.pathname === '/api/Fluxo/Pesquisar') {
        data = { codFluxo: 3, nome: 'Fluxo fictício', descricao: 'Fluxo de teste',
          etapas: [{ codEtapa: 31, nome: 'Abertura', sequencia: 1, codFormulario: 90 }] };
      } else if (url.pathname === '/api/Etapa/Carregar') {
        data = {
          codEtapa: 31, codFormulario: 90,
          estruturasAdm: [{ nome: 'Equipe' }], estruturasExe: [],
          estruturasInteiroTeor: [{ nome: 'Acompanhamento' }],
          GruposAdm: [{ nome: 'Grupo administrativo' }], GruposExe: [],
          EtapaAcoes: [{ nome: 'Concluir' }],
        };
      } else if (url.pathname === '/api/Formulario/PesquisarFormularioCodigo') {
        data = { codFormulario: 90, nome: 'Formulário fictício' };
      } else if (url.pathname === '/api/Formulario/PesquisarCamposComValor') {
        data = [{ codFormularioCampo: 901, nome: 'DESCRICAO', legenda: 'Descrição', valor: 'valor sensível de teste' }];
      } else if (url.pathname === '/api/Formulario/PesquisarCampos') {
        data = [{
          codFormularioCampo: 901, nome: 'DESCRICAO', legenda: 'Descrição',
          mandatoryActo: 1, mandatoryPortal: 0, mask: '999', minlength: 2,
          maxlength: 120, habilitado: 1, ordenacao: 4, ocultarPdf: 1,
          tipoObterValor: 2, tipoValorInicial: 1, valorInicial: 'valor inicial confidencial',
        }];
      } else if (url.pathname === '/api/Etapa/ObterEtapaAcoes') {
        data = [
          {
            codGrupoRegra: 12, nome: 'Aprovar', codEtapaDestino: 32,
            regras: [{ codRegra: 3, condicao: 1, descValor: 'Aprovado', codEtapaDestino: 32 }],
          },
          {
            codGrupoRegra: 12, nome: 'Aprovar', codEtapaDestino: 32,
            regras: [{ codRegra: 3, condicao: 1, descValor: 'Aprovado', codEtapaDestino: 32 }],
          },
          { nome: 'Concluir', codEtapaDestino: 0, etapaSeguinteFim: 1, regras: [] },
        ];
      } else if (url.pathname === '/api/CartaServico/ObterCartaServico') {
        data = {
          codCarta: 2,
          cartaServico: [
            { campo: 'descricao', legenda: 'Descrição', valor: 'Serviço de teste' },
            { campo: 'contato_RG', legenda: 'Documento pessoal', valor: 'dado confidencial' },
            { campo: 'email', legenda: 'E-mail', valor: 'privado@exemplo.test' },
          ],
        };
      } else if (url.pathname === '/api/Integracao/pesquisarIntegracoesMapeamento') {
        data = [{ codMapeamentoIntegracao: 4, codIntegracao: 5, nome: 'Consulta de teste', tipoExecucao: 2 }];
      } else if (url.pathname === '/api/Integracao/pesquisarMapeamentosParametroPorIntegracao') {
        data = [{
          ordem: 1, parametroHttp: 'descricao', codFormularioCampo: 901,
          entrada: 1, saida: 0, valorFixo: 'segredo de integração',
        }];
      }
      return { result: true, data };
    },
  };
}

async function criarServidor(t) {
  const acto = actoDeTeste();
  const handler = criarApp({ acto });
  const server = createServer(handler);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  t.after(async () => {
    handler.fechar();
    await new Promise((resolve) => server.close(resolve));
  });
  const base = `http://127.0.0.1:${server.address().port}`;
  const login = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'operador', password: 'ficticia', destino: 'acto' }),
  });
  const { token } = await login.json();
  const headers = { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' };
  await fetch(`${base}/api/auth/select-client`, { method: 'POST', headers, body: JSON.stringify({ clientId: 8 }) });
  return { acto, base, headers };
}

test('Documentação lista serviços, categorias e fluxos reais do cliente autenticado', async (t) => {
  const { acto, base, headers } = await criarServidor(t);
  const resposta = await fetch(`${base}/api/documentacao-processo/catalogo`, { headers });
  assert.equal(resposta.status, 200);
  const resultado = await resposta.json();
  assert.equal(resultado.cliente, 'Cliente fictício');
  assert.deepEqual(resultado.servicos.map(({ codCatalogo, nome, codFluxo }) => ({ codCatalogo, nome, codFluxo })),
    [{ codCatalogo: 7, nome: 'Serviço fictício', codFluxo: 3 }]);
  assert.deepEqual(resultado.categorias, [{ id: '10', nome: 'Portal' }]);
  assert.equal(resultado.subcategorias[0].nome, 'Obras');
  assert.equal(acto.chamadas.every((chamada) => chamada.cliente === '8'), true);
});

test('Documentação coleta configurações sem devolver valores de campos e confirma carta no ACTO', async (t) => {
  const { base, headers } = await criarServidor(t);
  const resposta = await fetch(`${base}/api/documentacao-processo/gerar`, {
    method: 'POST', headers,
    body: JSON.stringify({ tipo: 'documentacao', servicos: [{ codCatalogo: 7, codFluxo: 3, nome: 'Serviço fictício' }] }),
  });
  assert.equal(resposta.status, 200);
  const corpo = await resposta.text();
  assert.doesNotMatch(corpo, /valor sensível de teste/);
  assert.doesNotMatch(corpo, /dado confidencial|privado@exemplo\.test/);
  assert.doesNotMatch(corpo, /segredo de integração/);
  const resultado = JSON.parse(corpo).resultados[0];
  assert.equal(resultado.etapas[0].nomeFormulario, 'Formulário fictício');
  assert.equal(resultado.etapas[0].campos[0].obrigatorio, true);
  assert.equal(resultado.etapas[0].campos[0].obrigatorioActo, true);
  assert.equal(resultado.etapas[0].campos[0].obrigatorioPortal, false);
  assert.equal(resultado.etapas[0].campos[0].mascara, '999');
  assert.equal(resultado.etapas[0].campos[0].comprimentoMaximo, 120);
  assert.equal(resultado.etapas[0].campos[0].ocultarNoPdf, true);
  assert.equal(resultado.etapas[0].campos[0].possuiValorInicial, true);
  assert.equal(JSON.stringify(resultado.etapas[0]).includes('valor inicial confidencial'), false);
  assert.equal(resultado.etapas[0].colecoesEtapa.GruposAdm.nomes[0], 'Grupo administrativo');
  assert.equal(resultado.etapas[0].colecoesEtapa.estruturasInteiroTeor.nomes[0], 'Acompanhamento');
  assert.equal(resultado.etapas[0].integracoes[0].tipoExecucao, 2);
  assert.equal(resultado.etapas[0].integracoes[0].parametros[0].possuiValorFixo, true);
  assert.deepEqual(resultado.carta.campos, [{ nome: 'Descrição', valor: 'Serviço de teste' }]);
});

test('Mapa do processo usa as ações e os finais retornados pelo ACTO', async (t) => {
  const { acto, base, headers } = await criarServidor(t);
  const resposta = await fetch(`${base}/api/documentacao-processo/gerar`, {
    method: 'POST', headers,
    body: JSON.stringify({ tipo: 'processo', servicos: [{ codCatalogo: 7, codFluxo: 3 }] }),
  });
  assert.equal(resposta.status, 200);
  const resultado = (await resposta.json()).resultados[0];
  assert.equal(resultado.etapas[0].acoes.length, 2);
  assert.equal(resultado.etapas[0].acoes[0].nome, 'Aprovar');
  assert.deepEqual(resultado.etapas[0].acoes[0].destinos, [32]);
  assert.equal(resultado.etapas[0].acoes[0].condicaoTexto, 'Aprovado');
  assert.equal(resultado.etapas[0].acoes[1].nome, 'Concluir');
  assert.equal(resultado.etapas[0].acoes[1].finalizaFluxo, true);
  assert.equal(resultado.etapas[0].campos[0].mascara, '999');
  assert.equal(resultado.etapas[0].colecoesEtapa.GruposAdm.nomes[0], 'Grupo administrativo');
  assert.equal(resultado.etapas[0].integracoes[0].parametros[0].possuiValorFixo, true);
  assert.equal(acto.chamadas.some(({ caminho }) => caminho.startsWith('/api/Fluxo/ObterCopiaCampo')), true);
  assert.doesNotMatch(JSON.stringify(resultado), /valor sensível de teste|valor inicial confidencial|segredo de integração/);
  assert.equal(resultado.carta, null);
});

test('Documentação rejeita seleções acima do limite e vínculos de fluxo falsos', async (t) => {
  const { base, headers } = await criarServidor(t);
  const acimaDoLimite = await fetch(`${base}/api/documentacao-processo/gerar`, {
    method: 'POST', headers,
    body: JSON.stringify({ tipo: 'processo', servicos: Array.from({ length: 6 }, (_, index) => ({
      codCatalogo: index + 1, codFluxo: 3,
    })) }),
  });
  assert.equal(acimaDoLimite.status, 400);
  const vinculoInvalido = await fetch(`${base}/api/documentacao-processo/gerar`, {
    method: 'POST', headers,
    body: JSON.stringify({ tipo: 'processo', servicos: [{ codCatalogo: 7, codFluxo: 4 }] }),
  });
  assert.equal(vinculoInvalido.status, 422);
});

test('os dois PDFs abrem em nova aba com conteúdo e o processo inclui o anexo de configuração', async () => {
  const etapa = {
    codEtapa: 31, nome: 'Análise técnica', sequencia: 1, nomeFormulario: 'Formulário de análise',
    campos: [{
      nome: 'PARECER', legenda: 'Parecer técnico', tipo: 'Caixa de Texto',
      obrigatorioActo: true, obrigatorioPortal: false, habilitado: true, secao: 2,
      ordenacao: 1, mascara: '', comprimentoMinimo: 0, comprimentoMaximo: 500,
      ocultarNoPdf: false, preenchimentoAutomatico: false, tipoPreenchimentoAutomatico: 0,
      tipoValorInicial: 0, possuiValorInicial: false, possuiCriterio: false,
    }],
    estruturaAdm: { encontrada: true, nomes: ['Equipe de análise'] },
    estruturaExe: { encontrada: false, nomes: [] },
    estruturaCon: { encontrada: false, nomes: [] },
    colecoesEtapa: { GruposAdm: { encontrada: true, nomes: ['Grupo técnico'] } },
    configuracoesIndisponiveis: false, acoesIndisponiveis: false,
    acoes: [{
      nome: 'Aprovar', destinos: [33], finalizaFluxo: false, condicaoTexto: 'Aprovado',
      regras: [{ campo: 'Resultado', resposta: 'Aprovado' }],
    }],
    integracoes: [{
      nome: 'Consulta técnica', tipoExecucao: 2,
      parametros: [{ parametro: 'parecer', campo: 'Parecer técnico', direcao: 'entrada', possuiValorFixo: false }],
    }],
    alertas: ['Alerta de decisão'], eventos: [],
  };
  const etapaSemConfiguracao = {
    ...etapa,
    codFormulario: null,
    nomeFormulario: '',
    campos: [],
    estruturaAdm: { encontrada: false, nomes: [] },
    estruturaExe: { encontrada: false, nomes: [] },
    estruturaCon: { encontrada: false, nomes: [] },
    colecoesEtapa: {},
    acoes: [],
    integracoes: [],
    alertas: [],
    eventos: [],
  };
  const resultado = {
    cliente: 'Cliente de teste', codCatalogo: 7, codFluxo: 3, nome: 'Serviço de teste',
    descricaoFluxo: 'Descrição do processo', geradoEm: new Date().toISOString(),
    etapas: [
      etapa,
      { ...etapaSemConfiguracao, codEtapa: 32, nome: 'Vistoria técnica', sequencia: 2 },
      { ...etapaSemConfiguracao, codEtapa: 33, nome: 'Encerramento', sequencia: 3 },
    ],
    copias: [], copiasDisponiveis: true,
    alertasDisponiveis: true, leiturasParciais: [], carta: null,
  };
  const createObjectURLOriginal = URL.createObjectURL;
  const revokeObjectURLOriginal = URL.revokeObjectURL;
  const blobs = [];
  const url = (indice) => `blob:pdf-test-${indice}`;
  URL.createObjectURL = (blob) => {
    blobs.push(blob);
    return url(blobs.length);
  };
  URL.revokeObjectURL = () => {};
  const criarJanela = () => ({ closed: false, location: { valor: '', replace(valor) { this.valor = valor; } } });
  const janelaDocumentacao = criarJanela();
  const janelaProcesso = criarJanela();
  let documentacaoAberta;
  let processoAberto;
  try {
    documentacaoAberta = baixarDocumentacao([resultado], janelaDocumentacao);
    processoAberto = baixarMapaProcesso([resultado], janelaProcesso);
  } finally {
    URL.createObjectURL = createObjectURLOriginal;
    URL.revokeObjectURL = revokeObjectURLOriginal;
  }
  assert.equal(documentacaoAberta, true);
  assert.equal(processoAberto, true);
  assert.equal(janelaDocumentacao.location.valor, 'blob:pdf-test-1');
  assert.equal(janelaProcesso.location.valor, 'blob:pdf-test-2');
  const pdfs = await Promise.all(blobs.map(async (blob) => Buffer.from(await blob.arrayBuffer()).toString('latin1')));
  assert.match(pdfs[0], /\/MediaBox \[0 0 841\./);
  assert.match(pdfs[0], /Serviço de teste/);
  assert.match(pdfs[0], /Parecer/);
  assert.match(pdfs[0], /Carta de serviço/);
  assert.match(pdfs[0], /Diagrama do Fluxo/);
  assert.match(pdfs[0], /Histórico de auditoria/);
  assert.match(pdfs[0], /não está disponível neste módulo/);
  assert.match(pdfs[1], /Mapa do processo/i);
  assert.match(pdfs[1], /Aprovado/);
  assert.match(pdfs[1], /Desvio de fluxo/);
  assert.match(pdfs[1], /LEGENDA/);
  assert.match(pdfs[1], /DADOS DO FLUXO/);
  assert.match(pdfs[1], /Vistoria técnica/);
  assert.match(pdfs[1], /Encerramento/);
  assert.match(pdfs[1], /Configura/);
  assert.match(pdfs[1], /Grupo t/);
  assert.match(pdfs[1], /Consulta t/);
});

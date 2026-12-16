import { request } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';

const TAMANHO_PAGINA = 100;
const CAMPOS_PADRAO = [
  { col: 'solicitante', tit: 'Solicitante' },
  { col: 'status', tit: 'Status' },
  { col: 'etapa', tit: 'Etapa' },
  { col: 'executorAtual', tit: 'Executor atual' },
];

export async function carregarGrid(session, codCatalogos, signal, onProgress = () => {}, codStatus = -2) {
  const catalogos = (Array.isArray(codCatalogos) ? codCatalogos : [codCatalogos]).map(Number);
  if (!catalogos.length || catalogos.some(cod => !Number.isSafeInteger(cod) || cod <= 0)) {
    throw new Error('Selecione ao menos um serviço com código válido.');
  }
  const codigos = [...new Set(catalogos)];
  const registros = [];
  const ids = new Set();
  const colunas = new Map();
  let total = null;
  let totalAlterado = false;
  let repetida = false;
  let assinaturaColunas = null;
  let colunasInferidas = false;
  for (let pagina = 0; total === null || pagina * TAMANHO_PAGINA < total; pagina++) {
    const dados = await request('/api/automacao/os-duplicadas/grid', {
      method: 'POST', token: session.token, body: { codCatalogos: codigos, pagina, codStatus }, signal, timeoutMs: 110000,
    });
    if (!dados || !Number.isSafeInteger(dados.totalRegistros) || dados.totalRegistros < 0 ||
        !Array.isArray(dados.solicitacoes) || !Array.isArray(dados.colunas)) {
      throw new Error('O servidor retornou uma página inválida do grid.');
    }
    if (total !== null && total !== dados.totalRegistros) totalAlterado = true;
    total = dados.totalRegistros;
    const esperadas = Math.min(TAMANHO_PAGINA, Math.max(0, total - pagina * TAMANHO_PAGINA));
    if (dados.solicitacoes.length > TAMANHO_PAGINA ||
        (!totalAlterado && dados.solicitacoes.length !== esperadas)) {
      throw new Error('O ACTO retornou uma página incompleta. Não foi possível concluir a análise.');
    }
    if (dados.colunasInformadas === false) {
      colunasInferidas = true;
    } else {
      const assinatura = JSON.stringify(dados.colunas.map(c => c?.col).sort());
      if (codigos.length === 1 && assinaturaColunas !== null && assinaturaColunas !== assinatura) throw new Error('As colunas do grid mudaram durante a leitura. Execute a consulta novamente.');
      assinaturaColunas = assinatura;
    }
    for (const coluna of [...CAMPOS_PADRAO, ...dados.colunas]) {
      if (typeof coluna?.col === 'string' && coluna.col && (dados.colunasInformadas !== false || !colunas.has(coluna.col))) {
        colunas.set(coluna.col, { col: coluna.col, tit: String(coluna.tit || coluna.col).replace(/\s*:\s*$/, '').trim() || coluna.col });
      }
    }
    for (const item of dados.solicitacoes) {
      if (!item || (typeof item.seqFluxo !== 'string' && typeof item.seqFluxo !== 'number') ||
          !String(item.seqFluxo).trim() || !item.valores || typeof item.valores !== 'object' || Array.isArray(item.valores)) {
        throw new Error('O ACTO retornou uma OS inválida.');
      }
      const id = String(item.seqFluxo);
      if (ids.has(id)) {
        repetida = true;
        continue;
      }
      ids.add(id);
      registros.push(item);
    }
    onProgress(registros.length, total, totalAlterado);
  }
  if (repetida && !totalAlterado) throw new Error('Uma OS apareceu mais de uma vez durante a leitura. Execute a consulta novamente.');
  return { registros, colunas: [...colunas.values()], totalAlterado, colunasInferidas };
}

export function dataValida(data) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(data);
  if (!m || +m[1] < 1) return false;
  const ano = +m[1], mes = +m[2], dia = +m[3];
  const meses = [31, (ano % 4 === 0 && (ano % 100 !== 0 || ano % 400 === 0)) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return mes >= 1 && mes <= 12 && dia >= 1 && dia <= meses[mes - 1];
}

export function filtrarPorData(registros, inicio, fim) {
  if ((inicio && !dataValida(inicio)) || (fim && !dataValida(fim)) || (inicio && fim && inicio > fim)) {
    throw new Error('Informe um período de abertura válido.');
  }
  if (!inicio && !fim) return { registros, semData: 0 };
  let semData = 0;
  const filtrados = registros.filter(os => {
    const texto = typeof os.dataAbertura === 'string' ? os.dataAbertura.trim() : '';
    const brasileira = /^(\d{2})\/(\d{2})\/(\d{4})(?:\s|$)/.exec(texto);
    const data = brasileira ? `${brasileira[3]}-${brasileira[2]}-${brasileira[1]}` : texto;
    if (!dataValida(data)) { semData++; return false; }
    return (!inicio || data >= inicio) && (!fim || data <= fim);
  });
  return { registros: filtrados, semData };
}

export function compararOs(registros, campos) {
  if (!campos.length) throw new Error('Selecione pelo menos um campo.');
  const grupos = new Map();
  let ignoradas = 0;
  for (const os of registros) {
    const valores = campos.map(campo => {
      const valor = Object.hasOwn(os.valores, campo) ? os.valores[campo] : null;
      if (valor == null) return '';
      if (!['string', 'number', 'boolean'].includes(typeof valor)) {
        throw new Error(`O campo "${campo}" contém um valor que não pode ser comparado automaticamente.`);
      }
      return String(valor).trim().toLocaleLowerCase('pt-BR');
    });
    if (valores.some(valor => valor === '')) { ignoradas++; continue; }
    const chave = JSON.stringify(valores);
    if (!grupos.has(chave)) grupos.set(chave, []);
    grupos.get(chave).push(os);
  }
  return { grupos: [...grupos.values()].filter(grupo => grupo.length > 1), ignoradas };
}

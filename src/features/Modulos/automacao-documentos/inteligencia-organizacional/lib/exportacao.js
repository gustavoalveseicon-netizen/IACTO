import { montarCaminhos } from './vinculos.js';

// Tela 1 · Etapa 3 · Exportação seletiva de estruturas.
// Funções puras: árvore e subordinadas, plano de exportação, linhas e células do CSV.

export const TIPOS_EXPORTACAO = ['Estrutura', 'Integrante', 'Serviço', 'Etapa', 'Entidade', 'Local'];
export const ROTULOS_EXPORTACAO = {
  Estrutura: 'Estruturas', Integrante: 'Integrantes', 'Serviço': 'Serviços',
  Etapa: 'Etapas', Entidade: 'Entidades', Local: 'Locais'
};
export const ROTULOS_SINGULAR = {
  Estrutura: 'estrutura', Integrante: 'integrante', 'Serviço': 'serviço',
  Etapa: 'etapa', Entidade: 'entidade', Local: 'local'
};
// De qual consulta do ACTO sai cada tipo (Serviço e Etapa usam a mesma).
export const CONSULTA_DO_TIPO = {
  Integrante: 'integrantes', 'Serviço': 'servicos', Etapa: 'servicos', Entidade: 'entidades', Local: 'locais'
};
// O Excel aceita 1.048.576 linhas por planilha; acima disso o arquivo é dividido em partes.
export const LIMITE_LINHAS_ARQUIVO = 1000000;

// Árvore completa do cliente: quem é filho de quem e o caminho de cada estrutura.
// Só conta como filho quem tem o código da estrutura superior presente na lista.
export function criarArvore(estruturas) {
  const porCodigo = new Map();
  for (const estrutura of estruturas) {
    if (estrutura.codigo != null && !porCodigo.has(estrutura.codigo)) porCodigo.set(estrutura.codigo, estrutura);
  }
  const filhos = new Map();
  for (const estrutura of porCodigo.values()) {
    if (estrutura.codigoPai != null && porCodigo.has(estrutura.codigoPai)) {
      if (!filhos.has(estrutura.codigoPai)) filhos.set(estrutura.codigoPai, []);
      filhos.get(estrutura.codigoPai).push(estrutura);
    }
  }
  return {
    porCodigo,
    filhos,
    total: estruturas.length,
    hierarquiaInformada: filhos.size > 0,
    caminho: montarCaminhos(estruturas).caminho
  };
}

// A estrutura e todas as subordinadas (filhas, netas…), na ordem da árvore.
// Protegido contra ciclos: cada estrutura entra uma vez só.
export function subarvore(arvore, raiz) {
  const resultado = [];
  const vistos = new Set();
  const pilha = [arvore.porCodigo.get(raiz.codigo) || raiz];
  while (pilha.length) {
    const atual = pilha.pop();
    const chave = atual.codigo ?? atual;
    if (vistos.has(chave)) continue;
    vistos.add(chave);
    resultado.push(atual);
    const filhas = atual.codigo != null ? arvore.filhos.get(atual.codigo) : null;
    if (filhas) for (let i = filhas.length - 1; i >= 0; i--) pilha.push(filhas[i]);
  }
  return resultado;
}

// Plano: lista ordenada de estruturas a mapear, cada uma com os tipos escolhidos.
// `selecao` = [{ estrutura, tipos }] com as estruturas marcadas. Se duas seleções
// alcançam a mesma estrutura, ela entra uma vez com a união dos tipos.
export function montarPlano(arvore, selecao) {
  const nos = [];
  const porCodigo = new Map();
  const raizes = [];
  const avisos = [];

  selecao.forEach(({ estrutura, tipos }, indiceRaiz) => {
    const raiz = { nome: estrutura.nome, codigo: estrutura.codigo, nos: 0, ordem: indiceRaiz, tipos: [...tipos] };
    raizes.push(raiz);
    const noArvore = arvore.porCodigo.get(estrutura.codigo);
    if (!noArvore) {
      avisos.push(`${estrutura.nome}: não consta na árvore completa do cliente; só ela será exportada, sem subordinadas.`);
    }

    const pilha = [{ estrutura: noArvore || estrutura, tipos: new Set(tipos) }];
    while (pilha.length) {
      const { estrutura: atual, tipos: tiposAtual } = pilha.pop();
      const existente = atual.codigo != null ? porCodigo.get(atual.codigo) : null;
      let acrescentou = false;
      if (existente) {
        for (const tipo of tiposAtual) {
          if (!existente.tipos.has(tipo)) { existente.tipos.add(tipo); acrescentou = true; }
        }
        if (!acrescentou) continue; // sem novidade: também evita laço em ciclos
      } else {
        const no = {
          estrutura: atual,
          caminho: arvore.porCodigo.has(atual.codigo) ? arvore.caminho(atual) : [atual.nome],
          tipos: new Set(tiposAtual),
          raiz: indiceRaiz
        };
        nos.push(no);
        raiz.nos++;
        if (atual.codigo != null) porCodigo.set(atual.codigo, no);
      }
      const filhas = atual.codigo != null ? arvore.filhos.get(atual.codigo) : null;
      if (filhas) for (let i = filhas.length - 1; i >= 0; i--) pilha.push({ estrutura: filhas[i], tipos: tiposAtual });
    }
  });

  return {
    nos,
    raizes,
    avisos,
    niveis: nos.reduce((maior, no) => Math.max(maior, no.caminho.length), 1)
  };
}

const FORMULA = /^[=+\-@\t\r]/;
const CONTROLE = /[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g;

// Célula de CSV (separador ";"): aspas dobradas e, para o Excel não executar texto
// como fórmula, um apóstrofo antes de valores que começam com = + - @.
export function celulaCsv(valor) {
  let texto = valor == null ? '' : String(valor).replace(CONTROLE, '');
  if (FORMULA.test(texto)) texto = "'" + texto;
  return /[";\r\n]/.test(texto) ? '"' + texto.replace(/"/g, '""') + '"' : texto;
}

export function linhaCsv(celulas) {
  return celulas.map(celulaCsv).join(';');
}

// Colunas de tipo da planilha, sempre presentes e nesta ordem. A estrutura em si não tem
// coluna: ela é a própria linha, com o caminho aberto em Estrutura 1…N.
export const COLUNAS_DE_TIPO = ['Integrante', 'Serviço', 'Etapa', 'Entidade', 'Local'];

// Uma coluna por nível da hierarquia (Estrutura 1…N, cada uma no seu espaço), as cinco colunas de
// dados lado a lado e, por último, o código da estrutura (só para consulta).
export function cabecalhoExportacao(niveis) {
  return linhaCsv([
    ...Array.from({ length: niveis }, (_, i) => `Estrutura ${i + 1}`),
    ...COLUNAS_DE_TIPO.map(tipo => ROTULOS_EXPORTACAO[tipo]),
    'Código da estrutura'
  ]);
}

// Linhas de UMA estrutura, só dos tipos marcados. `dados` traz o resultado de cada consulta
// (`undefined` = não consultada ou falhou: nenhuma linha é inventada).
// Os dados ficam lado a lado na mesma linha da estrutura: o 1º integrante, o 1º serviço, a 1ª
// etapa, a 1ª entidade e o 1º local. Quando um tipo tem mais itens que os outros, a estrutura se
// repete (com o caminho completo) numa linha extra por item excedente. As colunas são
// independentes entre si; por isso a etapa traz o serviço e o tipo na própria célula.
export function linhasDoNo(no, dados, niveis) {
  const caminho = Array.from({ length: niveis }, (_, i) => no.caminho[i] || '');
  const codigoEstrutura = no.estrutura.codigo ?? '';
  const contagens = Object.fromEntries(TIPOS_EXPORTACAO.map(tipo => [tipo, 0]));
  const colunas = {};

  if (no.tipos.has('Integrante')) colunas.Integrante = (dados.integrantes?.registros || []).map(r => r.nome);
  if (no.tipos.has('Serviço') || no.tipos.has('Etapa')) {
    const registros = dados.servicos?.registros || [];
    if (no.tipos.has('Serviço')) {
      const vistos = new Set();
      colunas['Serviço'] = [];
      for (const r of registros) {
        const chave = r.id.startsWith('j:') ? 'n:' + r.nomeN : r.id;
        if (vistos.has(chave)) continue;
        vistos.add(chave);
        colunas['Serviço'].push(r.nome);
      }
    }
    if (no.tipos.has('Etapa')) {
      colunas.Etapa = registros.filter(r => r.etapa)
        .map(r => [r.etapa, `Serviço: ${r.nome}`, r.tipo && `Tipo: ${r.tipo}`].filter(Boolean).join(' · '));
    }
  }
  if (no.tipos.has('Entidade')) colunas.Entidade = (dados.entidades?.registros || []).map(r => r.nome);
  if (no.tipos.has('Local')) colunas.Local = (dados.locais?.registros || []).map(r => r.nome);

  for (const tipo of COLUNAS_DE_TIPO) contagens[tipo] = colunas[tipo]?.length || 0;
  if (no.tipos.has('Estrutura')) contagens.Estrutura = 1;

  // Estrutura marcada sem nenhum dado fica numa linha só; sem o check Estruturas, só aparece se tiver dado.
  const quantidade = Math.max(no.tipos.has('Estrutura') ? 1 : 0, ...COLUNAS_DE_TIPO.map(tipo => colunas[tipo]?.length || 0));
  const linhas = [];
  for (let i = 0; i < quantidade; i++) {
    linhas.push(linhaCsv([...caminho, ...COLUNAS_DE_TIPO.map(tipo => colunas[tipo]?.[i] ?? ''), codigoEstrutura]));
  }
  return { linhas, contagens };
}

// Nome de arquivo seguro para o Windows e para o Excel.
export function nomeDeArquivo(base, { parcial = false, parte = 1, partes = 1 } = {}) {
  const limpo = String(base || '').normalize('NFC')
    .replace(/[\\/:*?"<>|\u0000-\u001F]/g, '-').replace(/\s+/g, ' ').replace(/^[\s.-]+|[\s.-]+$/g, '').slice(0, 80);
  return `${limpo || 'estruturas-organizacionais'}${parcial ? '-parcial' : ''}${partes > 1 ? `-parte-${parte}` : ''}.csv`;
}

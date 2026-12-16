import { normalizar } from './texto.js';
import { termoValido } from './vinculos.js';

// Tela 2 · Ferramentas adicionais · Ações · passos 1 e 2 (pesquisar, selecionar e conferir integrantes). Lógica pura.

export const LIMITE_SELECAO = 30;

export const chaveLinha = (codigoEstrutura, chave) => `${codigoEstrutura}|${chave}`;

const comparar = (a, b) => String(a).localeCompare(String(b), 'pt-BR', { sensitivity: 'base', numeric: true });

// Integrantes do índice de vínculos cujo nome ou nome da estrutura contém todos os termos (sem diferenciar acento
// nem maiúsculas). Cada linha é UM integrante em UMA estrutura. null = termo curto demais para pesquisar.
export function pesquisarIntegrantes(indice, termo) {
  if (!termoValido(termo)) return null;
  const tokens = normalizar(String(termo).trim()).split(/\s+/).filter(Boolean);
  const linhas = [];
  for (const estrutura of indice.estruturas) {
    if (estrutura.codigo == null) continue;
    const registros = indice.dados.get(estrutura.codigo)?.integrantes;
    if (!registros) continue;
    const nomeEstrutura = normalizar(estrutura.nome);
    for (const registro of registros) {
      if (!registro.chave) continue;
      const texto = `${registro.nomeN} ${nomeEstrutura}`;
      if (!tokens.every(token => texto.includes(token))) continue;
      linhas.push({
        id: chaveLinha(estrutura.codigo, registro.chave),
        chave: registro.chave,
        nome: registro.nome,
        codigoEstrutura: estrutura.codigo,
        estrutura: estrutura.nome,
        caminho: indice.caminhos.caminho(estrutura)
      });
    }
  }
  return linhas.sort((a, b) => comparar(a.nome, b.nome) || comparar(a.estrutura, b.estrutura));
}

// ── Passo 2 · conferir os integrantes selecionados (só leitura; nada é gravado) ──

// Item do passo 2: a linha escolhida na busca + o estado atual lido no ACTO e o que a pessoa marcou na tela.
// `perfil`/`gestor`/`excluir` são só marcações em memória; `perfilAtual`/`gestorAtual` vêm do ACTO.
export function novoItem(linha) {
  return { ...linha, estado: 'carregando', motivo: '', codUsuario: null, perfilAtual: false, gestorAtual: false, perfil: false, gestor: false, excluir: false };
}

// Acha, na leitura atual dos integrantes de uma estrutura (lerIntegrantes), o integrante que o índice mostrou. Só o código
// numérico do ACTO identifica a pessoa com segurança: sem ele (ou se a pessoa já saiu da estrutura) a linha não é usada.
export function localizarIntegrante(linhas, chave) {
  if (typeof chave !== 'string' || !chave.startsWith('k:')) return { estado: 'sem-codigo' };
  const achado = linhas.find(linha => linha.id === chave);
  if (!achado) return { estado: 'ausente' };
  if (achado.codUsuario == null) return { estado: 'sem-codigo' };
  return { estado: 'pronto', codUsuario: achado.codUsuario, perfil: !!achado.perfilComercial, gestor: !!achado.atribuivelGestor };
}

// Aplica o resultado de localizarIntegrante ao item. Se a pessoa ainda não mexeu numa caixa, ela acompanha o valor lido
// agora (releitura); se já mexeu, a marcação dela é mantida.
export function aplicarLeitura(item, achado) {
  if (achado.estado !== 'pronto') { item.estado = achado.estado; return item; }
  item.estado = 'pronto';
  item.motivo = '';
  item.codUsuario = achado.codUsuario;
  if (item.perfil === item.perfilAtual) item.perfil = achado.perfil;
  if (item.gestor === item.gestorAtual) item.gestor = achado.gestor;
  item.perfilAtual = achado.perfil;
  item.gestorAtual = achado.gestor;
  return item;
}

export const MOTIVOS = {
  carregando: 'Lendo no ACTO…',
  ausente: 'Não aparece mais nesta estrutura no ACTO. Retire da seleção.',
  'sem-codigo': 'O ACTO não informou o código deste integrante; não é possível alterá-lo em lote. Retire da seleção.'
};

// Contagem do que está marcado (linhas que não puderam ser lidas não entram). `excluir` tem prioridade sobre as opções.
export function resumirAlteracoes(itens) {
  const resumo = { prontos: 0, perfil: 0, gestor: 0, excluir: 0, naoLidos: 0, carregando: 0 };
  for (const item of itens) {
    if (item.estado === 'carregando') { resumo.carregando++; continue; }
    if (item.estado !== 'pronto') { resumo.naoLidos++; continue; }
    resumo.prontos++;
    if (item.excluir) { resumo.excluir++; continue; }
    if (item.perfil !== item.perfilAtual) resumo.perfil++;
    if (item.gestor !== item.gestorAtual) resumo.gestor++;
  }
  return resumo;
}

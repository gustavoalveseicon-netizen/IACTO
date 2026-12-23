// Biblioteca da Ísis: documentos enviados, aprendizado das auditorias, correções da equipe e
// os READMEs do próprio IACTO. Tudo entra direto; o que for errado pode ser removido na tela.
import { createHash, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { ErroActo } from '../acto.js';
import { sanitizarContexto } from '../qaFluxo/isis/investigacao.js';
import { criarArmazem } from './armazem.js';
import { fatiar, normalizar, ranquear } from './busca.js';
import { extrairTexto } from './extrair.js';
import { MANUAIS, REGRAS } from '../qaFluxo/isis/manuais.js';

const RAIZ = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const ABAS = { solicitacoes: 'Solicitações', 'qualidade-configuracao': 'Qualidade & Configuração',
  'monitoracao-saude-ambiente': 'Monitoração & Saúde do Ambiente', 'automacao-documentos': 'Automação & Documentos' };
const MAX_DOCUMENTOS = 100, MAX_CARACTERES = 5_000_000, MAX_APRENDIZADOS = 500, MAX_CORRECOES = 500;
export const VEREDITOS_CORRECAO = ['nao-e-erro', 'e-erro'];

// Texto do apontamento sem o que a revisão acrescenta depois.
export const base = mensagem => String(mensagem).split(' Encadeamento:')[0].split(/ — (?:Ísis|Não verificado)/)[0].trim();
const chaveDe = (tipo, mensagem) => `${tipo}|${normalizar(base(mensagem))}`;
// Sem os nomes entre aspas o apontamento vira um padrão reaproveitável em outros fluxos.
const padraoDe = mensagem => base(mensagem).replace(/"[^"]*"/g, '"…"').replace(/\d+/g, 'N').slice(0, 300);
const curto = (v, max = 400) => String(sanitizarContexto(String(v || ''))).replace(/\s+/g, ' ').trim().slice(0, max);

function lerSistema(raiz) {
  const arquivos = [];
  const andar = pasta => {
    let itens = [];
    try { itens = readdirSync(pasta, { withFileTypes: true }); } catch { return; }
    for (const i of itens) {
      const caminho = path.join(pasta, i.name);
      if (i.isDirectory() && i.name !== 'node_modules') andar(caminho);
      else if (i.name === 'README.md') arquivos.push(caminho);
    }
  };
  andar(path.join(raiz, 'src'));
  andar(path.join(raiz, 'server'));
  arquivos.push(path.join(raiz, 'README.md'));
  return arquivos.flatMap(arquivo => {
    try {
      if (statSync(arquivo).size > 100_000) return [];
      const relativo = path.relative(raiz, arquivo).replaceAll('\\', '/');
      const categoria = /^src\/features\/Modulos\/([^/]+)\//.exec(relativo)?.[1];
      return fatiar(readFileSync(arquivo, 'utf8')).map(texto => ({ texto, fonte: relativo, area: ABAS[categoria] }));
    } catch { return []; }
  });
}

export function criarBiblioteca({ armazem = criarArmazem(), raiz = RAIZ } = {}) {
  let sistema;
  const ler = () => armazem.ler();
  const trechosDocumentos = () => ler().documentos.flatMap(d => d.trechos.map(texto => ({ texto, fonte: d.nome })));
  const meta = ({ trechos, hash, ...d }) => ({ ...d, trechos: trechos.length });
  const correcaoLinha = c => c.padrao
    ? `[${c.correto === 'e-erro' ? 'É problema' : 'NÃO é problema'}] apontamentos como "${c.padrao}": ${c.explicacao}`
    : c.explicacao;
  // As que tratam do assunto vêm primeiro; depois as mais novas.
  const porRelevancia = (consulta, correcoes) => {
    const itens = correcoes.map(c => ({ c, texto: `${c.padrao || ''} ${c.explicacao}` }));
    const relevantes = ranquear(consulta, itens, itens.length).map(i => i.c);
    return [...relevantes, ...[...correcoes].reverse().filter(c => !relevantes.includes(c))];
  };

  return {
    resumo() {
      const d = ler();
      return { persistente: armazem.persistente, documentos: d.documentos.map(meta),
        correcoes: [...d.correcoes].reverse(), aprendizados: [...d.aprendizados].sort((a, b) => b.em.localeCompare(a.em)) };
    },

    async adicionarDocumento(nome, bytes, autor) {
      if (typeof nome !== 'string' || !nome.trim() || nome.length > 200) throw new ErroActo('Informe o nome do arquivo.', 400);
      const texto = await extrairTexto(nome, bytes);
      const hash = createHash('sha256').update(texto).digest('hex');
      const d = ler();
      const repetido = d.documentos.find(x => x.hash === hash);
      if (repetido) return { ...meta(repetido), repetido: true };
      if (d.documentos.length >= MAX_DOCUMENTOS ||
          d.documentos.reduce((a, x) => a + x.caracteres, 0) + texto.length > MAX_CARACTERES) {
        throw new ErroActo('A biblioteca está cheia. Remova documentos antigos.', 413);
      }
      // Uma versão nova com o mesmo nome substitui a anterior.
      d.documentos = d.documentos.filter(x => x.nome !== nome);
      const novo = { id: randomUUID(), nome, hash, autor, em: new Date().toISOString(), caracteres: texto.length, trechos: fatiar(texto) };
      d.documentos.push(novo);
      armazem.gravar();
      return meta(novo);
    },

    remover(colecao, id) {
      if (!['documentos', 'aprendizados', 'correcoes'].includes(colecao)) throw new ErroActo('Item inválido.', 400);
      const d = ler(), antes = d[colecao].length;
      d[colecao] = d[colecao].filter(x => x.id !== id);
      if (d[colecao].length === antes) throw new ErroActo('Item não encontrado na biblioteca.', 404);
      armazem.gravar();
    },

    corrigir({ codFluxo, servico, tipo, mensagem, correto, explicacao } = {}, autor) {
      const texto = curto(explicacao, 600);
      if (!texto) throw new ErroActo('Explique o que a Ísis deve considerar.', 400);
      const comApontamento = mensagem !== undefined;
      if (comApontamento && (typeof mensagem !== 'string' || !mensagem.trim() || mensagem.length > 4000 ||
          typeof tipo !== 'string' || !/^[a-z]{3,30}$/.test(tipo) || !VEREDITOS_CORRECAO.includes(correto) ||
          !Number.isSafeInteger(codFluxo) || codFluxo <= 0)) {
        throw new ErroActo('Apontamento da correção inválido.', 400);
      }
      const nova = { id: randomUUID(), autor, em: new Date().toISOString(), explicacao: texto,
        ...(comApontamento ? { tipo, correto, codFluxo, servico: curto(servico, 200),
          chave: chaveDe(tipo, mensagem), padrao: curto(padraoDe(mensagem), 300) } : { tipo: 'geral' }) };
      const d = ler();
      d.correcoes = d.correcoes.filter(c => !nova.chave || c.chave !== nova.chave || c.codFluxo !== nova.codFluxo);
      d.correcoes.push(nova);
      d.correcoes = d.correcoes.slice(-MAX_CORRECOES);
      armazem.gravar();
      return nova;
    },

    // A correção do mesmo apontamento, no mesmo fluxo, vale sem depender do modelo.
    aplicarCorrecoes(carga, codFluxo, resultados) {
      const porId = new Map(carga.apontamentos.map(a => [a.id, a]));
      const correcoes = ler().correcoes.filter(c => c.codFluxo === codFluxo);
      const corrigidos = new Set();
      const finais = resultados.map(r => {
        const a = porId.get(r.id);
        const c = a && correcoes.find(x => x.chave === chaveDe(a.tipo, a.mensagem));
        if (!c) return r;
        corrigidos.add(r.id);
        return c.correto === 'e-erro'
          ? { id: r.id, veredito: 'confirmado', severidade: r.severidade || a.severidade || 'media', motivo: `Correção da equipe: ${c.explicacao}` }
          : { id: r.id, veredito: 'descartado', severidade: null, motivo: `Correção da equipe: ${c.explicacao}` };
      });
      return { resultados: finais, corrigidos };
    },

    aprender(carga, resultados) {
      const porId = new Map(carga.apontamentos.map(a => [a.id, a]));
      const d = ler();
      let mudou = false;
      for (const r of resultados) {
        const a = porId.get(r.id);
        if (!a) continue;
        const padrao = curto(padraoDe(a.mensagem), 300);
        let item = d.aprendizados.find(x => x.tipo === a.tipo && x.padrao === padrao);
        if (!item) {
          item = { id: randomUUID(), tipo: a.tipo, padrao, confirmado: 0, descartado: 0, verificar: 0 };
          d.aprendizados.push(item);
        }
        item[r.veredito]++;
        Object.assign(item, { veredito: r.veredito, motivo: curto(r.motivo, 300), em: new Date().toISOString() });
        mudou = true;
      }
      if (!mudou) return;
      if (d.aprendizados.length > MAX_APRENDIZADOS) {
        d.aprendizados = d.aprendizados.sort((a, b) => a.em.localeCompare(b.em)).slice(-MAX_APRENDIZADOS);
      }
      armazem.gravar();
    },

    // Conhecimento relevante para um bloco da revisão, na ordem de prioridade.
    paraRevisao(carga) {
      const d = ler(), tipos = new Set(carga.apontamentos.map(a => a.tipo));
      const padroes = new Set(carga.apontamentos.map(a => `${a.tipo}|${curto(padraoDe(a.mensagem), 300)}`));
      const semItens = !carga.apontamentos.length;
      const consulta = [carga.etapa.nome, carga.etapa.acoes && 'ações destino condição', carga.etapa.estruturaExecucao && 'estrutura executora administradora',
        carga.etapa.integracoes && `integração parâmetro entrada saída ${Object.keys(carga.etapa.integracoes).join(' ')}`,
        carga.etapa.campos && 'máscara fórmula obrigatório prefixo', carga.etapa.copias && 'cópia de campo',
        ...carga.apontamentos.map(a => a.mensagem)].filter(Boolean).join(' ').replace(/"[^"]*"/g, ' ');
      const correcoes = porRelevancia(consulta, d.correcoes
        .filter(c => c.tipo === 'geral' || tipos.has(c.tipo) || (semItens && c.correto === 'e-erro')))
        .slice(0, 15).map(correcaoLinha);
      const historico = d.aprendizados
        .filter(a => padroes.has(`${a.tipo}|${a.padrao}`) ||
          (semItens && carga.permitirNovos && a.padrao.startsWith('Apontado pela Ísis') && a.confirmado > a.descartado))
        .sort((a, b) => b.em.localeCompare(a.em)).slice(0, 8)
        .map(a => `"${a.padrao}": já confirmado ${a.confirmado}x e descartado ${a.descartado}x; último motivo: ${a.motivo}`);
      const trechos = ranquear(consulta, trechosDocumentos(), 3);
      return { correcoes, historico, trechos };
    },

    // Tudo o que a Ísis sabe sobre o assunto, para os chats, a investigação e a Implantação IA.
    paraResposta(pergunta, { areas = [], admin = false, limite = 10000 } = {}) {
      const consulta = String(pergunta || '').slice(-4000);
      if (!consulta.trim()) return '';
      const d = ler();
      if (!sistema || sistema.ate < Date.now()) sistema = { ate: Date.now() + 60000, itens: lerSistema(raiz) };
      const liberadas = new Set(Array.isArray(areas) ? areas : []);
      const documentos = [...trechosDocumentos(), ...sistema.itens.filter(i => admin === true || (i.area && liberadas.has(i.area)))];
      const relevantes = (itens, n) => ranquear(consulta, itens, n);
      const secoes = [
        ['Orientações e correções da equipe (prevalecem)', porRelevancia(consulta, d.correcoes).slice(0, 20).map(c => `- ${correcaoLinha(c)}`)],
        ['Regras dos manuais ACTO', relevantes(REGRAS.map(r => ({ r, texto: r.texto })), 6).map(({ r }) => `- [${MANUAIS[r.manual]}] ${r.texto}`)],
        ['Aprendido nas auditorias (referência)', relevantes(d.aprendizados.map(a => ({ a, texto: `${a.padrao} ${a.motivo}` })), 5)
          .map(({ a }) => `- "${a.padrao}": confirmado ${a.confirmado}x, descartado ${a.descartado}x; ${a.motivo}`)],
        ['Trechos dos documentos', relevantes(documentos, 6).map(t => `[${t.fonte}]\n${t.texto}`)],
      ];
      let texto = '';
      for (const [titulo, itens] of secoes) {
        let cabecalho = `\n\n${titulo}:`;
        for (const item of itens) {
          const parte = `${cabecalho}\n${item}`;
          if (texto.length + parte.length > limite) continue;
          texto += parte;
          cabecalho = '';
        }
      }
      return texto.trim();
    },
  };
}

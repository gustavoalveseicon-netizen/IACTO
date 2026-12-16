import { normalizarTexto } from './arvoreDetalhes.js';
import { codigoNumerico } from './detalhesActo.js';

// Regras de edição da Tela 2 (puras, testáveis no Node). Os limites e as obrigatoriedades são os
// da tela original do ACTO: nome até 50 caracteres e descrição até 100, ambos obrigatórios.

export const MAX_NOME = 50;
export const MAX_DESCRICAO = 100;
export const MIN_BUSCA = 3;           // o ACTO só sugere integrantes a partir de 3 letras
export const MAX_ITENS_LISTA = 100;   // itens desenhados por vez nas janelas de seleção

export function validarDadosEstrutura({ nome, descricao }) {
  const limpo = { nome: String(nome ?? '').trim(), descricao: String(descricao ?? '').trim() };
  const erros = {};
  if (!limpo.nome) erros.nome = 'Informe o nome da estrutura.';
  else if (limpo.nome.length > MAX_NOME) erros.nome = `O nome pode ter até ${MAX_NOME} caracteres.`;
  if (!limpo.descricao) erros.descricao = 'Informe a descrição da estrutura.';
  else if (limpo.descricao.length > MAX_DESCRICAO) erros.descricao = `A descrição pode ter até ${MAX_DESCRICAO} caracteres.`;
  return { ...limpo, erros, valido: Object.keys(erros).length === 0 };
}

export function validarMotivo(motivo) {
  const limpo = String(motivo ?? '').trim();
  return { motivo: limpo, erro: limpo ? '' : 'Informe o motivo da exclusão.' };
}

// Para diferenciar homônimos a sugestão mostra o e-mail. O CPF não é exibido, nem em parte: o conteúdo da tela pode
// ser enviado ao modelo da Ísis e, assim, nada que identifique a pessoa além do e-mail (que ela já oculta) sai do navegador.
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

// Sugestões de integrantes: sem repetir e sem quem já está na estrutura (reenviar um integrante existente
// só com os dois campos poderia redefinir as opções dele).
export function lerUsuariosDisponiveis(itens, jaVinculados) {
  const vistos = new Set();
  const saida = [];
  for (const item of itens) {
    const codUsuario = codigoNumerico(item.codUsuario);
    const nome = String(item.nome ?? '').trim();
    const sobrenome = String(item.sobrenome ?? '').trim();
    if (!codUsuario || (!nome && !sobrenome) || vistos.has(codUsuario) || jaVinculados.has(codUsuario)) continue;
    vistos.add(codUsuario);
    const completo = `${nome} ${sobrenome}`.trim();
    const email = String(item.email ?? '').trim();
    saida.push({ codUsuario, nome: completo, titulo: completo + (EMAIL.test(email) ? ` — ${email}` : '') });
  }
  return saida;
}

// Itens do catálogo que ainda não estão vinculados, filtrados pelo termo. `total` é o número de resultados e
// `itens` só os primeiros `limite`, para a janela não desenhar milhares de linhas.
export function filtrarCatalogo(linhas, jaVinculados, termo, limite = MAX_ITENS_LISTA) {
  const busca = normalizarTexto(termo);
  const livres = linhas.filter(linha => !jaVinculados.has(linha.codigo));
  const achados = busca
    ? livres.filter(linha => [linha.titulo, linha.detalhe, linha.complemento].some(campo => normalizarTexto(campo).includes(busca)))
    : livres;
  return { itens: achados.slice(0, limite), total: achados.length, livres: livres.length };
}

// Mesma comparação da releitura: sem diferenciar maiúsculas, acentos nem espaços nas pontas. O ACTO pode
// gravar o nome em maiúsculas, então uma diferença só de caixa não é divergência.
export function iguais(a, b) {
  return normalizarTexto(a) === normalizarTexto(b);
}

// Mensagem curta de um erro, sem quebras de linha nem ponto final.
export function mensagemCurta(erro) {
  const limpo = String((erro && erro.message) || erro || 'erro desconhecido').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  return limpo.length > 160 ? limpo.slice(0, 157) + '…' : limpo;
}

// Resultado de uma gravação para o usuário. Só afirma sucesso quando a releitura confirma; diz "incerto" quando não
// dá para saber. `escreveu` = o ACTO respondeu que aplicou; `incerto` = não dá para afirmar se aplicou;
// `confirmado` = a releitura mostra o efeito (true), mostra que nada mudou (false) ou não permite saber (null).
export function resultadoDaGravacao({ erro, validacao, escreveu, incerto, confirmado, erroLeitura, sucesso, falha }) {
  const texto = erro ? mensagemCurta(erro) : '';
  if (validacao || (erro && !incerto)) {
    return { tipo: 'erro', mensagem: validacao ? texto + '.' : `Não foi possível ${falha}: ${texto}.` };
  }
  if (escreveu) {
    if (erroLeitura) {
      return { tipo: 'aviso', mensagem: `${sucesso} Não foi possível reler o ACTO para confirmar (${mensagemCurta(erroLeitura)}); atualize a tela e confira.` };
    }
    if (confirmado === false) {
      return { tipo: 'aviso', mensagem: 'O ACTO respondeu que aplicou a alteração, mas a leitura seguinte não a mostra. Confira no ACTO antes de repetir.' };
    }
    return { tipo: 'ok', mensagem: sucesso };
  }
  if (confirmado === true) {
    return { tipo: 'aviso', mensagem: `O ACTO devolveu um erro (${texto}), mas a leitura seguinte mostra a alteração aplicada.` };
  }
  if (confirmado === false) {
    return { tipo: 'erro', mensagem: `Não foi possível ${falha}: ${texto}. A leitura seguinte confirma que nada mudou.` };
  }
  return {
    tipo: 'aviso',
    mensagem: `Não foi possível confirmar se a alteração foi aplicada (${texto}). ${erroLeitura ? 'Também não foi possível reler o ACTO. ' : ''}Confira no ACTO antes de repetir.`
  };
}

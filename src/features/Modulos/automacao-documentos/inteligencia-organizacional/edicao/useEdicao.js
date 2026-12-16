import { useCallback, useRef, useState } from 'react';
import { ErroHttp } from '../services/actoEstruturas.js';
import { ArvoreInexistente } from '../services/detalhesService.js';
import {
  ErroGravacao, adicionarIntegrante, criarEstrutura, definirOpcoesIntegrante, excluirEstrutura, removerIntegrante,
  renomearEstrutura, validarNome
} from '../services/edicaoService.js';
import { contarNos, todosIds } from '../lib/arvoreDetalhes.js';
import { iguais, resultadoDaGravacao, validarDadosEstrutura, validarMotivo } from '../lib/edicaoEstrutura.js';
import useEstadoRef from '../detalhes/useEstadoRef.js';
import { avisarGlobal } from '../detalhes/avisoGlobal.js';
import { OPCOES, SELETORES, VINCULOS } from './configuracao.js';

// Tela 2 · gravações no ACTO (renomear, criar, excluir, opções da estrutura, integrantes, locais e entidades).
// Regras que valem para TODAS as ações:
//  - uma gravação por vez: enquanto uma está em andamento, nada mais pode ser gravado (nem trocar de estrutura);
//  - nenhuma gravação é repetida sozinha;
//  - depois de QUALQUER tentativa o estado é relido no ACTO, que é quem diz o que de fato aconteceu;
//  - se o resultado for incerto (rede, tempo esgotado, erro 5xx), a tela diz isso em vez de afirmar sucesso ou falha;
//  - resposta atrasada de uma tela já fechada não altera a tela atual.
//
// `ponteRef.current` liga este hook ao estado da tela (detalhes/TelaDetalhes.jsx): quem lê e relê o ACTO continua sendo ela.
// Contrato da ponte: estado() → { sessao, atual, no, raiz }, geracao(), relerArvore(opcoes), relerAba(consulta), abaCarregada(consulta),
// linhasDe(consulta), invalidar(), aoAlterar(), sair(), expirar(), definirCampos({ nome, descricao }), marcarIndefinida(opcao).

class ErroValidacao extends Error {}

const SEM_STATUS = { tipo: '', texto: '' };
const SEM_INVALIDOS = { nome: false, descricao: false };

export default function useEdicao(ponteRef) {
  const [status, setStatus] = useState(SEM_STATUS);
  const [invalidos, setInvalidos] = useState(SEM_INVALIDOS);
  const [gravando, definirGravando, gravandoRef] = useEstadoRef(false);
  const [dialogo, definirDialogo, dialogoRef] = useEstadoRef(null);
  const [erroDialogo, setErroDialogo] = useState('');
  const [excluirInfo, setExcluirInfo] = useState(null);
  const [seletorInfo, setSeletorInfo] = useState(null);
  const [confirmacao, setConfirmacao] = useState(null);
  const resolverConfirmacao = useRef(null);

  const abrirDialogo = useCallback(nome => { setErroDialogo(''); definirDialogo(nome); }, [definirDialogo]);

  // `escrever` faz a gravação (e só ela); `reler` lê de volta o que mudou; `confirmar(relido)` diz se a leitura
  // mostra o efeito esperado (true/false) ou null se não dá para saber. `dialogo` = janela aberta pela ação.
  const gravar = useCallback(async ({ rotulo, escrever, reler, confirmar, sucesso, falha, dialogo: nomeDialogo = null }) => {
    const ponte = ponteRef.current;
    if (gravandoRef.current) return { ok: false, ocupado: true };
    const geracaoInicial = ponte.geracao();
    const mudou = () => ponte.geracao() !== geracaoInicial;
    definirGravando(true);
    if (nomeDialogo) setErroDialogo('');
    else setStatus({ tipo: 'andamento', texto: rotulo + '…' });
    setInvalidos(SEM_INVALIDOS);

    let dados, erro = null;
    try { dados = await escrever(); } catch (e) { erro = e; }

    if (erro instanceof ErroHttp && erro.status === 401) {
      definirGravando(false);
      ponte.expirar();
      return { ok: false };
    }
    const validacao = erro instanceof ErroValidacao;
    const escreveu = !erro;
    const incerto = !!erro && !validacao && (!(erro instanceof ErroGravacao) || erro.incerto);
    // Qualquer coisa que possa ter alterado o ACTO deixa a Tela 1 desatualizada e invalida o que estava guardado.
    if (escreveu || incerto) { ponte.invalidar(); ponte.aoAlterar(); }

    let relido, confirmado = null, erroLeitura = null;
    if (!validacao && !mudou()) {
      try {
        relido = await reler(dados);
        if (!mudou() && confirmar) confirmado = confirmar(relido, dados);
      } catch (e) {
        if (e instanceof ErroHttp && e.status === 401) { definirGravando(false); ponte.expirar(); return { ok: false }; }
        erroLeitura = e;
      }
    }
    definirGravando(false);
    if (mudou()) return { ok: escreveu, escreveu, confirmado, erroLeitura: !!erroLeitura };

    const { tipo, mensagem } = resultadoDaGravacao({ erro, validacao, escreveu, incerto, confirmado, erroLeitura, sucesso, falha });
    // Erro sem efeito (recusa ou validação) mantém a janela aberta para corrigir; qualquer outro resultado a fecha.
    // Se a janela já não estiver aberta, a mensagem não pode se perder: vai para a linha de status da tela.
    const abertaAinda = nomeDialogo && dialogoRef.current === nomeDialogo;
    if (abertaAinda && tipo === 'erro' && !escreveu && !incerto) {
      setErroDialogo(mensagem);
    } else {
      if (abertaAinda) definirDialogo(null);
      setStatus({ tipo, texto: mensagem });
    }
    return { ok: tipo === 'ok', escreveu, confirmado, erroLeitura: !!erroLeitura };
  }, [ponteRef, gravandoRef, definirGravando, dialogoRef, definirDialogo]);

  const lerAba = consulta => async () => {
    const resposta = await ponteRef.current.relerAba(consulta);
    if (resposta.obsoleto) return null;
    if (!resposta.ok) throw resposta.erro;
    return resposta.resultado;
  };
  const dosVinculos = (relido, campo) => (relido ? new Set(relido.linhas.map(linha => linha[campo]).filter(Boolean)) : null);

  // ── Janela de confirmação (ações destrutivas) ──

  const pedirConfirmacao = useCallback(({ titulo, texto, rotuloOk }) => new Promise(resolver => {
    resolverConfirmacao.current = resolver;
    setConfirmacao({ titulo, texto, rotuloOk });
  }), []);

  const responderConfirmacao = useCallback(aceito => {
    const resolver = resolverConfirmacao.current;
    resolverConfirmacao.current = null;
    setConfirmacao(null);
    if (resolver) resolver(aceito);
  }, []);

  // ── Dados da estrutura: renomear ──

  const renomear = async ({ nome, descricao }) => {
    const ponte = ponteRef.current;
    const { sessao, no } = ponte.estado();
    if (!no || gravandoRef.current) return;
    const dados = validarDadosEstrutura({ nome, descricao });
    if (!dados.valido) {
      setInvalidos({ nome: !!dados.erros.nome, descricao: !!dados.erros.descricao });
      setStatus({ tipo: 'erro', texto: Object.values(dados.erros).join(' ') });
      return;
    }
    if (dados.nome === no.nome && dados.descricao === no.descricao) {
      setStatus({ tipo: 'aviso', texto: 'Nada para salvar: altere o nome ou a descrição da estrutura.' });
      return;
    }
    const resultado = await gravar({
      rotulo: 'Renomeando a estrutura',
      escrever: async () => {
        if (!(await validarNome(sessao, { codEstrutura: no.id, nome: dados.nome, descricao: dados.descricao }))) {
          setInvalidos(valor => ({ ...valor, nome: true }));
          throw new ErroValidacao('Nome já existe');
        }
        await renomearEstrutura(sessao, { codEstrutura: no.id, nome: dados.nome, descricao: dados.descricao });
      },
      reler: () => ponte.relerArvore({ id: no.id }),
      confirmar: raiz => {
        const novo = raiz && ponte.estado().no;
        return novo ? iguais(novo.nome, dados.nome) && iguais(novo.descricao, dados.descricao) : null;
      },
      sucesso: 'Nome e descrição da estrutura alterados.', falha: 'renomear a estrutura'
    });
    // Não foi aplicado: a releitura devolveu os campos ao valor do ACTO, mas o que o usuário digitou volta para ele ajustar e tentar de novo.
    if (!resultado.escreveu && resultado.confirmado !== true && ponte.estado().atual === no.id) {
      ponte.definirCampos({ nome: dados.nome, descricao: dados.descricao });
    }
  };

  // ── Opções da estrutura ──

  const mudarOpcao = async (opcao, valor) => {
    const ponte = ponteRef.current;
    const config = OPCOES[opcao];
    const { sessao, no } = ponte.estado();
    if (!no || gravandoRef.current) return;
    const resultado = await gravar({
      rotulo: config.rotulo, escrever: () => config.escrever(sessao, no.id, valor), reler: () => ponte.relerArvore({ id: no.id }),
      confirmar: raiz => (raiz ? config.esperado(ponte.estado().no) === valor : null), sucesso: config.sucesso, falha: config.falha
    });
    // Se não deu para reler, o valor real é desconhecido: a caixa fica indeterminada em vez de afirmar um valor.
    if (resultado && resultado.erroLeitura) ponte.marcarIndefinida(opcao);
  };

  // ── Integrantes ──

  const alterarIntegrante = (linha, campo, valor) => {
    const ponte = ponteRef.current;
    const { sessao, atual } = ponte.estado();
    if (gravandoRef.current || !atual || linha.codUsuario == null) return;
    const opcoes = { perfilComercial: linha.perfilComercial, atribuivelGestor: linha.atribuivelGestor, [campo]: valor };
    gravar({
      rotulo: 'Salvando as opções do integrante',
      escrever: () => definirOpcoesIntegrante(sessao, { codUsuario: linha.codUsuario, codEstrutura: atual, ...opcoes }),
      reler: lerAba('integrantes'),
      confirmar: relido => {
        const achado = relido && relido.linhas.find(item => item.codUsuario === linha.codUsuario);
        return relido ? !!achado && achado.perfilComercial === opcoes.perfilComercial && achado.atribuivelGestor === opcoes.atribuivelGestor : null;
      },
      sucesso: 'Opções do integrante salvas.', falha: 'salvar as opções do integrante'
    });
  };

  const removerDaEstrutura = async linha => {
    const ponte = ponteRef.current;
    const { sessao, atual } = ponte.estado();
    if (gravandoRef.current || !atual || linha.codUsuario == null) return;
    const nome = `${linha.nome} ${linha.sobrenome}`.trim();
    if (!(await pedirConfirmacao({ titulo: 'Remover integrante', texto: `Remover ${nome} desta estrutura? O integrante continua cadastrado no ACTO; só o vínculo com esta estrutura é removido.`, rotuloOk: 'Remover integrante' }))) return;
    if (ponte.estado().atual !== atual) return;
    await gravar({
      rotulo: 'Removendo o integrante',
      escrever: () => removerIntegrante(sessao, { codUsuario: linha.codUsuario, codEstrutura: atual }),
      reler: lerAba('integrantes'),
      confirmar: relido => { const codigos = dosVinculos(relido, 'codUsuario'); return codigos ? !codigos.has(linha.codUsuario) : null; },
      sucesso: 'Integrante removido.', falha: 'remover o integrante'
    });
  };

  const adicionarEscolhido = async (codUsuario, titulo) => {
    const ponte = ponteRef.current;
    const { sessao, atual } = ponte.estado();
    if (gravandoRef.current || !atual) return;
    await gravar({
      rotulo: 'Adicionando o integrante',
      escrever: () => adicionarIntegrante(sessao, { codUsuario, codEstrutura: atual }),
      reler: lerAba('integrantes'),
      confirmar: relido => { const codigos = dosVinculos(relido, 'codUsuario'); return codigos ? codigos.has(codUsuario) : null; },
      sucesso: `${titulo} adicionado(a).`, falha: 'adicionar o integrante'
    });
  };

  // ── Locais e entidades ──

  const removerVinculo = async (tipoVinculo, linha) => {
    const ponte = ponteRef.current;
    const config = VINCULOS[tipoVinculo];
    const { sessao, atual } = ponte.estado();
    if (gravandoRef.current || !atual || linha[config.campo] == null) return;
    if (!(await pedirConfirmacao({ titulo: `Remover ${config.tipo}`, texto: `Remover ${linha.nome || linha.razaoSocial} desta estrutura? Só o vínculo com esta estrutura é removido.`, rotuloOk: `Remover ${config.tipo}` }))) return;
    if (ponte.estado().atual !== atual) return;
    await gravar({
      rotulo: `Removendo ${config.rotulo}`,
      escrever: () => config.remover(sessao, { codEstrutura: atual, registro: linha.remocao }),
      reler: lerAba(config.consulta),
      confirmar: relido => { const codigos = dosVinculos(relido, config.campo); return codigos ? !codigos.has(linha[config.campo]) : null; },
      sucesso: config.sucesso, falha: config.falha
    });
  };

  // ── Janelas ──

  const abrirNova = () => {
    const { no } = ponteRef.current.estado();
    if (!no || gravandoRef.current) return;
    abrirDialogo('nova');
  };

  const salvarNova = async ({ nome, descricao }) => {
    const ponte = ponteRef.current;
    const { sessao, no } = ponte.estado();
    if (!no || gravandoRef.current) return;
    const dados = validarDadosEstrutura({ nome, descricao });
    if (!dados.valido) { setErroDialogo(Object.values(dados.erros).join(' ')); return; }
    let novoId = null;
    await gravar({
      rotulo: 'Criando a estrutura',
      escrever: async () => {
        if (!(await validarNome(sessao, { codEstrutura: 0, nome: dados.nome }))) throw new ErroValidacao('Nome já existe');
        novoId = await criarEstrutura(sessao, { codEstruturaPai: no.id, nome: dados.nome, descricao: dados.descricao });
      },
      reler: () => ponte.relerArvore({ id: no.id, expandir: [no.id] }),
      confirmar: raiz => (raiz && novoId ? todosIds(raiz).has(String(novoId)) : null),
      sucesso: 'Estrutura criada.', falha: 'criar a estrutura', dialogo: 'nova'
    });
  };

  const abrirExcluir = () => {
    const ponte = ponteRef.current;
    const { no } = ponte.estado();
    if (!no || gravandoRef.current) return;
    const partes = [['integrantes', 'integrante(s)'], ['locais', 'local(is)'], ['entidades', 'entidade(s)']]
      .filter(([consulta]) => ponte.abaCarregada(consulta))
      .map(([consulta, rotulo]) => [ponte.linhasDe(consulta).length, rotulo]).filter(([quantidade]) => quantidade > 0)
      .map(([quantidade, rotulo]) => `${quantidade} ${rotulo}`);
    setExcluirInfo({
      nome: no.nome,
      subordinadas: contarNos(no) - 1,
      vinculos: partes.length ? `Vínculos que esta estrutura ainda tem: ${partes.join(', ')}.` : ''
    });
    abrirDialogo('excluir');
  };

  const confirmarExcluir = async motivoDigitado => {
    const ponte = ponteRef.current;
    const { sessao, no, raiz } = ponte.estado();
    // Com subordinadas o resultado no ACTO não foi comprovado (pode recusar ou excluir em cadeia): fica travado.
    if (!no || gravandoRef.current || contarNos(no) > 1) return;
    const { motivo, erro } = validarMotivo(motivoDigitado);
    if (erro) { setErroDialogo(erro); return; }
    const eraRaiz = no.id === raiz.id;
    const resultado = await gravar({
      rotulo: 'Excluindo a estrutura',
      escrever: () => excluirEstrutura(sessao, { codEstrutura: no.id, motivo }),
      reler: async () => {
        // Excluída a raiz aberta, a árvore dela deixa de existir: é essa a prova de que foi excluída.
        try { return await ponte.relerArvore({ reserva: no.paiId, expandir: [no.paiId] }); }
        catch (erroLeitura) { if (eraRaiz && erroLeitura instanceof ArvoreInexistente) return 'removida'; throw erroLeitura; }
      },
      confirmar: relido => (relido === 'removida' ? true : relido ? !todosIds(relido).has(no.id) : null),
      sucesso: 'Estrutura excluída.', falha: 'excluir a estrutura', dialogo: 'excluir'
    });
    // A estrutura aberta já não existe mais (a resposta do ACTO ou a releitura provam): não há o que mostrar, então a
    // tela volta para a lista. Vale também quando o ACTO devolveu erro mas a releitura mostra a exclusão aplicada.
    if (eraRaiz && (resultado.confirmado === true || (resultado.escreveu && resultado.confirmado !== false))) {
      avisarGlobal('Alteração salva', resultado.escreveu ? 'Estrutura excluída.' : 'O ACTO devolveu erro, mas a releitura confirma que a estrutura foi excluída.');
      ponte.sair();
    }
  };

  const abrirSeletor = tipo => {
    const { atual, no } = ponteRef.current.estado();
    if (gravandoRef.current || !atual) return;
    setSeletorInfo({ tipo, destino: `Será vinculado à estrutura: ${no ? no.nome : atual}` });
    abrirDialogo('seletor');
  };

  const salvarSeletor = async codigos => {
    const ponte = ponteRef.current;
    const tipo = seletorInfo && seletorInfo.tipo;
    if (!tipo || gravandoRef.current || !codigos.length) return;
    const cfg = SELETORES[tipo];
    const { sessao, atual } = ponte.estado();
    await gravar({
      rotulo: cfg.botao,
      escrever: () => cfg.incluir(sessao, { codEstrutura: atual, codigos }),
      reler: lerAba(cfg.consulta),
      confirmar: relido => { const presentes = dosVinculos(relido, cfg.campo); return presentes ? codigos.every(codigo => presentes.has(codigo)) : null; },
      sucesso: codigos.length > 1 ? cfg.sucessoPlural : cfg.sucesso, falha: cfg.falha, dialogo: 'seletor'
    });
  };

  const fecharDialogo = () => { if (!gravandoRef.current) definirDialogo(null); };

  // Trocou a estrutura mostrada (ou a tela abriu): nada da anterior pode sobrar.
  const reiniciar = useCallback(() => {
    setStatus(SEM_STATUS);
    setInvalidos(SEM_INVALIDOS);
    setErroDialogo('');
    definirDialogo(null);
    setSeletorInfo(null);
    setExcluirInfo(null);
    setConfirmacao(null);
    if (resolverConfirmacao.current) { resolverConfirmacao.current(false); resolverConfirmacao.current = null; }
  }, [definirDialogo]);

  return {
    gravando, status, invalidos, dialogo, erroDialogo, excluirInfo, seletorInfo, confirmacao,
    renomear, mudarOpcao, alterarIntegrante, removerDaEstrutura, adicionarEscolhido,
    removerLocal: linha => removerVinculo('locais', linha), removerEntidade: linha => removerVinculo('entidades', linha),
    abrirNova, salvarNova, abrirExcluir, confirmarExcluir, abrirSeletor, salvarSeletor, fecharDialogo, responderConfirmacao, reiniciar
  };
}

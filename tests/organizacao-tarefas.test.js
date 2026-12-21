import { test } from 'node:test';
import assert from 'node:assert/strict';
import { reduzir } from '../src/features/organizacao-tarefas/lib/reducer.js';
import { estadoInicial, ETAPAS_PADRAO, USUARIO_LOCAL, dataValida } from '../src/features/organizacao-tarefas/lib/modelo.js';
import { permissoes } from '../src/features/organizacao-tarefas/lib/permissoes.js';
import {
  FILTROS_VAZIOS, atividadesRecentes, convitesDoUsuario, estaConcluida, filtrarTarefas, gradeDoMes, notificacoes, ordenarTarefas, progressoTarefa,
  quadrosDoUsuario, situacaoPrazo, somarDias, tarefasPendentes,
} from '../src/features/organizacao-tarefas/lib/consultas.js';
import { carregar, salvar, validar } from '../src/features/organizacao-tarefas/services/armazenamento.js';

const DONO = USUARIO_LOCAL.id;
let relogio = 0;
const agora = () => new Date(Date.UTC(2026, 11, 16, 12, 0, relogio++)).toISOString();
const aplicar = (estado, acao) => reduzir(estado, { autor: DONO, autorNome: 'Você', agora: agora(), ...acao });

function quadroCompartilhado() {
  let estado = aplicar(estadoInicial(), { tipo: 'QUADRO_CRIAR', dados: { nome: 'Equipe', tipo: 'compartilhado' } });
  const quadroId = estado.quadros[0].id;
  estado = aplicar(estado, { tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { nome: 'Ana Souza', email: 'ana@exemplo.gov.br', perfil: 'editor' } });
  estado = aplicar(estado, { tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { nome: 'Davi Lima', usuario: 'davi', perfil: 'visualizador' } });
  const [, ana, davi] = estado.quadros[0].participantes;
  return { estado, quadroId, ana, davi };
}

test('quadro novo tem as etapas padrão e o criador como proprietário', () => {
  const estado = aplicar(estadoInicial(), { tipo: 'QUADRO_CRIAR', dados: { nome: '  Meu   quadro ', tipo: 'pessoal' } });
  const quadro = estado.quadros[0];
  assert.equal(quadro.nome, 'Meu quadro');
  assert.deepEqual(quadro.etapas.map((e) => e.nome), ETAPAS_PADRAO);
  assert.deepEqual(quadro.participantes.map((p) => [p.id, p.perfil]), [[DONO, 'proprietario']]);
  assert.equal(quadro.historico.length, 1);
});

test('favoritos são individuais e arquivamento é reversível apenas pelo proprietário', () => {
  let { estado, quadroId, ana } = quadroCompartilhado();
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'Pendente', responsaveis: [DONO] } });
  const tarefa = estado.quadros[0].tarefas[0];
  estado = aplicar(estado, { tipo: 'QUADRO_FAVORITAR', quadroId });
  estado = aplicar(estado, { tipo: 'QUADRO_FAVORITAR', quadroId, autor: ana.id });
  estado = aplicar(estado, { tipo: 'QUADRO_FAVORITAR', quadroId });
  assert.deepEqual(estado.quadros[0].favoritos, [ana.id]);
  assert.equal(aplicar(estado, { tipo: 'QUADRO_FAVORITAR', quadroId, autor: 'estranho' }), estado);
  assert.equal(aplicar(estado, { tipo: 'QUADRO_ARQUIVAR', quadroId, valor: true, autor: ana.id, perfilForcado: 'proprietario' }), estado);
  const arquivado = aplicar(estado, { tipo: 'QUADRO_ARQUIVAR', quadroId, valor: true });
  assert.equal(arquivado.quadros[0].arquivado, true);
  assert.deepEqual(arquivado.quadros[0].tarefas[0], tarefa);
  assert.equal(tarefasPendentes(arquivado, DONO).length, 0);
  assert.equal(permissoes(arquivado.quadros[0], DONO).editarTarefas, false);
  assert.equal(aplicar(arquivado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'Não criar' } }), arquivado);
  assert.equal(aplicar(arquivado, { tipo: 'QUADRO_ARQUIVAR', quadroId, valor: false, autor: ana.id }), arquivado);
  const restaurado = aplicar(arquivado, { tipo: 'QUADRO_ARQUIVAR', quadroId, valor: false });
  assert.deepEqual(restaurado.quadros[0].tarefas[0], tarefa);
  assert.equal(tarefasPendentes(restaurado, DONO).length, 1);
});

test('cartão criado com etiquetas, estimativa e dependências mantém dados e remove referências excluídas', () => {
  let { estado, quadroId } = quadroCompartilhado();
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'Primeira' } });
  const primeira = estado.quadros[0].tarefas[0];
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'Segunda', etiquetas: [' Cliente ', 'Cliente'], estimativa: ' 4h ', dependencias: [primeira.id, primeira.id, 'inexistente'] } });
  const segunda = estado.quadros[0].tarefas[1];
  assert.deepEqual(segunda.etiquetas, ['Cliente']);
  assert.equal(segunda.estimativa, '4h');
  assert.deepEqual(segunda.dependencias, [primeira.id]);
  assert.deepEqual(filtrarTarefas(estado.quadros[0], { ...FILTROS_VAZIOS, etiqueta: 'Cliente' }).map(t => t.id), [segunda.id]);
  estado = aplicar(estado, { tipo: 'TAREFA_EDITAR', quadroId, tarefaId: segunda.id, dados: { dependencias: [segunda.id, primeira.id], estimativa: '2 dias' } });
  assert.deepEqual(estado.quadros[0].tarefas[1].dependencias, [primeira.id]);
  assert.equal(estado.quadros[0].tarefas[1].estimativa, '2 dias');
  estado = aplicar(estado, { tipo: 'TAREFA_EXCLUIR', quadroId, tarefaId: primeira.id });
  assert.deepEqual(estado.quadros[0].tarefas[0].dependencias, []);
});

test('quadro conserva configurações de criação e a última etapa como conclusão', () => {
  let estado = aplicar(estadoInicial(), { tipo: 'QUADRO_CRIAR', dados: {
    nome: 'Projeto', etapas: ['Planejamento', 'Execução', 'Entregue'], icone: 'foguete', visaoInicial: 'timeline',
    recursos: { checklist: false, etiquetas: true },
  } });
  const quadro = estado.quadros[0];
  assert.deepEqual(quadro.etapas.map(e => e.nome), ['Planejamento', 'Execução', 'Entregue']);
  assert.equal(quadro.icone, 'foguete');
  assert.equal(quadro.visaoInicial, 'timeline');
  assert.equal(quadro.recursos.checklist, false);
  assert.equal(quadro.recursos.etiquetas, true);
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId: quadro.id, dados: { titulo: 'Entrega', etapaId: quadro.etapas[2].id } });
  assert.equal(estaConcluida(estado.quadros[0], estado.quadros[0].tarefas[0]), true);
  estado = aplicar(estado, { tipo: 'TAREFA_EDITAR', quadroId: quadro.id, tarefaId: estado.quadros[0].tarefas[0].id, dados: { etiquetas: [' Cliente ', 'Cliente', 'Urgente'] } });
  assert.deepEqual(estado.quadros[0].tarefas[0].etiquetas, ['Cliente', 'Urgente']);
});

test('participantes só entram em quadro compartilhado, sem duplicar, e o proprietário não é alterado', () => {
  const pessoal = aplicar(estadoInicial(), { tipo: 'QUADRO_CRIAR', dados: { nome: 'Só meu', tipo: 'pessoal' } });
  assert.equal(aplicar(pessoal, { tipo: 'PARTICIPANTE_ADICIONAR', quadroId: pessoal.quadros[0].id, dados: { nome: 'Ana' } }), pessoal);
  const { estado, quadroId, ana } = quadroCompartilhado();
  assert.equal(aplicar(estado, { tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { email: 'ANA@exemplo.gov.br' } }), estado);
  assert.equal(aplicar(estado, { tipo: 'PARTICIPANTE_REMOVER', quadroId, participanteId: DONO }), estado);
  assert.equal(aplicar(estado, { tipo: 'PARTICIPANTE_PERFIL', quadroId, participanteId: DONO, perfil: 'visualizador' }), estado);
  const trocado = aplicar(estado, { tipo: 'PARTICIPANTE_PERFIL', quadroId, participanteId: ana.id, perfil: 'visualizador' });
  assert.equal(trocado.quadros[0].participantes.find((p) => p.id === ana.id).perfil, 'visualizador');
  // quadro com outros participantes não volta a ser pessoal
  assert.equal(aplicar(estado, { tipo: 'QUADRO_TIPO', quadroId, valor: 'pessoal' }), estado);
});

test('usuário de teste adicionado por nome, e-mail ou usuário reaproveita o próprio id e vê o quadro', () => {
  const gustavo = { autor: 'gustavo-berreto', autorNome: 'Gustavo Barreto', autorEmail: 'gustavo.berreto@teste.iacto', autorUsuario: 'gustavo.berreto' };
  let estado = reduzir(estadoInicial(), { ...gustavo, agora: agora(), tipo: 'QUADRO_CRIAR', dados: { nome: 'Equipe', tipo: 'compartilhado' } });
  const quadroId = estado.quadros[0].id;
  estado = reduzir(estado, { ...gustavo, agora: agora(), tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { nome: 'isis almeida', perfil: 'editor' } });
  const [dono, isis] = estado.quadros[0].participantes;
  assert.equal(dono.usuario, 'gustavo.berreto');
  assert.deepEqual([isis.id, isis.nome, isis.usuario, isis.perfil], ['isis-almeida', 'Isis Almeida', 'isis.almeida', 'editor']);
  assert.equal(reduzir(estado, { ...gustavo, agora: agora(), tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { email: 'ISIS.ALMEIDA@teste.iacto' } }), estado);
  assert.equal(permissoes(estado.quadros[0], 'isis-almeida').editarTarefas, true);
});

test('convite: usuário com conta só vê o quadro depois de aceitar; recusar o remove e avisa o dono', () => {
  const gustavo = { autor: 'gustavo-berreto', autorNome: 'Gustavo Barreto', agora: agora() };
  let estado = reduzir(estadoInicial(), { ...gustavo, tipo: 'QUADRO_CRIAR', dados: { nome: 'Equipe', tipo: 'compartilhado' } });
  const quadroId = estado.quadros[0].id;
  estado = reduzir(estado, { ...gustavo, agora: agora(), tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { nome: 'Isis Almeida', perfil: 'editor' } });
  estado = reduzir(estado, { ...gustavo, agora: agora(), tipo: 'PARTICIPANTE_ADICIONAR', quadroId, dados: { nome: 'Pessoa Simulada', perfil: 'editor' } });
  assert.equal(quadrosDoUsuario(estado, 'isis-almeida').length, 0);
  const [convite] = convitesDoUsuario(estado, 'isis-almeida');
  assert.deepEqual([convite.quadro.id, convite.convidadoPor, convite.perfil], [quadroId, 'Gustavo Barreto', 'editor']);
  assert.equal(estado.quadros[0].participantes.find((p) => p.nome === 'Pessoa Simulada').convite, undefined);

  const aceito = reduzir(estado, { autor: 'isis-almeida', autorNome: 'Isis Almeida', agora: agora(), tipo: 'CONVITE_ACEITAR', quadroId });
  assert.equal(quadrosDoUsuario(aceito, 'isis-almeida').length, 1);
  assert.equal(convitesDoUsuario(aceito, 'isis-almeida').length, 0);
  assert.equal(notificacoes(aceito, 'gustavo-berreto')[0].texto, 'Isis Almeida aceitou o convite para o quadro.');

  const recusado = reduzir(estado, { autor: 'isis-almeida', autorNome: 'Isis Almeida', agora: agora(), tipo: 'CONVITE_RECUSAR', quadroId });
  assert.equal(recusado.quadros[0].participantes.some((p) => p.id === 'isis-almeida'), false);
  assert.equal(notificacoes(recusado, 'gustavo-berreto')[0].texto, 'Isis Almeida recusou o convite para o quadro.');
  // Ninguém aceita convite alheio, e quem não foi convidado não muda nada.
  assert.equal(reduzir(estado, { autor: 'douglas', autorNome: 'Douglas', agora: agora(), tipo: 'CONVITE_ACEITAR', quadroId }), estado);
});

test('permissões por perfil: proprietário, editor e visualizador', () => {
  const { estado, quadroId, ana, davi } = quadroCompartilhado();
  const quadro = estado.quadros[0];
  assert.deepEqual(permissoes(quadro, DONO), { ver: true, editarTarefas: true, editarQuadro: true, gerenciarEtapas: true, gerenciarParticipantes: true, excluirQuadro: true });
  assert.equal(permissoes(quadro, ana.id).editarTarefas, true);
  assert.equal(permissoes(quadro, ana.id).gerenciarParticipantes, false);
  assert.equal(permissoes(quadro, davi.id).editarTarefas, false);
  assert.equal(permissoes(quadro, 'desconhecido').ver, false);

  const comoVisualizador = (acao) => aplicar(estado, { ...acao, quadroId, autor: davi.id });
  assert.equal(comoVisualizador({ tipo: 'TAREFA_CRIAR', dados: { titulo: 'x' } }), estado);
  const comoEditor = (base, acao) => aplicar(base, { ...acao, quadroId, autor: ana.id });
  const criado = comoEditor(estado, { tipo: 'TAREFA_CRIAR', dados: { titulo: 'Tarefa da Ana' } });
  assert.equal(criado.quadros[0].tarefas.length, 1);
  assert.equal(comoEditor(estado, { tipo: 'ETAPA_ADICIONAR', nome: 'Nova' }), estado);
  assert.equal(comoEditor(estado, { tipo: 'QUADRO_EXCLUIR' }), estado);
  assert.equal(comoEditor(estado, { tipo: 'PARTICIPANTE_REMOVER', participanteId: davi.id }), estado);
  assert.equal(aplicar(estado, { tipo: 'TIPO_INEXISTENTE', quadroId }), estado);
  assert.equal(aplicar(estado, { tipo: 'QUADRO_EXCLUIR', quadroId }).quadros.length, 0);
});

test('tarefas: criar, editar, mover entre etapas com posição, concluir e excluir', () => {
  let { estado, quadroId } = quadroCompartilhado();
  const [aFazer, andamento, , feito] = estado.quadros[0].etapas;
  for (const titulo of ['A', 'B', 'C']) estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo, etapaId: aFazer.id } });
  const id = (titulo) => estado.quadros[0].tarefas.find((t) => t.titulo === titulo).id;
  assert.equal(aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: '   ' } }), estado);

  estado = aplicar(estado, { tipo: 'TAREFA_MOVER', quadroId, tarefaId: id('C'), etapaId: aFazer.id, indice: 0 });
  assert.deepEqual(estado.quadros[0].tarefas.filter((t) => t.etapaId === aFazer.id).map((t) => t.titulo), ['C', 'A', 'B']);
  estado = aplicar(estado, { tipo: 'TAREFA_MOVER', quadroId, tarefaId: id('A'), etapaId: andamento.id });
  assert.equal(estado.quadros[0].tarefas.find((t) => t.titulo === 'A').etapaId, andamento.id);
  assert.match(estado.quadros[0].historico[0].texto, /moveu “A” para Em andamento/);
  estado = aplicar(estado, { tipo: 'TAREFA_MOVER', quadroId, tarefaId: id('A'), etapaId: feito.id });
  assert.ok(estado.quadros[0].tarefas.find((t) => t.titulo === 'A').concluidaEm);
  estado = aplicar(estado, { tipo: 'TAREFA_MOVER', quadroId, tarefaId: id('A'), etapaId: aFazer.id });
  assert.equal(estado.quadros[0].tarefas.find((t) => t.titulo === 'A').concluidaEm, null);
  assert.equal(aplicar(estado, { tipo: 'TAREFA_MOVER', quadroId, tarefaId: id('A'), etapaId: 'etapa-fantasma' }), estado);
  const mesma = aplicar(estado, { tipo: 'TAREFA_MOVER', quadroId, tarefaId: id('C'), etapaId: aFazer.id, indice: 0 });
  assert.equal(mesma, estado);

  estado = aplicar(estado, { tipo: 'TAREFA_EDITAR', quadroId, tarefaId: id('B'), dados: { titulo: 'B2', prioridade: 'urgente', prazo: '2026-02-30', descricao: 'x' } });
  const editada = estado.quadros[0].tarefas.find((t) => t.titulo === 'B2');
  assert.equal(editada.prioridade, 'urgente');
  assert.equal(editada.prazo, null); // data inexistente é ignorada
  estado = aplicar(estado, { tipo: 'TAREFA_EXCLUIR', quadroId, tarefaId: id('B2') });
  assert.equal(estado.quadros[0].tarefas.some((t) => t.titulo === 'B2'), false);
});

test('responsáveis só podem ser participantes e a remoção do participante limpa as atribuições', () => {
  let { estado, quadroId, ana } = quadroCompartilhado();
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'Atribuída', responsaveis: [ana.id, 'intruso'] } });
  const tarefa = estado.quadros[0].tarefas[0];
  assert.deepEqual(tarefa.responsaveis, [ana.id]);
  estado = aplicar(estado, { tipo: 'PARTICIPANTE_REMOVER', quadroId, participanteId: ana.id });
  assert.deepEqual(estado.quadros[0].tarefas[0].responsaveis, []);
});

test('subtarefas, checklists, comentários e anexos respeitam limites e quem comentou', () => {
  let { estado, quadroId, ana } = quadroCompartilhado();
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'Rica' } });
  const tarefaId = estado.quadros[0].tarefas[0].id;
  const t = () => estado.quadros[0].tarefas[0];
  estado = aplicar(estado, { tipo: 'SUBTAREFA_ADICIONAR', quadroId, tarefaId, titulo: 'Passo 1' });
  estado = aplicar(estado, { tipo: 'SUBTAREFA_ALTERNAR', quadroId, tarefaId, itemId: t().subtarefas[0].id });
  estado = aplicar(estado, { tipo: 'CHECKLIST_ADICIONAR', quadroId, tarefaId, titulo: 'Revisão' });
  estado = aplicar(estado, { tipo: 'CHECKLIST_ITEM_ADICIONAR', quadroId, tarefaId, checklistId: t().checklists[0].id, texto: 'Item 1' });
  estado = aplicar(estado, { tipo: 'CHECKLIST_ITEM_ADICIONAR', quadroId, tarefaId, checklistId: t().checklists[0].id, texto: 'Item 2' });
  estado = aplicar(estado, { tipo: 'CHECKLIST_ITEM_ALTERNAR', quadroId, tarefaId, checklistId: t().checklists[0].id, itemId: t().checklists[0].itens[0].id });
  assert.deepEqual(progressoTarefa(t()), { total: 3, feitos: 2 });

  estado = aplicar(estado, { tipo: 'COMENTARIO_ADICIONAR', quadroId, tarefaId, texto: 'Primeiro', autor: ana.id });
  estado = aplicar(estado, { tipo: 'COMENTARIO_ADICIONAR', quadroId, tarefaId, texto: 'Do dono' });
  const [daAna, doDono] = t().comentarios;
  assert.equal(daAna.autorNome, 'Ana Souza');
  assert.equal(aplicar(estado, { tipo: 'COMENTARIO_EXCLUIR', quadroId, tarefaId, comentarioId: doDono.id, autor: ana.id }), estado);
  assert.equal(aplicar(estado, { tipo: 'COMENTARIO_EXCLUIR', quadroId, tarefaId, comentarioId: daAna.id }).quadros[0].tarefas[0].comentarios.length, 1);

  const anexo = { nome: 'nota.txt', tamanho: 10, tipo: 'text/plain', dados: 'data:text/plain;base64,AAAA' };
  estado = aplicar(estado, { tipo: 'ANEXO_ADICIONAR', quadroId, tarefaId, anexo });
  assert.equal(t().anexos.length, 1);
  assert.equal(aplicar(estado, { tipo: 'ANEXO_ADICIONAR', quadroId, tarefaId, anexo: { ...anexo, tamanho: 500 * 1024 } }), estado);
  for (let i = 0; i < 4; i++) estado = aplicar(estado, { tipo: 'ANEXO_ADICIONAR', quadroId, tarefaId, anexo });
  assert.equal(t().anexos.length, 5);
  assert.equal(aplicar(estado, { tipo: 'ANEXO_ADICIONAR', quadroId, tarefaId, anexo }), estado);
});

test('etapas: nova entra antes da concluída; só exclui etapa vazia e mantém duas', () => {
  let { estado, quadroId } = quadroCompartilhado();
  estado = aplicar(estado, { tipo: 'ETAPA_ADICIONAR', quadroId, nome: 'Bloqueado' });
  const nomes = estado.quadros[0].etapas.map((e) => e.nome);
  assert.deepEqual(nomes, ['A fazer', 'Em andamento', 'Em validação', 'Bloqueado', 'Concluído']);
  const bloqueado = estado.quadros[0].etapas[3];
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo: 'x', etapaId: bloqueado.id } });
  assert.equal(aplicar(estado, { tipo: 'ETAPA_EXCLUIR', quadroId, etapaId: bloqueado.id }), estado);
  estado = aplicar(estado, { tipo: 'TAREFA_EXCLUIR', quadroId, tarefaId: estado.quadros[0].tarefas[0].id });
  estado = aplicar(estado, { tipo: 'ETAPA_EXCLUIR', quadroId, etapaId: bloqueado.id });
  assert.equal(estado.quadros[0].etapas.length, 4);
  estado = aplicar(estado, { tipo: 'ETAPA_RENOMEAR', quadroId, etapaId: estado.quadros[0].etapas[0].id, nome: 'Backlog' });
  assert.equal(estado.quadros[0].etapas[0].nome, 'Backlog');
});

test('notificações: só o que outras pessoas fizeram e diz respeito ao participante; marcar como lidas', () => {
  let { estado, quadroId, ana } = quadroCompartilhado();
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, autor: ana.id, dados: { titulo: 'Para o dono', responsaveis: [DONO] } });
  const tarefaId = estado.quadros[0].tarefas[0].id;
  estado = aplicar(estado, { tipo: 'COMENTARIO_ADICIONAR', quadroId, tarefaId, autor: ana.id, texto: 'Oi' });
  estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, autor: ana.id, dados: { titulo: 'Sem relação' } });
  const lista = notificacoes(estado, DONO);
  assert.ok(lista.some((n) => n.tipo === 'atribuicao' && /atribuiu “Para o dono”/.test(n.texto)));
  assert.ok(lista.some((n) => n.tipo === 'comentario'));
  assert.ok(!lista.some((n) => /Sem relação/.test(n.texto)));
  assert.ok(lista.every((n) => n.autorId !== DONO && !n.lida));
  assert.equal(notificacoes(estado, ana.id).filter((n) => n.tipo === 'atribuicao').length, 0);
  estado = aplicar(estado, { tipo: 'NOTIFICACOES_LER', agora: new Date(Date.UTC(2030, 0, 1)).toISOString() });
  assert.ok(notificacoes(estado, DONO).every((n) => n.lida));
});

test('pendências, prazos, filtros, ordenação e atividades', () => {
  let { estado, quadroId, ana } = quadroCompartilhado();
  const hoje = '2026-12-16';
  const nova = (titulo, extra) => { estado = aplicar(estado, { tipo: 'TAREFA_CRIAR', quadroId, dados: { titulo, ...extra } }); };
  nova('Atrasada', { prazo: '2026-12-10', responsaveis: [DONO], prioridade: 'alta' });
  nova('Hoje', { prazo: hoje, responsaveis: [DONO, ana.id] });
  nova('Semana', { prazo: '2026-12-20', prioridade: 'urgente' });
  nova('Sem prazo', {});
  const feito = estado.quadros[0].etapas.at(-1).id;
  nova('Concluída', { prazo: '2026-12-01', responsaveis: [DONO], etapaId: feito });
  const quadro = estado.quadros[0];
  const titulos = (lista) => lista.map((t) => t.titulo).sort();
  assert.equal(situacaoPrazo(quadro, quadro.tarefas.find((t) => t.titulo === 'Atrasada'), hoje), 'atrasada');
  assert.equal(situacaoPrazo(quadro, quadro.tarefas.find((t) => t.titulo === 'Concluída'), hoje), 'concluida');
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, prazo: 'atrasadas' }, hoje)), ['Atrasada']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, prazo: 'hoje' }, hoje)), ['Hoje']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, prazo: 'semana' }, hoje)), ['Hoje', 'Semana']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, prazo: 'sem-prazo' }, hoje)), ['Sem prazo']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, responsavel: ana.id }, hoje)), ['Hoje']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, responsavel: 'sem-responsavel' }, hoje)), ['Sem prazo', 'Semana']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, prioridade: 'urgente' }, hoje)), ['Semana']);
  assert.deepEqual(titulos(filtrarTarefas(quadro, { ...FILTROS_VAZIOS, busca: 'ATRASADA' }, hoje)), ['Atrasada']);
  assert.deepEqual(ordenarTarefas(quadro, quadro.tarefas, 'prazo').map((t) => t.titulo).slice(0, 3), ['Concluída', 'Atrasada', 'Hoje']);
  assert.deepEqual(ordenarTarefas(quadro, quadro.tarefas, 'prioridade', 'desc')[0].titulo, 'Semana');
  assert.deepEqual(tarefasPendentes(estado, DONO, hoje).map((p) => p.tarefa.titulo), ['Atrasada', 'Hoje']);
  assert.ok(atividadesRecentes(estado, DONO, 3).length === 3);
  assert.equal(somarDias('2026-12-30', 3), '2027-01-02');
});

test('calendário: 5 ou 6 semanas começando no domingo, com os dias do mês marcados', () => {
  const dezembro = gradeDoMes(2026, 11);
  assert.equal(dezembro.length % 7, 0);
  assert.equal(dezembro[0].iso, '2026-11-29');
  assert.deepEqual(dezembro.filter((d) => d.doMes).map((d) => d.dia), Array.from({ length: 31 }, (_, i) => i + 1));
  assert.equal(gradeDoMes(2026, 1).length, 35);
  assert.ok(dataValida('2028-02-29') && !dataValida('2027-02-29'));
});

test('armazenamento recusa dados inválidos, salva e relata armazenamento cheio', () => {
  const memoria = new Map();
  const falso = { getItem: (k) => memoria.get(k) ?? null, setItem: (k, v) => memoria.set(k, v) };
  assert.deepEqual(carregar(falso), estadoInicial());
  const { estado } = quadroCompartilhado();
  assert.deepEqual(salvar(estado, falso), { ok: true });
  assert.deepEqual(carregar(falso).quadros.map((q) => q.nome), ['Equipe']);
  assert.deepEqual(validar({ versao: 99, quadros: [] }), estadoInicial());
  assert.deepEqual(validar({ versao: 1, quadros: [{ id: 'x' }, null, 5] }).quadros, []);
  falso.getItem = () => '{quebrado';
  assert.deepEqual(carregar(falso), estadoInicial());
  const cheio = { setItem() { throw Object.assign(new Error('x'), { name: 'QuotaExceededError' }); } };
  assert.match(salvar(estado, cheio).erro, /cheio/);
});

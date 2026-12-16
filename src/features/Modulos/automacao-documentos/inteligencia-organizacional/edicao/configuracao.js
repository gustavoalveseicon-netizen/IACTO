import { definirGrupoTrabalho, definirOperadoresDistribuicao, incluirEntidades, incluirLocais, listarEntidades, listarLocais, removerEntidade, removerLocal } from '../services/edicaoService.js';
import { lerEntidadesDisponiveis, lerLocaisDisponiveis } from '../lib/detalhesActo.js';

// Configuração das ações repetitivas da edição (seletores de catálogo, remoção de vínculo e opções da estrutura).

export const SELETORES = {
  locais: {
    titulo: 'Selecionar Local', rotuloBusca: 'Pesquisar local', botao: 'Adicionar local', consulta: 'locais', campo: 'codLocal',
    listar: listarLocais, ler: lerLocaisDisponiveis, incluir: incluirLocais, sucesso: 'Local adicionado.', sucessoPlural: 'Locais adicionados.',
    falha: 'adicionar o local', vazio: 'Nenhum local disponível para vincular.'
  },
  entidades: {
    titulo: 'Selecionar Entidade', rotuloBusca: 'Pesquisar entidade', botao: 'Adicionar entidade', consulta: 'entidades', campo: 'codContratoEntidade',
    listar: listarEntidades, ler: lerEntidadesDisponiveis, incluir: incluirEntidades, sucesso: 'Entidade adicionada.', sucessoPlural: 'Entidades adicionadas.',
    falha: 'adicionar a entidade', vazio: 'Nenhuma entidade disponível para vincular.'
  }
};

export const VINCULOS = {
  locais: { consulta: 'locais', tipo: 'local', campo: 'codLocal', remover: removerLocal, rotulo: 'o local', sucesso: 'Local removido.', falha: 'remover o local' },
  entidades: { consulta: 'entidades', tipo: 'entidade', campo: 'codContratoEntidade', remover: removerEntidade, rotulo: 'a entidade', sucesso: 'Entidade removida.', falha: 'remover a entidade' }
};

export const OPCOES = {
  grupo: {
    rotulo: 'Salvando o grupo de trabalho', escrever: (sessao, id, valor) => definirGrupoTrabalho(sessao, { codEstrutura: id, grupoTrabalho: valor }),
    esperado: no => !!no && no.grupoTrabalho, sucesso: 'Grupo de trabalho salvo.', falha: 'salvar o grupo de trabalho'
  },
  operadores: {
    rotulo: 'Salvando a opção de distribuição', escrever: (sessao, id, valor) => definirOperadoresDistribuicao(sessao, { codEstrutura: id, habDistribuicao: valor }),
    esperado: no => !!no && no.habDistribuicao, sucesso: 'Opção de distribuição salva.', falha: 'salvar a opção de distribuição'
  }
};

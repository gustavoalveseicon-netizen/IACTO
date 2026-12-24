// NOVIDADES & AVISOS · versões publicadas, da mais nova para a mais antiga (a primeira é a do aviso na Home).
// ATENÇÃO: o conteúdo abaixo é o ilustrativo do documento "Home" (protótipo). Troque pelo histórico real antes de publicar.
// `publicadoEm` fica em AAAA-MM-DD e é mostrado como DD/MM/AAAA.
export const VERSOES = [
  {
    versao: '1.22',
    titulo: 'Ísis no centro da Home',
    publicadoEm: '2026-12-23',
    resumo: 'A Home ganhou um chat da Ísis no centro, entre as boas-vindas e os painéis.',
    itens: [
      'Pergunte onde fica uma tela e abra direto pelo chat.',
      'Conecte sua conta à Ísis para perguntas avançadas.',
      'Toda a Home cabe em uma tela, sem rolagem, em computadores.',
    ],
  },
  {
    versao: '1.21',
    titulo: 'Acesso rápido aos módulos',
    publicadoEm: '2026-12-10',
    resumo: 'A Home apresenta atalhos para que você encontre as ferramentas usadas na rotina com mais facilidade.',
    itens: [
      'Consulte os principais módulos diretamente na Home.',
      'Acesse seus favoritos em um só lugar.',
      'Veja apenas os módulos disponíveis para o seu perfil.',
    ],
    ilustrativo: true,
  },
  {
    versao: '1.20',
    titulo: 'Módulos por categoria',
    publicadoEm: '2026-12-01',
    resumo: 'As ferramentas são agrupadas por tipo de atividade para facilitar a navegação no Hub.',
    itens: [
      'Explore categorias como Solicitações e Monitoração.',
      'Encontre cada módulo junto das ferramentas relacionadas.',
      'A disponibilidade respeita as permissões do usuário.',
    ],
    ilustrativo: true,
  },
];

export const formatarData = (iso) => iso.split('-').reverse().join('/');

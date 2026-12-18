# Temas e visuais

Pasta que reúne a **base** do modo escuro: botão, preferência salva, paleta de cores, menu lateral, barra superior, Home e janelas.
O visual escuro de **cada aba** fica na pasta da própria aba, em `tema-escuro/` (veja o mapa abaixo). O modo escuro vale em **todas** as telas.

## Base (esta pasta)

| Arquivo | O que é |
| --- | --- |
| `TemaProvider.jsx` | Guarda o visual escolhido neste navegador (`localStorage`, chave `iacto.visual`). Expõe `useTema()` com `tema`, `visual`, `alternar`, `definirVisual` e `erroVisual`. Sem escolha válida, todas as contas começam no Básico; uma seleção salva é preservada. A chave antiga `iacto.tema` não define mais o visual inicial. Falhas de gravação são registradas e informadas na configuração da conta. |
| `visuais.js` | Visuais Claro moderno, Escuro moderno, Básico e Escuro clássico; resolução da preferência inicial com Básico como padrão. |
| `estilos/basico.css` | Layout original claro e Escuro clássico: logo e cartão de ajuda na lateral, cabeçalho sobre o conteúdo e fundos simples. Importado por `src/main.jsx`, com regras restritas a `.app--basico`; a paleta escura depende também de `data-tema="escuro"`. |
| `BotaoTema.jsx` | O botão do tema na barra superior: só um ícone pequeno e discreto (lua no claro, sol no escuro). |
| `imagens/onda-menu.svg` | A onda azul do rodapé do menu lateral no modo escuro. |
| `paginasComTema.js` | Define onde o modo escuro vale (hoje em todas as telas) e qual tema é aplicado em cada tela. Uma tela que ainda não esteja pronta pode ser listada em `PAGINAS_SEM_TEMA_ESCURO`. |
| `estilos/tema-escuro.css` | **Entrada dos estilos**: importa a base e a pasta `tema-escuro/` de cada aba. |
| `estilos/botao.css` | Visual do botão do tema (pequeno, nos dois modos). |
| `estilos/variaveis.css` | **Paleta de cores** do modo escuro. Para mudar um tom, altere só aqui. |
| `estilos/estrutura.css` | Menu lateral, barra superior, fundo compartilhado e botões de ícone do Escuro moderno. |
| `estilos/home.css` | Conteúdo da Home: boas-vindas, módulos, painéis e rodapé. |
| `estilos/dialogos.css` | Janelas: favoritos e avisos das abas laterais "!" e "?". |
| `estilos/paginas-gerais.css` | Telas sem aba própria, como "Serviço em desenvolvimento". |
| `estilos/novidades.css` | Aviso de versão e popup "Novidades e atualizações" (o código fica em `src/features/home/novidades/`). |

## Onde está o escuro de cada aba

| Aba / tela | Pasta |
| --- | --- |
| Cartões de todas as categorias (cabeçalho, módulos, aviso) | `src/features/Modulos/components/tema-escuro/` |
| Solicitações | `src/features/Modulos/solicitacoes/tema-escuro/` |
| Qualidade & Configuração | `src/features/Modulos/qualidade-configuracao/tema-escuro/` |
| Monitoração & Saúde do Ambiente | `src/features/Modulos/monitoracao-saude-ambiente/tema-escuro/` |
| ↳ Acompanhamento de OSs (e base `aos-*` das telas com login ACTO) | `src/features/Modulos/monitoracao-saude-ambiente/acompanhamento-os/tema-escuro/` |
| Automação & Documentos | `src/features/Modulos/automacao-documentos/tema-escuro/` |
| ↳ Automação e Verificação de OS duplicada | `src/features/Modulos/automacao-documentos/automacao/tema-escuro/` |
| ↳ Inteligência Organizacional | `src/features/Modulos/automacao-documentos/inteligencia-organizacional/tema-escuro/` |
| ↳ Verificação de Cadastro | `src/features/Modulos/automacao-documentos/verificacao-cadastro/tema-escuro/` |
| Organização de Tarefas | `src/features/organizacao-tarefas/tema-escuro/` |
| Administração (todas as seções) | `src/features/administracao/tema-escuro/` |
| Configuração da conta (clique no nome) | `src/features/conta/tema-escuro/` |

Cada uma dessas pastas tem um `README.md` explicando seus arquivos.

## Como funciona

1. `src/main.jsx` envolve o app com `TemaProvider` e importa `estilos/tema-escuro.css`.
2. `src/app/App.jsx` calcula o tema da tela atual com `temaAplicadoNaPagina(tema, pagina)` e o coloca em `data-tema` no elemento `.app`.
3. Toda regra escura começa com `.app[data-tema="escuro"]`, então o modo claro nunca é alterado.
4. O botão aparece na barra superior nos visuais modernos (exceto nas telas listadas em `PAGINAS_SEM_TEMA_ESCURO`) e alterna Claro moderno/Escuro moderno.
5. Em **Configuração da conta → Defina seu visual**, estão os dois modernos, o **Básico** e o **Escuro clássico**. A seleção aplica imediatamente o tema e o layout e permanece após recarregar. O Básico usa a paleta clara e o Escuro clássico usa a escura no layout original; a troca de visual é feita nesta configuração.

## Como criar o escuro de uma tela nova

1. Crie `<pasta da tela>/tema-escuro/escuro.css` com as regras escuras (use as variáveis `--t-...`) e um `README.md`.
2. Importe o arquivo em `estilos/tema-escuro.css` (seção "cada aba").
3. Confira a tela nos dois modos.

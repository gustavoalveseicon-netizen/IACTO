# Autenticação (login de teste)

Pasta que reúne **tudo** da tela de login e da identidade de quem está usando o IACTO. É um login **de teste**: senhas fixas no código e sem servidor (não é segurança real).

## Onde está cada coisa

| Arquivo | O que é |
| --- | --- |
| `usuariosTeste.js` | **Os usuários de teste** (Gustavo Barreto, Isis Almeida e Douglas) e `localizarUsuario`, que acha um deles por nome, e-mail ou usuário. Para incluir mais um usuário, acrescente uma linha aqui; o campo opcional `abas` limita as abas do menu (sem ele, vê todas). Todas as contas começam no visual Básico, salvo quando há uma escolha explícita de visual salva no navegador. Também guarda as **senhas de teste** (`SENHAS_TESTE`): Gustavo e Isis usam `4321`; quem não está na lista (Douglas) entra sem senha. |
| `acessoAbas.js` | **Quais abas cada usuário vê.** `abasDoUsuario(usuario)` filtra o menu lateral e `podeAbrir(usuario, aba)` bloqueia a navegação (também nos atalhos da Home). Hoje o Douglas só vê **Home** e **Automação & Documentos**. |
| `AutenticacaoProvider.jsx` | Guarda quem entrou e expõe `useAutenticacao()` → `{ usuario, entrar(id), sair() }`. A sessão fica em `sessionStorage` (chave `iacto.sessao`, só o id), por **aba**: fechar a aba encerra a sessão e duas abas podem ter usuários diferentes. |
| `TelaLogin.jsx` | A tela cheia de entrada: escolha do usuário, campo de senha (só para quem tem senha) e botão **Entrar**. |
| `login.css` | Visual da tela de login. |

## Como funciona

1. `src/main.jsx` envolve o app com `AutenticacaoProvider`.
2. `src/app/App.jsx` mostra `TelaLogin` enquanto não houver usuário; depois, o menu, a barra superior e as telas.
3. A barra superior mostra o nome do usuário; **Sair** volta ao login e à Home.
4. Organização de Tarefas usa o usuário logado como autor das ações; os dois usuários de teste compartilham quadros (os dados ficam no `localStorage` do navegador).

## Como ligar o login real no futuro

Substitua `TelaLogin`/`entrar` pela autenticação do IACTO e mantenha o formato do usuário `{ id, nome, usuario, email, papel }`; o restante do app só lê `useAutenticacao().usuario`.

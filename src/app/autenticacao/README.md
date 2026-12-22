# Autenticação (login de teste)

Pasta que reúne **tudo** da tela de login e da identidade de quem está usando o IACTO. É um login **de teste**: senhas fixas no código e sem servidor (não é segurança real).

## Onde está cada coisa

| Arquivo | O que é |
| --- | --- |
| `usuariosTeste.js` | **Os usuários de teste** (Gustavo Barreto, Isis Almeida, Douglas e Matheus Arsenes) e `localizarUsuario`, que acha um deles por nome, e-mail ou usuário. `abas` limita o menu e `modulos` restringe telas de módulos. Matheus é um perfil local sem senha, limitado à Auditoria. As credenciais desta lista são fictícias e não criam contas reais. |
| `acessoAbas.js` | **Quais abas e módulos cada usuário pode abrir.** `abasDoUsuario(usuario)` filtra o menu e `podeAbrir(usuario, aba)` bloqueia a navegação, incluindo telas internas de módulos. |
| `AutenticacaoProvider.jsx` | Guarda quem entrou e expõe `useAutenticacao()` → `{ usuario, entrar(id), sair() }`. A sessão fica em `sessionStorage` (chave `iacto.sessao`, só o id), por **aba**: fechar a aba encerra a sessão e duas abas podem ter usuários diferentes. |
| `TelaLogin.jsx` | Alterna entre a tela inicial e o login manual. |
| `entrada/` | Tela inicial, estilos e botões Microsoft, login manual e suporte. |
| `manual/` | Formulário de usuários de teste e seus estilos. |
| `atualizacao/` | Tela informativa exibida quando o administrador ativa o aviso de atualização no servidor local. O botão permite continuar ao login; não há bloqueio de acesso. |

## Como funciona

1. `src/main.jsx` envolve o app com `AutenticacaoProvider`.
2. `src/app/App.jsx` mostra `TelaLogin` enquanto não houver usuário; depois, o menu, a barra superior e as telas.
3. Na tela inicial, **Login** abre o formulário de usuários de teste. **Entrar com a Microsoft** apenas informa que está em desenvolvimento; **Suporte** é visual e está desabilitado. Nenhum deles inicia autenticação ou atendimento.
4. A barra superior mostra o nome do usuário; **Sair** volta ao login e à Home.
5. Organização de Tarefas usa o usuário logado como autor das ações; os usuários de teste compartilham quadros (os dados ficam no `localStorage` do navegador).

## Como ligar o login real no futuro

Substitua `TelaLogin`/`entrar` pela autenticação do IACTO e mantenha o formato do usuário `{ id, nome, usuario, email, papel }`; o restante do app só lê `useAutenticacao().usuario`.

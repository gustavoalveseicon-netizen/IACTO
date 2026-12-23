// Implantação IA · integração com o IACTO-REACT
// O módulo roda num quadro (iframe) dentro do IACTO-REACT; estas funções ligam os dois.

// Volta para a tela do IACTO-REACT que abriu o módulo.
function voltarAoIacto() {
  if (window.parent !== window) window.parent.postMessage({ tipo: 'implantacao-ia:voltar' }, location.origin);
  else location.href = '../../';
}

// Limpa só as chaves deste módulo: o armazenamento da aba é compartilhado com o IACTO-REACT.
function limparSessaoModulo() {
  Object.keys(sessionStorage)
    .filter((chave) => /^(acto_|envSessions$|siga\.)/.test(chave))
    .forEach((chave) => sessionStorage.removeItem(chave));
}

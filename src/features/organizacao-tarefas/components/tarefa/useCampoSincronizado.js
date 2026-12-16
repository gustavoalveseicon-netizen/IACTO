import { useState } from 'react';

// Valor local de um campo que acompanha o dado salvo: se o dado muda (outra aba, outra ação) e o usuário
// não estava editando, o campo se atualiza. Devolve [valor, definirValor].
export default function useCampoSincronizado(remoto) {
  const [valor, setValor] = useState(remoto);
  const [visto, setVisto] = useState(remoto);
  if (remoto !== visto) {
    setVisto(remoto);
    if (valor === visto) setValor(remoto);
  }
  return [valor, setValor];
}

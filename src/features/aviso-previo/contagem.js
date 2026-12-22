import { useEffect, useState } from 'react';

export function useContagem(estado) {
  const [agora, setAgora] = useState(Date.now());
  useEffect(() => {
    setAgora(Date.now());
    const id = setInterval(() => setAgora(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);
  const aviso = estado?.aviso;
  let ms = 0;
  if (aviso?.status === 'pausada') ms = aviso.restanteMs;
  // Usa o tempo restante informado pelo servidor e o tempo transcorrido desde a resposta.
  if (aviso?.status === 'ativa') ms = aviso.prazo - estado.servidorEm - Math.max(0, agora - estado.recebidoEm);
  const total = Math.max(0, Math.ceil(ms / 1000));
  const digitos = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60]
    .map(numero => String(numero).padStart(2, '0'));
  return { ms, digitos, texto: total >= 3600 ? digitos.join(':') : digitos.slice(1).join(':') };
}

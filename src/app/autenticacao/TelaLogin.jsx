import { useState } from 'react';
import EntradaLogin from './entrada/EntradaLogin.jsx';
import LoginManual from './manual/LoginManual.jsx';

export default function TelaLogin() {
  const [manual, setManual] = useState(false);
  return manual ? <LoginManual voltar={() => setManual(false)} /> : <EntradaLogin abrirManual={() => setManual(true)} />;
}

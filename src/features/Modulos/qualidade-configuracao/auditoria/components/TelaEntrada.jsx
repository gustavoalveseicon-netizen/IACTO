import { useState } from 'react';
import { ArrowRight, ClipboardCheck, Eye, EyeOff, LockKeyhole } from 'lucide-react';
import { ambientes } from '../../../monitoracao-saude-ambiente/acompanhamento-os/services/acompanhamentoService.js';
import { Campo } from './blocos.jsx';

// Tela de entrada da Auditoria (visual): usuário, senha e ambiente ACTO. "Entrar" só abre o módulo; nenhuma conta é consultada.
export default function TelaEntrada({ aoEntrar }) {
  const [mostrar, setMostrar] = useState(false);

  return (
    <div className="aud-entrada">
      <form className="aud-entrada-cartao" onSubmit={(evento) => { evento.preventDefault(); aoEntrar(); }}>
        <span className="aud-entrada-icone" aria-hidden="true"><ClipboardCheck size={30} /></span>
        <h2>Auditoria</h2>
        <p>Acesse com sua conta ACTO para auditar a configuração dos serviços.</p>
        <Campo rotulo="Usuário"><input autoComplete="off" placeholder="seu.usuario" /></Campo>
        <Campo rotulo="Senha">
          <span className="aud-senha">
            <input type={mostrar ? 'text' : 'password'} autoComplete="off" placeholder="Digite a senha" />
            <button type="button" className="aud-icone-botao" onClick={() => setMostrar(!mostrar)} aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}>{mostrar ? <EyeOff size={17} /> : <Eye size={17} />}</button>
          </span>
        </Campo>
        <Campo rotulo="Ambiente">
          <select defaultValue={ambientes[0].key}>{ambientes.map((item) => <option key={item.key} value={item.key}>{item.label}</option>)}</select>
        </Campo>
        <button type="submit" className="aud-btn aud-btn--primario aud-btn--largo">Entrar <ArrowRight size={17} /></button>
        <small className="aud-entrada-nota"><LockKeyhole size={13} aria-hidden="true" /> Tela ilustrativa: a conta não é verificada.</small>
      </form>
    </div>
  );
}

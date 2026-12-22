import { useState } from 'react';
import { AlertTriangle, Clock3, Eye, EyeOff, KeyRound, Mail, Plus, Radar, Settings, ShieldCheck, Trash2, FlaskConical } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import { BotaoDev } from '../../components/AvisoDev.jsx';
import { Campo, Selo } from '../../components/blocos.jsx';
import './estilos.css';

const HORARIOS_EXEMPLO = ['08:00', '18:00'];

// Janela "Configuração" (engrenagem): e-mail de alerta, horários, serviços monitorados e credenciais da varredura.
// Só os campos e o mostrar/ocultar senha funcionam; salvar/testar/remover mostram o aviso de serviço em desenvolvimento.
export default function ConfiguracaoAuditoria({ aoFechar }) {
  const [email, setEmail] = useState('');
  const [usuario, setUsuario] = useState('');
  const [senha, setSenha] = useState('');
  const [verSenha, setVerSenha] = useState(false);

  return (
    <DialogoAud
      titulo="Configuração" subtitulo="Alertas, horários e credenciais da auditoria automática." icone={Settings} largura="lg" aoFechar={aoFechar}
      rodape={(
        <>
          <button type="button" className="aud-btn" onClick={aoFechar}>Fechar</button>
          <BotaoDev acao="Salvar configuração" className="aud-btn aud-btn--primario">Salvar</BotaoDev>
        </>
      )}
    >
      <div className="aud-cfg">
        <section className="aud-cfg-bloco aud-cfg-bloco--azul">
          <header className="aud-cfg-cabeca">
            <span className="aud-cfg-icone"><Mail size={18} /></span>
            <div><h3>E-mail de alerta</h3><p>Um e-mail por varredura, com as diferenças e os campos em branco.</p></div>
          </header>
          <Campo rotulo="Enviar alertas para">
            <input type="email" placeholder="nome@orgao.gov.br" value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="off" />
          </Campo>
        </section>

        <div className="aud-cfg-duplo">
          <section className="aud-cfg-bloco aud-cfg-bloco--roxo">
            <header className="aud-cfg-cabeca">
              <span className="aud-cfg-icone"><Clock3 size={18} /></span>
              <div><h3>Horários</h3><p>Varredura 2× ao dia.</p></div>
            </header>
            <div className="aud-cfg-chips">
              {HORARIOS_EXEMPLO.map((hora) => <span key={hora} className="aud-cfg-chip"><Clock3 size={13} /> {hora}</span>)}
              <BotaoDev acao="Adicionar horário" className="aud-cfg-chip aud-cfg-chip--novo"><Plus size={13} /> Horário</BotaoDev>
            </div>
          </section>

          <section className="aud-cfg-bloco aud-cfg-bloco--verde">
            <header className="aud-cfg-cabeca">
              <span className="aud-cfg-icone"><Radar size={18} /></span>
              <div><h3>Serviços monitorados</h3><p>Varridos a cada horário.</p></div>
            </header>
            <div className="aud-cfg-contador"><strong>0</strong><span>serviços eleitos</span></div>
          </section>
        </div>

        <section className="aud-cfg-bloco aud-cfg-bloco--laranja">
          <header className="aud-cfg-cabeca">
            <span className="aud-cfg-icone"><KeyRound size={18} /></span>
            <div>
              <h3>Credenciais da varredura <Selo tom="aviso">Não cadastrada</Selo></h3>
              <p>Usuário que a auditoria usa nos horários configurados, quando ninguém está logado. Fica guardado só no servidor e precisa enxergar os clientes dos serviços monitorados.</p>
            </div>
          </header>
          <div className="aud-cfg-nota">
            <AlertTriangle size={16} aria-hidden="true" />
            <p><strong>É a credencial do ambiente em que você está</strong> — cada ambiente tem o seu login, então a conta do ACTO padrão não serve para Manaus nem para Ribeirão das Neves.</p>
          </div>
          <div className="aud-cfg-campos">
            <Campo rotulo="Usuário">
              <input type="text" placeholder="usuário do ambiente" value={usuario} onChange={(e) => setUsuario(e.target.value)} autoComplete="off" />
            </Campo>
            <Campo rotulo="Senha">
              <span className="aud-senha">
                <input type={verSenha ? 'text' : 'password'} placeholder="••••••••" value={senha} onChange={(e) => setSenha(e.target.value)} autoComplete="new-password" />
                <button type="button" className="aud-icone-botao" aria-label={verSenha ? 'Ocultar senha' : 'Mostrar senha'} onClick={() => setVerSenha((v) => !v)}>{verSenha ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </span>
            </Campo>
          </div>
          <div className="aud-cfg-botoes">
            <BotaoDev acao="Salvar e testar credenciais" className="aud-btn aud-btn--primario"><ShieldCheck size={15} /> Salvar e testar</BotaoDev>
            <BotaoDev acao="Testar credenciais" className="aud-btn"><FlaskConical size={15} /> Testar</BotaoDev>
            <BotaoDev acao="Remover credenciais" className="aud-btn aud-btn--perigo"><Trash2 size={15} /> Remover</BotaoDev>
          </div>
        </section>
      </div>
    </DialogoAud>
  );
}

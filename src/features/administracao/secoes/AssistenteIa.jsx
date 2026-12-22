import { useState } from 'react';
import { Bot, CheckCircle2, Check, Eye, EyeOff, Github, KeyRound, MessageSquareText, RefreshCw, Save, ShieldCheck, Sparkles, Wand2 } from 'lucide-react';
import { AvisoVisual, Campo, Painel, Selo } from '../components/Blocos.jsx';
import { PROVEDORES, USOS_IA } from '../dados/inteligencia.js';
import '../styles/inteligencia.css';

const ICONES_USO = [MessageSquareText, Sparkles, Wand2];

// Seção "Assistente de IA": provedor, chave, modelo e status da IA compartilhada. Dados de exemplo.
export default function AssistenteIa() {
  const [provedorId, setProvedorId] = useState('gemini');
  const [mostrarChave, setMostrarChave] = useState(false);
  const [chave, setChave] = useState('AIzaSyD-exemplo-0000000000000000');
  const provedor = PROVEDORES.find((item) => item.id === provedorId);
  const [modelo, setModelo] = useState(provedor.modelos[0]);
  const ehCopilot = provedorId === 'copilot';

  const escolher = (item) => {
    setProvedorId(item.id);
    setModelo(item.modelos[0]);
  };

  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--2-1 adm-ia-grade">
        <Painel titulo="Configuração do Assistente de IA" descricao="Escolha quem responde e informe como se conectar." icone={Bot}>
          <div className="adm-formulario">
            <div className="adm-ia-bloco">
              <span className="adm-ia-rotulo">Provedor</span>
              <div className="adm-provedores" role="radiogroup" aria-label="Provedor de IA">
                {PROVEDORES.map((item) => {
                  const ativo = item.id === provedorId;
                  return (
                    <button key={item.id} type="button" role="radio" aria-checked={ativo} className={`adm-provedor${ativo ? ' adm-provedor--ativo' : ''}`} style={{ '--prov': item.cor }} onClick={() => escolher(item)}>
                      <span className="adm-provedor-marca" aria-hidden="true">{item.sigla}</span>
                      <span className="adm-provedor-texto"><strong>{item.nome}</strong><small>{item.detalhe}</small></span>
                      <span className="adm-provedor-check" aria-hidden="true">{ativo && <Check size={13} strokeWidth={3} />}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {ehCopilot && (
              <div className="adm-ia-github">
                <span className="adm-ia-github-icone" aria-hidden="true"><Github size={22} /></span>
                <div>
                  <strong>Conectar com a sua conta do GitHub</strong>
                  <p>Autorize pelo GitHub (código de dispositivo) e o token certo é salvo automaticamente.</p>
                </div>
                <button type="button" className="adm-btn adm-btn--primario"><Github size={15} />Conectar via GitHub (recomendado)</button>
              </div>
            )}

            <Campo rotulo="Chave da API" dica={ehCopilot ? 'Opcional: use apenas se preferir colar um token manualmente.' : 'A chave fica guardada no servidor e nunca volta para o navegador.'}>
              <div className="adm-chave">
                <KeyRound size={16} aria-hidden="true" />
                <input type={mostrarChave ? 'text' : 'password'} value={chave} onChange={(evento) => setChave(evento.target.value)} placeholder="Cole aqui a chave da API" autoComplete="off" />
                <button type="button" className="adm-chave-olho" aria-label={mostrarChave ? 'Ocultar chave' : 'Mostrar chave'} aria-pressed={mostrarChave} onClick={() => setMostrarChave(!mostrarChave)}>
                  {mostrarChave ? <EyeOff size={17} /> : <Eye size={17} />}
                </button>
              </div>
            </Campo>

            <div className="adm-ia-modelo">
              <Campo rotulo="Modelo" dica="A lista muda conforme o provedor escolhido.">
                <select value={modelo} onChange={(evento) => setModelo(evento.target.value)}>
                  {provedor.modelos.map((nome) => <option key={nome} value={nome}>{nome}</option>)}
                </select>
              </Campo>
              <button type="button" className="adm-btn"><RefreshCw size={14} />Recarregar</button>
            </div>

            <div className="adm-ia-rodape">
              <span><ShieldCheck size={14} aria-hidden="true" />Só administradores veem esta tela.</span>
              <button type="button" className="adm-btn adm-btn--primario"><Save size={15} />Salvar configuração</button>
            </div>
          </div>
        </Painel>

        <div className="adm-ia-lateral">
          <section className="adm-ia-status" aria-label="Situação da IA">
            <span className="adm-ia-status-icone" aria-hidden="true"><CheckCircle2 size={26} /></span>
            <div>
              <div className="adm-ia-status-selos"><Selo tom="ok">IA configurada</Selo><Selo tom="info">Conectado</Selo></div>
              <h3>{provedor.nome}</h3>
              <p>Modelo em uso: <code>{modelo}</code></p>
            </div>
            <dl className="adm-ia-fatos">
              <div><dt>Último teste</dt><dd>hoje, 08:12</dd></div>
              <div><dt>Resposta média</dt><dd>1,8 s</dd></div>
            </dl>
          </section>

          <Painel titulo="Para que serve a IA" descricao="Uma configuração, vários recursos." icone={Sparkles}>
            <ul className="adm-ia-usos">
              {USOS_IA.map((uso, indice) => {
                const Icone = ICONES_USO[indice];
                return (
                  <li key={uso.titulo}>
                    <span aria-hidden="true"><Icone size={16} /></span>
                    <div><strong>{uso.titulo}</strong><p>{uso.texto}</p></div>
                  </li>
                );
              })}
            </ul>
            <p className="adm-ia-nota">Quem usa o IACTO não vê nem digita chave: a IA compartilhada é definida só aqui.</p>
          </Painel>
        </div>
      </div>
      <AvisoVisual />
    </div>
  );
}

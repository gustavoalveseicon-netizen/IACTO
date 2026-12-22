import { useState } from 'react';
import { Building2, CheckCircle2, Database, Eye, EyeOff, KeyRound, Landmark, RefreshCw, SearchCheck, Server, ShieldCheck, TriangleAlert, UserRound } from 'lucide-react';
import { AvisoVisual, Campo, Painel, Selo } from '../components/blocos.jsx';
import { AMBIENTES_ACTO } from '../dados/operacao.js';
import '../styles/operacao.css';

const ESTADO_SELO = { ok: { tom: 'ok', rotulo: 'Conectado' }, aviso: { tom: 'aviso', rotulo: 'Atenção' } };
const ICONES = { padrao: Server, manaus: Landmark, ribeirao: Landmark, crea: Building2, interno: Database };
const MAIOR_CARGA = Math.max(...AMBIENTES_ACTO.map((ambiente) => ambiente.estruturas));

// Seção "Conexão com o ACTO": ambientes, conta de serviço e carga diária das estruturas. Só visual.
export default function ConexaoActo() {
  const [selecionado, setSelecionado] = useState(AMBIENTES_ACTO[0].id);
  const [mostrar, setMostrar] = useState(false);
  const [clientes, setClientes] = useState('todos');
  const [escolhidos, setEscolhidos] = useState(['manaus', 'crea']);
  const ambiente = AMBIENTES_ACTO.find((item) => item.id === selecionado);
  const alternar = (id) => setEscolhidos((atuais) => (atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id]));

  return (
    <div className="adm-secao">
      <Painel titulo="Ambientes do ACTO" descricao="Escolha um ambiente para ver ou trocar o login da conta de serviço." icone={Server} acao={<Selo tom="ok"><CheckCircle2 size={12} /> 4 de 5 conectados</Selo>}>
        <div className="adm-ambientes">
          {AMBIENTES_ACTO.map((item) => {
            const Icone = ICONES[item.id];
            const estado = ESTADO_SELO[item.estado];
            return (
              <button key={item.id} type="button" className={`adm-ambiente adm-ambiente--${item.estado}${item.id === selecionado ? ' adm-ambiente--ativo' : ''}`} aria-pressed={item.id === selecionado} onClick={() => setSelecionado(item.id)}>
                <span className="adm-ambiente-icone" aria-hidden="true"><Icone size={20} /></span>
                <strong>{item.nome}</strong>
                <small>{item.endereco}</small>
                <span className="adm-ambiente-rodape">
                  <Selo tom={estado.tom}>{estado.rotulo}</Selo>
                  <span>Último login: {item.ultimoLogin}</span>
                </span>
              </button>
            );
          })}
        </div>
      </Painel>

      <div className="adm-grade adm-grade--2">
        <Painel titulo="Conta de serviço" descricao="Usada para consultar o ACTO em nome do IACTO." icone={ShieldCheck}>
          <div className="adm-formulario">
            <Campo rotulo="Ambiente">
              <select value={selecionado} onChange={(evento) => setSelecionado(evento.target.value)}>
                {AMBIENTES_ACTO.map((item) => <option key={item.id} value={item.id}>{item.nome}</option>)}
              </select>
            </Campo>
            <Campo rotulo="Login da conta de serviço">
              <input type="text" key={`login-${selecionado}`} defaultValue={`svc.iacto@${ambiente.endereco.split('.').slice(-3).join('.')}`} autoComplete="off" />
            </Campo>
            <Campo rotulo="Senha da conta de serviço" dica="A senha salva nunca é exibida; preencha só para trocá-la.">
              <div className="adm-senha-linha">
                <input type={mostrar ? 'text' : 'password'} placeholder="••••••••••" autoComplete="new-password" />
                <button type="button" className="adm-btn adm-btn--icone" onClick={() => setMostrar(!mostrar)} aria-label={mostrar ? 'Ocultar senha' : 'Mostrar senha'}>{mostrar ? <EyeOff size={16} /> : <Eye size={16} />}</button>
              </div>
            </Campo>
            <div className="adm-formulario-acoes">
              <Selo tom={ESTADO_SELO[ambiente.estado].tom}>{ESTADO_SELO[ambiente.estado].rotulo}</Selo>
              <button type="button" className="adm-btn"><KeyRound size={15} /> Testar conexão</button>
              <button type="button" className="adm-btn adm-btn--primario"><UserRound size={15} /> Salvar conta</button>
            </div>
          </div>
        </Painel>

        <Painel titulo="Carga das Estruturas Organizacionais" descricao="Atualização automática das estruturas, todos os dias." icone={Database}>
          <div className="adm-formulario">
            <Campo rotulo="Horário diário da carga" dica="Horário de Brasília.">
              <input type="time" defaultValue="03:00" />
            </Campo>
            <div className="adm-campo">
              <span>Clientes atendidos</span>
              <div className="adm-filtros adm-filtros--cheio" role="group" aria-label="Clientes atendidos">
                {[['todos', 'Todos os clientes'], ['especificos', 'Selecionar clientes específicos']].map(([id, rotulo]) => (
                  <button key={id} type="button" className={`adm-filtro${clientes === id ? ' adm-filtro--ativo' : ''}`} aria-pressed={clientes === id} onClick={() => setClientes(id)}>{rotulo}</button>
                ))}
              </div>
            </div>
            {clientes === 'especificos' && (
              <div className="adm-chips adm-chips--escolha">
                {AMBIENTES_ACTO.map((item) => (
                  <button key={item.id} type="button" className={`adm-chip-escolha${escolhidos.includes(item.id) ? ' adm-chip-escolha--ativo' : ''}`} aria-pressed={escolhidos.includes(item.id)} onClick={() => alternar(item.id)}>{item.nome}</button>
                ))}
              </div>
            )}
            <div className="adm-formulario-acoes">
              <button type="button" className="adm-btn"><SearchCheck size={15} /> Verificar ambientes e clientes</button>
              <button type="button" className="adm-btn"><RefreshCw size={15} /> Atualizar estado das cargas</button>
            </div>
          </div>
        </Painel>
      </div>

      <Painel titulo="Estado da última carga" descricao="Resultado por ambiente na carga mais recente." icone={RefreshCw} acao={<Selo tom="aviso"><TriangleAlert size={12} /> 1 com atenção</Selo>}>
        <ul className="adm-cargas">
          {AMBIENTES_ACTO.map((item) => (
            <li key={item.id}>
              <div className="adm-carga-nome"><strong>{item.nome}</strong><small>{item.carga.horario} · {item.carga.duracao}</small></div>
              <div className="adm-carga-barra" role="img" aria-label={`${item.estruturas} estruturas`}><span className={`adm-carga-barra--${item.carga.estado}`} style={{ width: `${Math.round((item.estruturas / MAIOR_CARGA) * 100)}%` }} /></div>
              <span className="adm-carga-total"><strong>{item.estruturas.toLocaleString('pt-BR')}</strong> estruturas</span>
              <Selo tom={item.carga.estado}>{item.carga.estado === 'ok' ? 'Concluída' : 'Com avisos'}</Selo>
            </li>
          ))}
        </ul>
      </Painel>
      <AvisoVisual />
    </div>
  );
}

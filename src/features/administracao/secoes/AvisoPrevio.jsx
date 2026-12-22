import { useEffect, useState } from 'react';
import { AlertTriangle, BellRing, CirclePause, CirclePlay, Clock3, Link2, Plus, Save, Send, X } from 'lucide-react';
import { useAutenticacao } from '../../../app/autenticacao/AutenticacaoProvider.jsx';
import { registrarRecebimento, requisitarAviso } from '../../aviso-previo/api.js';
import { useContagem } from '../../aviso-previo/contagem.js';
import { Campo, Painel, Selo } from '../components/blocos.jsx';
import '../styles/operacao.css';

const ROTULOS = { ativa: 'Contagem ativa', pausada: 'Contagem pausada', cancelada: 'Aviso cancelado', encerrada: 'Prazo encerrado' };
const UNIDADES = ['horas', 'minutos', 'segundos'];

export default function AvisoPrevio() {
  const { usuario } = useAutenticacao();
  const [senha, setSenha] = useState(''), [token, setToken] = useState('');
  const [estado, setEstado] = useState(null), [ocupado, setOcupado] = useState(false);
  const [erro, setErro] = useState(''), [falhaConexao, setFalhaConexao] = useState(false);
  const [texto, setTexto] = useState(''), [url, setUrl] = useState('');
  const [revisaoEdicao, setRevisaoEdicao] = useState(null), [minutos, setMinutos] = useState('10');
  const { digitos } = useContagem(estado);
  const aviso = estado?.aviso;
  const ativa = aviso?.status === 'ativa', pausada = aviso?.status === 'pausada';

  function aplicar(dados) {
    const recebido = registrarRecebimento(dados);
    // Uma consulta antiga não pode substituir o resultado mais novo de uma ação.
    setEstado(anterior => anterior && anterior.instancia === recebido.instancia && anterior.revisao > recebido.revisao ? anterior : recebido);
    return recebido;
  }

  useEffect(() => {
    if (!token) return undefined;
    let executando = true, timer;
    const controller = new AbortController();
    async function consultar() {
      try {
        const dados = await requisitarAviso('admin', { token, signal: controller.signal });
        if (executando) { aplicar(dados); setFalhaConexao(false); }
      } catch (e) {
        if (executando && !controller.signal.aborted) {
          setErro(e.message);
          setFalhaConexao(true);
          if (e.status === 401) setToken('');
        }
      } finally {
        if (executando) timer = setTimeout(consultar, 10000);
      }
    }
    consultar();
    return () => { executando = false; clearTimeout(timer); controller.abort(); };
  }, [token]);

  async function autorizar(evento) {
    evento.preventDefault();
    setOcupado(true); setErro('');
    try {
      const credencial = await requisitarAviso('autenticar', { dados: { id: usuario.id, senha } });
      const dados = await requisitarAviso('admin', { token: credencial.token });
      aplicar(dados);
      setTexto(dados.contato?.texto || ''); setUrl(dados.contato?.url || '');
      setRevisaoEdicao(null); setSenha(''); setFalhaConexao(false); setToken(credencial.token);
    } catch (e) { setErro(e.message); }
    finally { setOcupado(false); }
  }

  async function executar(acao) {
    if (acao === 'iniciar' && !window.confirm('Iniciar o aviso de teste para as abas conectadas a este servidor local?')) return;
    if (acao === 'cancelar' && !window.confirm('Cancelar o aviso? Isso não cancela uma implantação externa.')) return;
    if (acao === 'ativar-manutencao' && !window.confirm('Exibir o aviso visual nas telas de login deste servidor local? O login não será bloqueado.')) return;
    if (acao === 'encerrar-manutencao' && !window.confirm('Encerrar o aviso visual nas telas de login?')) return;
    const dados = acao === 'contato' && revisaoEdicao !== null ? { ...revisaoEdicao } :
      { instancia: estado.instancia, revisao: estado.revisao };
    if (acao === 'contato') { dados.texto = texto; dados.url = url; }
    if (['estender', 'pausar', 'retomar', 'cancelar'].includes(acao)) dados.id = aviso?.id;
    if (acao === 'encerrar-manutencao') dados.idManutencao = estado.manutencao?.id;
    if (acao === 'estender') dados.minutos = Number(minutos);
    setOcupado(true); setErro('');
    try {
      const resposta = await requisitarAviso(acao, { token, dados });
      aplicar(resposta);
      if (acao === 'contato') {
        setTexto(resposta.contato.texto); setUrl(resposta.contato.url); setRevisaoEdicao(null);
      }
      setFalhaConexao(false);
    } catch (e) {
      setErro(e.message);
      if (e.status === 401) setToken('');
      if (e.status === 409) {
        try {
          const atual = await requisitarAviso('admin', { token });
          aplicar(atual);
          if (acao === 'contato') setRevisaoEdicao({ instancia: atual.instancia, revisao: atual.revisao });
        } catch (atualizacao) {
          setErro(`${e.message} Não foi possível atualizar o estado: ${atualizacao.message}`);
          setFalhaConexao(true);
        }
      }
      if (!e.status) setFalhaConexao(true);
    } finally { setOcupado(false); }
  }

  function editarContato(alterar, valor) {
    // Conservar a revisão inicial permite detectar alterações concorrentes durante a edição.
    if (revisaoEdicao === null) setRevisaoEdicao({ instancia: estado.instancia, revisao: estado.revisao });
    alterar(valor);
  }

  const disponivel = Boolean(token && estado && !ocupado && !falhaConexao);
  const rotulo = !token ? 'Não autorizado' : ROTULOS[aviso?.status] || 'Sem contagem';
  return <div className="adm-secao">
    <Painel titulo="Aviso prévio de atualização" descricao="Comunique uma atualização sem interromper o trabalho dos usuários." icone={BellRing}
      acao={<Selo tom={ativa ? 'ok' : pausada ? 'aviso' : 'neutro'}>{ativa && <i className="adm-pulso" />}{rotulo}</Selo>}>
      <p className="adm-aviso-nota"><AlertTriangle size={14} /> Teste local em uma única instância: aviso, contato e autorização existem apenas em memória.
        Reiniciar o servidor apaga tudo. O login de teste não oferece segurança para produção; na Vercel este recurso está indisponível.</p>
      {!token && <form className="adm-formulario" onSubmit={autorizar}>
        <Campo rotulo="Senha do administrador de teste" dica="Confirme a senha do usuário atual para habilitar os controles nesta tela.">
          <input type="password" autoComplete="current-password" value={senha} onChange={e => setSenha(e.target.value)} />
        </Campo>
        <button type="submit" className="adm-btn adm-btn--primario" disabled={ocupado || !senha}>Autorizar controles de teste</button>
      </form>}
      {erro && <p className="adm-aviso-erro" role="alert">{erro}</p>}
      <div className="adm-aviso-corpo">
        <div className={`adm-contagem adm-contagem--${ativa ? 'ativa' : pausada ? 'pausada' : 'inativa'}`}>
          <span className="adm-contagem-rotulo"><Clock3 size={14} /> Tempo restante para a atualização</span>
          <div className="adm-contagem-digitos" role="timer" aria-label={`${digitos[0]} horas, ${digitos[1]} minutos e ${digitos[2]} segundos`}>
            {digitos.map((valor, indice) => <div key={UNIDADES[indice]} className="adm-contagem-bloco">
              <strong>{valor}</strong><small>{UNIDADES[indice]}</small>
            </div>)}
          </div>
          <div className="adm-contagem-marcos">
            <span>{aviso?.inicio ? `Iniciado às ${new Date(aviso.inicio).toLocaleTimeString('pt-BR')}` : 'Nenhum aviso ativo'}</span>
            <span>{ativa ? `Previsão ${new Date(aviso.prazo).toLocaleTimeString('pt-BR')}` : pausada ? 'Prazo pausado' : rotulo}</span>
          </div>
        </div>
        <div className="adm-aviso-controles">
          <Campo rotulo="Tempo adicional em minutos" dica="De 1 a 1.440 minutos por ação.">
            <input type="number" min="1" max="1440" step="1" value={minutos} onChange={e => setMinutos(e.target.value)} disabled={!disponivel} />
          </Campo>
          <div className="adm-aviso-botoes">
            <button type="button" className="adm-btn adm-btn--primario" disabled={!disponivel || ativa || pausada} onClick={() => executar('iniciar')}><Send size={15} /> Iniciar contagem de 10 minutos</button>
            <button type="button" className="adm-btn" disabled={!disponivel || !(ativa || pausada)} onClick={() => executar('estender')}><Plus size={15} /> Aumentar tempo</button>
            {pausada ? <button type="button" className="adm-btn" disabled={!disponivel} onClick={() => executar('retomar')}><CirclePlay size={15} /> Retomar</button>
              : <button type="button" className="adm-btn" disabled={!disponivel || !ativa} onClick={() => executar('pausar')}><CirclePause size={15} /> Pausar</button>}
            <button type="button" className="adm-btn adm-btn--perigo" disabled={!disponivel || !(ativa || pausada)} onClick={() => executar('cancelar')}><X size={15} /> Cancelar aviso</button>
          </div>
          <p className="adm-aviso-nota"><AlertTriangle size={14} /> O aviso não inicia nem interrompe a atualização.</p>
        </div>
      </div>
    </Painel>
    <Painel titulo="Tela de atualização no login" descricao="Ativação manual; cancelar o aviso também encerra esta tela." icone={AlertTriangle}
      acao={<Selo tom={estado?.manutencao ? 'aviso' : 'neutro'}>{estado?.manutencao ? 'Aviso visual ativo' : 'Aviso visual inativo'}</Selo>}>
      <p className="adm-aviso-nota"><AlertTriangle size={14} /> O aviso aparece nas telas de login deste servidor, mas não bloqueia o acesso nem executa uma atualização. A ativação não ocorre automaticamente ao fim da contagem; cancelar o aviso encerra a tela de login também.</p>
      <div className="adm-formulario-acoes">
        <button type="button" className={estado?.manutencao ? 'adm-btn adm-btn--perigo' : 'adm-btn adm-btn--primario'}
          disabled={!disponivel} onClick={() => executar(estado?.manutencao ? 'encerrar-manutencao' : 'ativar-manutencao')}>
          {estado?.manutencao ? 'Encerrar aviso visual no login' : 'Ativar aviso visual no login'}
        </button>
      </div>
    </Painel>
    <Painel titulo="Contato exibido no aviso" descricao="O botão abre o endereço informado; nenhuma mensagem é enviada automaticamente." icone={Link2}>
      <div className="adm-formulario">
        <Campo rotulo="Texto do botão" dica="Até 80 caracteres.">
          <input type="text" maxLength={80} value={texto} onChange={e => editarContato(setTexto, e.target.value)} disabled={!disponivel} />
        </Campo>
        <Campo rotulo="Link de destino" dica="Informe um endereço HTTPS sem credenciais.">
          <input type="url" maxLength={2048} value={url} onChange={e => editarContato(setUrl, e.target.value)} disabled={!disponivel} />
        </Campo>
        <button type="button" className="adm-btn adm-btn--primario" disabled={!disponivel} onClick={() => executar('contato')}><Save size={15} /> Salvar contato em memória</button>
      </div>
    </Painel>
  </div>;
}

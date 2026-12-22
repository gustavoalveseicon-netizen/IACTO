import { useEffect, useRef, useState } from 'react';
import { AlertTriangle, Check, Clock3, ExternalLink, Info, Laptop, RefreshCw, Rocket, Settings, X } from 'lucide-react';
import { registrarRecebimento, requisitarAviso } from './api.js';
import { useContagem } from './contagem.js';
import './aviso-global.css';

const ativo = aviso => ['ativa', 'pausada'].includes(aviso?.status);

export default function AvisoGlobal({ pagina }) {
  const [estado, setEstado] = useState(null), [modo, setModo] = useState('oculto');
  const [erro, setErro] = useState(''), [mensagem, setMensagem] = useState('');
  const anterior = useRef(null);
  const erroSilenciado = useRef(false);
  const { texto, ms } = useContagem(estado);

  useEffect(() => {
    // Consultas sucessivas mantêm as abas sincronizadas sem reiniciar a tela ou sobrepor requisições.
    let executando = true, timer;
    const controller = new AbortController();
    async function consultar() {
      try {
        const proximo = registrarRecebimento(await requisitarAviso('estado', { signal: controller.signal }));
        if (!executando) return;
        const ultimo = anterior.current;
        // Após reinício ou perda de conexão, não presumir que a atualização ocorreu.
        if (ativo(ultimo?.aviso) && ultimo.instancia !== proximo.instancia) {
          setMensagem('O servidor foi reiniciado. Confirme a situação da atualização com o responsável.');
        } else if (ativo(ultimo?.aviso) && proximo.aviso?.status === 'cancelada') {
          setMensagem('O aviso de atualização foi cancelado. Isso não cancela uma implantação externa.');
        }
        if (ativo(proximo.aviso) && (proximo.aviso.id !== ultimo?.aviso?.id || proximo.instancia !== ultimo?.instancia)) {
          setModo('popup');
        } else if (!ativo(proximo.aviso)) setModo('oculto');
        anterior.current = proximo;
        setEstado(proximo);
        erroSilenciado.current = false;
        setErro('');
      } catch (e) {
        if (executando && !controller.signal.aborted && !erroSilenciado.current) {
          setErro(ativo(anterior.current?.aviso) ?
            'Não foi possível atualizar o aviso. Confirme a situação com o responsável.' :
            `Aviso prévio indisponível: ${e.message}`);
        }
      } finally {
        if (executando) timer = setTimeout(consultar, 10000);
      }
    }
    consultar();
    return () => { executando = false; clearTimeout(timer); controller.abort(); };
  }, []);

  useEffect(() => {
    // A faixa pode ser ocultada na tela atual; outra página volta a apresentar o aviso ativo.
    if (ativo(anterior.current?.aviso)) setModo('popup');
  }, [pagina]);
  useEffect(() => {
    if (!mensagem) return;
    const id = setTimeout(() => setMensagem(''), 10000);
    return () => clearTimeout(id);
  }, [mensagem]);

  const aviso = estado?.aviso;
  const pausado = aviso?.status === 'pausada';
  const titulo = pausado ? 'Contagem pausada pelo administrador' :
    ms <= 0 ? 'Prazo atingido; aguardando confirmação' : `Atualização prevista em ${texto}`;
  const contato = estado?.contato;
  return <>
    {(erro || mensagem) && <div className="aviso-global-status" role="status">{erro || mensagem}
      <button type="button" onClick={() => { erroSilenciado.current = true; setErro(''); setMensagem(''); }} aria-label="Fechar mensagem"><X size={17} /></button>
    </div>}
    {ativo(aviso) && modo === 'popup' && <div className="aviso-global-camada">
      <section className="aviso-global-popup" aria-labelledby="aviso-global-titulo">
        <header><span><span className="aviso-global-emblema"><RefreshCw size={25} aria-hidden="true" /></span>
          <strong id="aviso-global-titulo">Atualização Programada do Sistema</strong></span>
          <button type="button" onClick={() => setModo('faixa')} aria-label="Fechar aviso"><X size={20} /></button></header>
        <div className="aviso-global-conteudo">
          <div className="aviso-global-destaque">
            <div className="aviso-global-ilustracao" aria-hidden="true">
              <Laptop className="aviso-global-notebook" strokeWidth={1} />
              <Settings className="aviso-global-engrenagem" strokeWidth={1.7} />
              <span className="aviso-global-carregamento" />
            </div>
            <div className="aviso-global-contagem">
              <h2>{pausado ? 'Contagem pausada pelo administrador' : ms <= 0 ?
                'Prazo atingido; aguardando confirmação' : 'Atualização prevista para daqui a:'}</h2>
              <div className="aviso-global-relogio" role="timer" aria-label={`Tempo restante: ${texto}`}>
                <Clock3 size={34} aria-hidden="true" />
                <div><strong>{texto}</strong><span>{texto.split(':').length === 3 ? 'horas · minutos · segundos' : 'minutos · segundos'}</span></div>
              </div>
              <p><Rocket size={23} aria-hidden="true" /><span>{pausado ?
                'A contagem está pausada. Aguarde a orientação da equipe responsável.' :
                'Acompanhe o tempo restante e prepare-se para a atualização.'}</span></p>
            </div>
          </div>
          <div className="aviso-global-orientacoes">
            <Info size={30} aria-hidden="true" />
            <div><h3>O que você precisa fazer:</h3>
              <ul>
                <li><Check size={19} aria-hidden="true" /> <span>Salve alterações ou preenchimentos em andamento antes que o tempo acabe.</span></li>
                <li><Check size={19} aria-hidden="true" /> <span>Se estiver executando um processo demorado ou lote, entre em contato com a equipe para avaliar a atualização.</span></li>
              </ul>
              <p className="aviso-global-ressalva">O aviso não inicia a atualização nem interrompe suas atividades.</p>
            </div>
          </div>
          {erro && <p className="aviso-global-erro">{erro}</p>}
          <div className="aviso-global-acoes">
            <button type="button" onClick={() => setModo('faixa')}><Check size={20} aria-hidden="true" /> Entendi, vou salvar meu trabalho</button>
            {contato && <a href={contato.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={16} /> {contato.texto}</a>}
          </div>
        </div>
      </section>
    </div>}
    {ativo(aviso) && modo === 'faixa' && <div className="aviso-global-faixa">
      <AlertTriangle size={20} aria-hidden="true" />
      <div><strong>{titulo}</strong><span>Salve seu trabalho; o aviso não interrompe suas atividades.</span></div>
      {contato && <a href={contato.url} target="_blank" rel="noopener noreferrer"><ExternalLink size={15} /> {contato.texto}</a>}
      <button type="button" onClick={() => setModo('oculto')} aria-label="Ocultar faixa nesta tela"><X size={19} /></button>
    </div>}
  </>;
}

import { CalendarClock, CircleHelp, Gauge, LogIn, Radar, Settings, Sparkles } from 'lucide-react';
import DialogoAud from '../../components/DialogoAud.jsx';
import './estilos.css';

const PASSOS = [
  { icone: LogIn, cor: 'azul', titulo: 'Entre no ambiente correto', texto: <>e confirme o cliente ativo. Se precisar, use <b>Trocar cliente</b> antes de auditar.</> },
  { icone: Settings, cor: 'roxo', titulo: 'Abra a engrenagem de Configuração', texto: <>para definir e-mail de alerta, horários da varredura automática e a credencial que a auditoria usará sozinha nos horários programados.</> },
  { icone: Radar, cor: 'verde', titulo: 'Em Serviços Monitorados', texto: <>use <b>+ Eleger serviço</b> para colocar um serviço na rotina e, quando necessário, <b>Auditar todos agora</b> para rodar a varredura imediatamente.</> },
  { icone: CalendarClock, cor: 'laranja', titulo: 'Abra o detalhe de um serviço auditado', texto: <>para ver diff de configuração, comparar versões e confirmar exatamente o que mudou entre as leituras.</> },
  { icone: Sparkles, cor: 'rosa', titulo: 'Use as auditorias especiais', texto: <>conforme o caso: <b>QA do fluxo</b>, <b>Comparador de integrações</b>, <b>Auditoria de cópias de campo</b>, <b>OS pai/filha</b>, <b>Auditar catálogo agora</b> e <b>Documentação e Processo</b>.</> },
  { icone: Gauge, cor: 'ciano', titulo: 'Quando o catálogo estiver rodando', texto: <>acompanhe a barra de progresso: a coleta continua no servidor até terminar, mesmo que você feche a tela.</> },
];

export default function TutorialAuditoria({ aoFechar }) {
  return (
    <DialogoAud
      titulo="Tutorial — Auditoria" subtitulo="Passo a passo para usar o módulo." icone={CircleHelp} largura="lg" aoFechar={aoFechar}
      rodape={<button type="button" className="aud-btn aud-btn--primario" autoFocus onClick={aoFechar}>Entendi</button>}
    >
      <p className="aud-tut-intro">Este módulo mantém a auditoria contínua do ACTO: compara configurações, registra diferenças e alerta por e-mail quando algo muda.</p>
      <ol className="aud-tut-passos">
        {PASSOS.map(({ icone: Icone, cor, titulo, texto }, i) => (
          <li key={titulo} className={`aud-tut-passo aud-tut-passo--${cor}`}>
            <span className="aud-tut-numero" aria-hidden="true">{i + 1}</span>
            <div>
              <h3><Icone size={16} aria-hidden="true" /> {titulo}</h3>
              <p>{texto}</p>
            </div>
          </li>
        ))}
      </ol>
    </DialogoAud>
  );
}

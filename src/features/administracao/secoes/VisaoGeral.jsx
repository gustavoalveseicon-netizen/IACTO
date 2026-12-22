import { Activity, AppWindow, Clock3, ShieldAlert, UsersRound, Wifi } from 'lucide-react';
import { AvatarAdm, AvisoVisual, Indicador, Painel, Selo } from '../components/Blocos.jsx';
import '../styles/visao-geral.css';

const ONLINE = [
  { nome: 'Gustavo Barreto', modulo: 'Verificação de Cadastro', abertos: 2, sinal: 'agora' },
  { nome: 'Isis Almeida', modulo: 'Inteligência Organizacional', abertos: 1, sinal: 'há 1 min' },
  { nome: 'Douglas', modulo: 'Automação', abertos: 1, sinal: 'há 3 min' },
  { nome: 'Marina Souza', modulo: 'Acompanhamento de OSs', abertos: 3, sinal: 'há 6 min' },
];

const USO = [
  { modulo: 'Acompanhamento de OSs', valor: 86 },
  { modulo: 'Verificação de Cadastro', valor: 64 },
  { modulo: 'Inteligência Organizacional', valor: 52 },
  { modulo: 'Organização de Tarefas', valor: 38 },
  { modulo: 'Automação', valor: 21 },
];

const ATENCAO = [
  { tom: 'aviso', texto: '5 problemas reportados aguardam análise.' },
  { tom: 'info', texto: '3 propostas de skill da Ísis aguardam revisão.' },
  { tom: 'ok', texto: 'Carga das estruturas concluída hoje às 03:00.' },
];

// Seção "Visão geral": indicadores, quem está online, uso dos módulos e pendências. Dados de exemplo.
export default function VisaoGeral() {
  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--4 adm-grade--indicadores">
        <Indicador icone={Wifi} rotulo="Online agora" valor="4" detalhe="de 10 ativos" tom="verde" />
        <Indicador icone={UsersRound} rotulo="Usuários ativos" valor="10" detalhe="12 cadastrados · 2 inativos" tom="azul" />
        <Indicador icone={AppWindow} rotulo="Módulos ativos" valor="12" detalhe="de 14 no catálogo" tom="roxo" />
        <Indicador icone={ShieldAlert} rotulo="Problemas abertos" valor="5" detalhe="1 urgente" tom="rosa" />
      </div>

      <Painel titulo="Usuários online" descricao="Quem está usando o IACTO neste momento." icone={Activity} acao={<button type="button" className="adm-btn">Atualizar</button>}>
        <div className="adm-tabela-rolagem">
          <table className="adm-tabela">
            <thead><tr><th>Usuário</th><th>Último módulo usado</th><th>Módulos abertos</th><th>Último sinal</th></tr></thead>
            <tbody>
              {ONLINE.map((pessoa) => (
                <tr key={pessoa.nome}>
                  <td><div className="adm-pessoa"><AvatarAdm nome={pessoa.nome} /><strong>{pessoa.nome}</strong></div></td>
                  <td>{pessoa.modulo}</td>
                  <td><Selo tom="info">{pessoa.abertos}</Selo></td>
                  <td><Selo tom={pessoa.sinal === 'agora' ? 'ok' : 'neutro'}>{pessoa.sinal}</Selo></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Painel>

      <div className="adm-grade adm-grade--2">
        <Painel titulo="Precisa de atenção" descricao="Pendências do ambiente." icone={Clock3}>
          <ul className="adm-atencao">
            {ATENCAO.map((item) => <li key={item.texto}><Selo tom={item.tom}>{item.tom === 'ok' ? 'OK' : item.tom === 'aviso' ? 'Atenção' : 'Revisar'}</Selo><span>{item.texto}</span></li>)}
          </ul>
        </Painel>

        <Painel titulo="Uso dos módulos" descricao="Acessos nos últimos 7 dias (exemplo)." icone={AppWindow}>
          <ul className="adm-uso">
            {USO.map((item) => (
              <li key={item.modulo}>
                <span>{item.modulo}</span>
                <div className="adm-uso-barra" role="img" aria-label={`${item.valor}%`}><span style={{ width: `${item.valor}%` }} /></div>
                <strong>{item.valor}</strong>
              </li>
            ))}
          </ul>
        </Painel>
      </div>
      <AvisoVisual />
    </div>
  );
}

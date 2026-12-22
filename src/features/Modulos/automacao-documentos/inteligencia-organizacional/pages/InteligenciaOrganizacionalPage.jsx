import { useCallback, useMemo, useState } from 'react';
import { Network } from 'lucide-react';
import SessaoActo from '../../../../../shared/components/SessaoActo.jsx';
import { useAbasModulo } from '../../../../../app/layout/abasModulo.jsx';
import TelaEstruturas from '../estruturas/TelaEstruturas.jsx';
import TelaDetalhes from '../detalhes/TelaDetalhes.jsx';
import DialogoExportacao from '../exportacao/DialogoExportacao.jsx';
import PainelIsis from '../isis/PainelIsis.jsx';
import PainelReportar from '../reportar-problema/PainelReportar.jsx';
import { limparCache } from '../services/estruturasService.js';
import '../styles/inteligencia.css';

const NOME_TELA = { estruturas: 'Tela 1 · Estruturas Organizacionais', detalhes: 'Tela 2 · Editar estrutura' };

function ModuloAutenticado({ session, cliente, expirar }) {
  const [tela, setTela] = useState('estruturas');
  const [estrutura, setEstrutura] = useState(null);
  const [exportando, setExportando] = useState(false);
  const [versao, setVersao] = useState(0);

  // Gravações no ACTO invalidam o que foi lido: a lista é lida de novo ao voltar.
  const aoAlterar = useCallback(() => { limparCache(); setVersao(valor => valor + 1); }, []);

  const contexto = useMemo(() => ({
    modulo: 'Inteligência Organizacional',
    tela: NOME_TELA[tela],
    cliente: cliente.chave || null,
    estrutura: tela === 'detalhes' && estrutura ? estrutura.nome : null,
  }), [tela, cliente, estrutura]);

  const abas = useMemo(() => ({
    modulo: 'Inteligência Organizacional',
    reporte: { Componente: PainelReportar, props: { sessao: session, cliente, contexto, onExpirou: expirar } },
    assistente: { Componente: PainelIsis, props: { sessao: session, cliente, contexto, onExpirou: expirar } },
  }), [session, cliente, contexto, expirar]);
  useAbasModulo(abas);

  return (
    <div className="io" data-io-raiz data-io-tela={tela} data-io-estrutura={contexto.estrutura || undefined}>
      {tela === 'detalhes' && estrutura ? (
        <TelaDetalhes key={estrutura.codigo} sessao={session} cliente={cliente} codigo={estrutura.codigo} nome={estrutura.nome}
          onVoltar={() => { setTela('estruturas'); setEstrutura(null); }} onExpirou={expirar} onAlterado={aoAlterar} />
      ) : (
        <TelaEstruturas key={versao} sessao={session} cliente={cliente} onExpirou={expirar}
          onAbrirEstrutura={(item) => { setEstrutura({ codigo: item.codigo, nome: item.nome }); setTela('detalhes'); window.scrollTo({ top: 0 }); }}
          onExportar={() => setExportando(true)} />
      )}
      {exportando && <DialogoExportacao sessao={session} cliente={cliente} onFechar={() => setExportando(false)} onExpirou={() => { setExportando(false); expirar(); }} />}
    </div>
  );
}

export default function InteligenciaOrganizacionalPage({ onBack }) {
  return (
    <SessaoActo titulo="Inteligência Organizacional" eyebrow="AUTOMAÇÃO & DOCUMENTOS · ESTRUTURA DO ACTO" icone={Network}
      descricao="Consulte, pesquise e edite a estrutura organizacional do cliente diretamente no ACTO."
      onBack={onBack} rotuloVoltar="Voltar para Automação & Documentos">
      {(props) => <ModuloAutenticado {...props} />}
    </SessaoActo>
  );
}

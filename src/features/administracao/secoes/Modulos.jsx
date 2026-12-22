import { useMemo, useState } from 'react';
import { AppWindow, CheckCircle2, Construction, Search, SearchX, Users } from 'lucide-react';
import { AvisoVisual, Indicador, Interruptor, Selo } from '../components/Blocos.jsx';
import { CATEGORIAS, ESTADOS, MODULOS, USUARIOS } from '../dados/acesso.js';
import '../styles/acesso.css';

const semAcento = (texto) => texto.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();

function CartaoModulo({ modulo }) {
  const Icone = modulo.icone;
  const estado = ESTADOS[modulo.estado];
  const percentual = Math.round((modulo.acessos / USUARIOS.length) * 100);
  return (
    <article className="adm-modulo">
      <header className="adm-modulo-topo">
        <span className="adm-modulo-icone" aria-hidden="true"><Icone size={21} /></span>
        <div>
          <h4>{modulo.nome}</h4>
          <Selo tom={estado.tom}>{estado.rotulo}</Selo>
        </div>
      </header>
      <p>{modulo.descricao}</p>
      <div className="adm-modulo-acesso">
        <div className="adm-modulo-acesso-texto"><Users size={14} aria-hidden="true" /><strong>{modulo.acessos}</strong> {modulo.livre ? 'pessoas (todas)' : 'com acesso'}</div>
        <div className="adm-barra-fina" role="img" aria-label={`${percentual}% das pessoas`}><span style={{ width: `${percentual}%` }} /></div>
      </div>
      <footer className="adm-modulo-rodape">
        {modulo.livre ? <small>Sempre liberado</small> : <small>{modulo.ativo ? 'Disponível no menu' : 'Oculto no menu'}</small>}
        <label className="adm-modulo-ativo">
          <span>Ativo</span>
          <Interruptor inicial={modulo.ativo} rotulo={`Ativar ${modulo.nome}`} />
        </label>
      </footer>
    </article>
  );
}

// Seção "Catálogo de módulos": módulos do IACTO agrupados por categoria. Dados de exemplo.
export default function Modulos() {
  const [categoria, setCategoria] = useState('todas');
  const [busca, setBusca] = useState('');

  const grupos = useMemo(() => {
    const termo = semAcento(busca.trim());
    return CATEGORIAS
      .filter((item) => categoria === 'todas' || item.id === categoria)
      .map((item) => ({ ...item, modulos: MODULOS.filter((m) => m.categoria === item.id && (!termo || semAcento(`${m.nome} ${m.descricao}`).includes(termo))) }))
      .filter((item) => item.modulos.length);
  }, [busca, categoria]);

  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--4">
        <Indicador icone={AppWindow} rotulo="Módulos no catálogo" valor={MODULOS.length} detalhe={`em ${CATEGORIAS.length} categorias`} tom="azul" />
        <Indicador icone={CheckCircle2} rotulo="Ativos" valor={MODULOS.filter((m) => m.ativo).length} detalhe="visíveis no menu" tom="verde" />
        <Indicador icone={Construction} rotulo="Em desenvolvimento" valor={MODULOS.filter((m) => m.estado === 'dev').length} detalhe="ainda desligados" tom="laranja" />
        <Indicador icone={Users} rotulo="Mais acessado" valor="9" detalhe="pessoas em Operação" tom="roxo" />
      </div>

      <div className="adm-barra adm-barra--solta">
        <label className="adm-busca">
          <Search size={16} aria-hidden="true" />
          <input type="search" placeholder="Buscar módulo" value={busca} onChange={(evento) => setBusca(evento.target.value)} aria-label="Buscar módulos" />
        </label>
        <div className="adm-filtros adm-filtros--rolagem" role="group" aria-label="Filtrar por categoria">
          <button type="button" className={`adm-filtro${categoria === 'todas' ? ' adm-filtro--ativo' : ''}`} aria-pressed={categoria === 'todas'} onClick={() => setCategoria('todas')}>Todas</button>
          {CATEGORIAS.map((item) => (
            <button key={item.id} type="button" className={`adm-filtro${categoria === item.id ? ' adm-filtro--ativo' : ''}`} aria-pressed={categoria === item.id} onClick={() => setCategoria(item.id)}>{item.titulo}</button>
          ))}
        </div>
      </div>

      {grupos.length ? grupos.map((item) => {
        const Icone = item.icone;
        return (
          <section key={item.id} className={`adm-categoria adm-tom--${item.tom}`} aria-labelledby={`adm-cat-${item.id}`}>
            <header className="adm-categoria-topo">
              <span className="adm-categoria-icone" aria-hidden="true"><Icone size={18} /></span>
              <div>
                <h3 id={`adm-cat-${item.id}`}>{item.titulo}</h3>
                <p>{item.descricao}</p>
              </div>
              <span className="adm-categoria-contagem">{item.modulos.length} {item.modulos.length === 1 ? 'módulo' : 'módulos'}</span>
            </header>
            <div className="adm-modulos-grade">{item.modulos.map((modulo) => <CartaoModulo key={modulo.id} modulo={modulo} />)}</div>
          </section>
        );
      }) : (
        <div className="adm-vazio-bonito adm-vazio-bonito--cartao">
          <span><SearchX size={26} /></span>
          <strong>Nenhum módulo encontrado</strong>
          <p>Revise a busca ou escolha outra categoria.</p>
        </div>
      )}
      <AvisoVisual />
    </div>
  );
}

import { useMemo, useState } from 'react';
import { BookOpen, ChevronRight, Download, ExternalLink, Lightbulb, Search } from 'lucide-react';
import { Painel, Selo } from '../components/Blocos.jsx';
import { ARMADILHAS, DOCUMENTOS, GRUPOS_API } from '../dados/documentacao.js';
import '../styles/documentacao.css';

const semAcento = (texto) => String(texto || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const TOTAL_ROTAS = GRUPOS_API.reduce((soma, grupo) => soma + grupo.rotas.length, 0);

// Seção "Documentação da API": documentos de referência, rotas por grupo (busca + recolher) e armadilhas conhecidas.
// Visual: os botões de abrir/baixar não fazem nada e as rotas listadas são exemplos do documento.
export default function DocumentacaoApi() {
  const [busca, setBusca] = useState('');
  const [abertos, setAbertos] = useState(() => new Set([GRUPOS_API[0].id]));
  const termo = semAcento(busca).trim();

  const grupos = useMemo(() => GRUPOS_API.map((grupo) => ({
    ...grupo,
    rotas: termo ? grupo.rotas.filter((rota) => semAcento(`${rota.metodo} ${rota.caminho} ${rota.descricao}`).includes(termo)) : grupo.rotas,
  })).filter((grupo) => grupo.rotas.length), [termo]);

  const alternar = (id) => setAbertos((atual) => { const novo = new Set(atual); if (novo.has(id)) novo.delete(id); else novo.add(id); return novo; });

  return (
    <div className="adm-secao">
      <div className="adm-grade adm-grade--3">
        {DOCUMENTOS.map(({ id, titulo, descricao, formato, atualizado, icone: Icone, tom }) => (
          <article key={id} className={`adm-doc adm-doc--${tom}`}>
            <span className="adm-doc-icone" aria-hidden="true"><Icone size={22} /></span>
            <div className="adm-doc-texto">
              <h3>{titulo}</h3>
              <p>{descricao}</p>
              <span className="adm-doc-meta"><Selo tom="neutro">{formato}</Selo> Atualizado em {atualizado}</span>
            </div>
            <div className="adm-doc-acoes">
              <button type="button" className="adm-btn adm-btn--primario"><ExternalLink size={15} /> Abrir</button>
              <button type="button" className="adm-btn adm-btn--icone" aria-label={`Baixar ${titulo}`} title="Baixar"><Download size={16} /></button>
            </div>
          </article>
        ))}
      </div>

      <Painel
        titulo="Rotas da API interna" icone={BookOpen}
        descricao={`${TOTAL_ROTAS} rotas em ${GRUPOS_API.length} grupos (exemplo).`}
        acao={<label className="adm-busca adm-busca--doc"><Search size={16} aria-hidden="true" /><input value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar rota, método ou descrição" aria-label="Buscar nas rotas" /></label>}
      >
        {grupos.length === 0 ? (
          <p className="adm-vazio">Nenhuma rota encontrada para “{busca}”.</p>
        ) : (
          <div className="adm-api-grupos">
            {grupos.map((grupo) => {
              const aberto = termo ? true : abertos.has(grupo.id);
              return (
                <section key={grupo.id} className={`adm-api-grupo${aberto ? ' adm-api-grupo--aberto' : ''}`}>
                  <button type="button" className="adm-api-cabeca" aria-expanded={aberto} onClick={() => alternar(grupo.id)}>
                    <ChevronRight size={17} className="adm-api-seta" aria-hidden="true" />
                    <span className="adm-api-icone" aria-hidden="true"><grupo.icone size={17} /></span>
                    <span className="adm-api-titulo"><strong>{grupo.titulo}</strong><small>{grupo.descricao}</small></span>
                    <Selo tom="info">{grupo.rotas.length} {grupo.rotas.length === 1 ? 'rota' : 'rotas'}</Selo>
                  </button>
                  {aberto && (
                    <ul className="adm-api-rotas">
                      {grupo.rotas.map((rota) => (
                        <li key={`${rota.metodo}-${rota.caminho}`}>
                          <span className={`adm-metodo adm-metodo--${rota.metodo.toLowerCase()}`}>{rota.metodo}</span>
                          <code>{rota.caminho}</code>
                          <span className="adm-api-descricao">{rota.descricao}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
          </div>
        )}
      </Painel>

      <Painel titulo="Armadilhas conhecidas" descricao="Cuidados ao usar as APIs do ACTO." icone={Lightbulb}>
        <ul className="adm-armadilhas">
          {ARMADILHAS.map((item) => <li key={item.titulo}><strong>{item.titulo}</strong><span>{item.texto}</span></li>)}
        </ul>
      </Painel>
    </div>
  );
}

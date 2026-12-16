import { ArrowRight } from 'lucide-react';
import './categoria-modulos.css';
import './categoria-destaque.css';
import './categoria-compacta.css';

// Até 4 módulos ficam numa única fileira (uma coluna por módulo); acima disso, 4 colunas e várias fileiras
// (classe `monitoring-page--muitos`, onde a rolagem da página é permitida). Detalhes em categoria-compacta.css.
const LIMITE_UMA_FILEIRA = 4;

export default function CategoriaModulos({ title, description, icon: Icon, modules, onOpenModule, note, className = '', headingDecoration, sectionIcon: SectionIcon, noteIcon: NoteIcon, sectionTitle = 'Módulos da categoria', sectionDescription = 'Selecione um módulo para acessar.', countLabel = 'módulos' }) {
  const muitos = modules.length > LIMITE_UMA_FILEIRA;
  return (
    <div className={`monitoring-page ${muitos ? 'monitoring-page--muitos ' : ''}${className}`} style={{ '--categoria-colunas': muitos ? 4 : modules.length, '--categoria-colunas-medio': Math.min(modules.length, 3) }}>
      <header className="monitoring-heading">
        <div className="monitoring-heading-icon"><Icon size={23} aria-hidden="true" /></div>
        <div className="monitoring-heading-copy">
          <span className="eyebrow">MÓDULOS · IACTO</span>
          <h1>{title}</h1>
          <p>{description}</p>
        </div>
        {headingDecoration}
      </header>

      <section className="monitoring-section" aria-labelledby="category-modules-title">
        <div className="monitoring-section-heading">
          <div className="monitoring-section-intro">
            {SectionIcon && <SectionIcon className="monitoring-section-icon" aria-hidden="true" />}
            <div>
              <h2 id="category-modules-title">{sectionTitle}</h2>
              <p>{sectionDescription}</p>
            </div>
          </div>
          <span className="monitoring-count">{modules.length} {countLabel}</span>
        </div>
        <div className="monitoring-grid">
          {modules.map(({ name, description: moduleDescription, icon: ModuleIcon, color }) => (
            <article key={name} className={`monitoring-card monitoring-card--${color}`}>
              <div className="monitoring-card-icon"><ModuleIcon size={25} aria-hidden="true" /></div>
              <h3>{name}</h3>
              <p>{moduleDescription}</p>
              <button type="button" onClick={() => onOpenModule(name)} aria-label={`Abrir ${name}`}>
                Abrir <ArrowRight size={16} aria-hidden="true" />
              </button>
            </article>
          ))}
        </div>
      </section>
      <p className="monitoring-note">{NoteIcon && <NoteIcon aria-hidden="true" />}{note || 'Módulos em desenvolvimento.'}</p>
    </div>
  );
}

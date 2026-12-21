import { BarChart3, CalendarDays, Layers, Lightbulb, Rocket, Target, Users } from 'lucide-react';

const ICONES = { camadas: Layers, alvo: Target, calendario: CalendarDays, foguete: Rocket, grafico: BarChart3, equipe: Users, ideia: Lightbulb };
export default function IconeQuadro({ icone, size = 17 }) {
  const Icone = ICONES[icone] || Layers;
  return <Icone size={size} aria-hidden="true" />;
}

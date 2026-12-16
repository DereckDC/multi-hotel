import React from 'react';
import { ArrowUpRight, BedDouble, Compass, Gift, MapPin, Waves } from 'lucide-react';
import './tourism-network.css';

const steps = [
  [BedDouble, 'Premia las estadías', 'Elige puntos por consumo o sellos por estadía. Cuando el titular vincula su cuenta de Club, suma puntos o sellos al completar el pago de la reserva.'],
  [Compass, 'Recomienda negocios cercanos', 'Desde su reserva, tus huéspedes pueden abrir Discover, buscar restaurantes y tours en el mapa y consultar las ofertas de negocios patrocinados.'],
  [Gift, 'Dales motivos para volver', 'Crea cupones con vigencia y límites de uso. Consulta los canjes y ofrece un incentivo a quienes llevan tiempo sin volver.'],
] as const;

export function TourismNetwork({ compact = false }: { compact?: boolean }) {
  React.useEffect(() => {
    if (compact || window.location.hash !== '#ecosistema') return;
    const frame = requestAnimationFrame(() => document.getElementById('ecosistema')?.scrollIntoView({block:'start'}));
    return () => cancelAnimationFrame(frame);
  }, [compact]);
  const Title = compact ? 'h1' : 'h2';
  return (
    <section className={'ecoBand' + (compact ? ' ecoCompact' : '')}
      id={compact ? 'red-turistica' : 'ecosistema'}>
      <div className="ecoIntro">
        <div>
          <span className="ecoTag"><MapPin size={16} aria-hidden /> Santa Elena · Ecuador</span>
          <Title>{compact ? 'Descubre Ecuador con Roomia Club' : 'Roomia Club conecta tu alojamiento con los negocios de tu ciudad'}</Title>
          <p>{compact
            ? 'Nuestra red turística empieza en Santa Elena. Explora cafés, restaurantes y tours cerca de tu alojamiento, encuentra cupones y acumula puntos o sellos en los negocios participantes.'
            : 'Desde Roomia PMS puedes premiar a tus huéspedes y ayudarles a descubrir la zona. Empezamos en Santa Elena con una red de alojamientos y comercios locales.'}</p>
        </div>
        <div className="ecoActions">
          <a className="ecoLink" href="https://club.roomiapms.site/?discover" target="_blank" rel="noopener noreferrer">
            Explorar Roomia Discover <ArrowUpRight size={18} aria-hidden />
          </a>
          {compact ? <a className="ecoContact" href="https://club.roomiapms.site/?club" target="_blank" rel="noopener noreferrer">Mis beneficios en Club</a>
            : <a className="ecoContact" href="https://club.roomiapms.site/negocios" target="_blank" rel="noopener noreferrer">Roomia Club para negocios <ArrowUpRight size={16} aria-hidden /></a>}
        </div>
      </div>
      {!compact && <div className="ecoRoute">
        {steps.map(([Icon,title,text],i) => <article key={title}>
          <span><Icon size={21} aria-hidden /> 0{i+1}</span>
          <h3>{title}</h3><p>{text}</p>
        </article>)}
      </div>}
      <Waves className="ecoWave" aria-hidden />
    </section>
  );
}
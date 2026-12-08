import { useEffect, useRef } from 'react';
import mapboxgl from 'mapbox-gl';
import 'mapbox-gl/dist/mapbox-gl.css';
import { textPopupContent } from '@/lib/map-popup';

export interface PractitionerTrackingMapProps {
  mapboxToken: string;
  latitude: number;
  longitude: number;
  practitionerName: string;
  statusLabel: string;
}

/** Carte du trajet (chargée à la demande) : un seul marqueur déplacé à chaque position reçue. */
export default function PractitionerTrackingMap({ mapboxToken, latitude, longitude, practitionerName, statusLabel }: PractitionerTrackingMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const map = useRef<mapboxgl.Map | null>(null);
  const marker = useRef<mapboxgl.Marker | null>(null);
  const initial = useRef({ latitude, longitude });

  useEffect(() => {
    if (!container.current) return;
    mapboxgl.accessToken = mapboxToken;
    const instance = new mapboxgl.Map({
      container: container.current,
      style: 'mapbox://styles/mapbox/streets-v12',
      center: [initial.current.longitude, initial.current.latitude],
      zoom: 14,
    });
    instance.addControl(new mapboxgl.NavigationControl({ showCompass: false }), 'top-right');
    map.current = instance;
    return () => {
      marker.current = null;
      map.current = null;
      instance.remove();
    };
  }, [mapboxToken]);

  useEffect(() => {
    const instance = map.current;
    if (!instance) return;
    const popup = new mapboxgl.Popup({ offset: 20 }).setDOMContent(textPopupContent(practitionerName, statusLabel));
    if (!marker.current) {
      marker.current = new mapboxgl.Marker({ color: '#10b981' }).setLngLat([longitude, latitude]).addTo(instance);
    } else {
      marker.current.setLngLat([longitude, latitude]);
    }
    marker.current.setPopup(popup);
    instance.easeTo({ center: [longitude, latitude], duration: 800 });
  }, [latitude, longitude, practitionerName, statusLabel]);

  return <div ref={container} className="h-[300px] w-full rounded-lg sm:h-[360px]" role="region" aria-label={`Position de ${practitionerName}`} />;
}

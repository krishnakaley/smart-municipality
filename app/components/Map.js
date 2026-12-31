'use client';
import { useEffect, useRef, useState } from 'react';
import 'leaflet/dist/leaflet.css';
import { MAP_CENTER } from '@/lib/site';

// With `pick`, a click marks a spot and fills the form's lat and lng fields
export default function Map({ pick, points = [] }) {
  const box = useRef(null);
  const [spot, setSpot] = useState(null);
  const data = JSON.stringify(points);

  useEffect(() => {
    let map, form, clear, gone = false;
    import('leaflet').then(({ default: L }) => {
      if (gone) return;
      map = L.map(box.current).setView(MAP_CENTER, 13);
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        attribution: '© OpenStreetMap contributors', referrerPolicy: 'strict-origin-when-cross-origin',
      }).addTo(map);
      const list = JSON.parse(data);
      for (const p of list) L.circleMarker([p.lat, p.lng]).bindTooltip(p.label).addTo(map);
      if (list.length) map.fitBounds(list.map((p) => [p.lat, p.lng]), { maxZoom: 16 });
      if (!pick) return;
      const marker = L.circleMarker(MAP_CENTER, { color: 'red' });
      map.on('click', ({ latlng }) => {
        const at = latlng.wrap();
        marker.setLatLng(at).addTo(map);
        setSpot(at);
      });
      form = box.current.closest('form');
      clear = () => { marker.remove(); setSpot(null); };
      form?.addEventListener('reset', clear);
    });
    return () => { gone = true; form?.removeEventListener('reset', clear); map?.remove(); };
  }, [pick, data]);

  return (
    <div>
      {pick && <p className="text-sm">{spot ? 'Location marked. Click again to move it.' : 'Optional: click the map to mark the problem.'}</p>}
      <div ref={box} className="relative z-0 h-64 rounded border" />
      {pick && <input type="hidden" name="lat" value={spot?.lat ?? ''} readOnly />}
      {pick && <input type="hidden" name="lng" value={spot?.lng ?? ''} readOnly />}
    </div>
  );
}

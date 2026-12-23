'use client';

import 'leaflet/dist/leaflet.css';
import { useEffect, useId, useRef, useState } from 'react';
import type { Map as LeafletMap, Marker } from 'leaflet';
import type { Pin } from '@/lib/game';
import { parsePlaces, reverseUrl, searchUrl, type PlaceHit } from '@/lib/place-search';

const BRAZIL: [number, number] = [-14.2, -51.9];

/**
 * Mapa do local do jogo, como o do Google Maps: arraste e dê zoom, toque para pôr o pin, arraste o pin para ajustar, ou
 * busque pelo nome. Leaflet + OpenStreetMap, sem chave. O jogo guarda o texto do local e, junto, o pin (opcional).
 * Tocar no mapa só preenche o nome do local se ele ainda estiver vazio; buscar sempre preenche.
 */
export function PlaceMap({
  pin,
  place,
  disabled,
  onPin,
  onPlace,
}: {
  pin: Pin | null;
  place: string;
  disabled: boolean;
  onPin: (pin: Pin | null) => void;
  onPlace: (place: string) => void;
}) {
  const id = useId();
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<LeafletMap | null>(null);
  const marker = useRef<Marker | null>(null);
  const leaflet = useRef<typeof import('leaflet') | null>(null);
  // O mapa é criado uma vez; os callbacks e o estado de agora ficam aqui para os eventos dele não verem valores velhos.
  const live = useRef({ pin, place, disabled, onPin, onPlace });
  live.current = { pin, place, disabled, onPin, onPlace };

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PlaceHit[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  /** Põe o pin num ponto (toque ou arraste): sem nome no campo, pergunta o nome do lugar ao OpenStreetMap. */
  async function drop(lat: number, lng: number) {
    live.current.onPin({ lat, lng });
    if (live.current.place.trim() !== '') return;
    try {
      const res = await fetch(reverseUrl(lat, lng), { headers: { Accept: 'application/json' } });
      const [hit] = res.ok ? parsePlaces([await res.json()]) : [];
      if (hit && live.current.place.trim() === '') live.current.onPlace(hit.label);
    } catch {
      /* o nome fica para a pessoa digitar */
    }
  }
  const dropRef = useRef(drop);
  dropRef.current = drop;

  useEffect(() => {
    let gone = false;
    (async () => {
      const L = (await import('leaflet')).default;
      if (gone || !box.current) return;
      leaflet.current = L;
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      const start = live.current.pin;
      const m = L.map(box.current, {
        center: start ? [start.lat, start.lng] : BRAZIL,
        zoom: start ? 16 : 4,
        zoomAnimation: !calm,
        markerZoomAnimation: !calm,
        fadeAnimation: !calm,
      });
      L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
        maxZoom: 19,
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a>',
      }).addTo(m);
      m.on('click', (e) => {
        if (!live.current.disabled) void dropRef.current(e.latlng.lat, e.latlng.lng);
      });
      map.current = m;
      sync();
      // Jogo salvo só com o nome do local (sem pin): parte da busca pelo nome, como se a pessoa a tivesse feito.
      const name = live.current.place.trim();
      if (!start && name.length >= 3) {
        try {
          const res = await fetch(searchUrl(name), { headers: { Accept: 'application/json' } });
          const [hit] = res.ok ? parsePlaces(await res.json()) : [];
          if (hit && !gone && !live.current.pin) {
            m.setView([hit.lat, hit.lon], 16);
            live.current.onPin({ lat: hit.lat, lng: hit.lon });
          }
        } catch {
          /* fica no mapa do Brasil: a pessoa busca ou toca */
        }
      }
    })();
    return () => {
      gone = true;
      map.current?.remove();
      map.current = null;
      marker.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /** Leva o marcador (e o mapa) ao pin de agora; sem pin, tira o marcador. */
  function sync() {
    const L = leaflet.current;
    const m = map.current;
    if (!L || !m) return;
    const at = live.current.pin;
    if (!at) {
      marker.current?.remove();
      marker.current = null;
      return;
    }
    if (!marker.current) {
      const mk = L.marker([at.lat, at.lng], {
        draggable: true,
        keyboard: true,
        title: 'Pin do local. Arraste para ajustar.',
        icon: L.divIcon({ className: 'map-pin-wrap', html: '<span class="map-pin"></span>', iconSize: [28, 34], iconAnchor: [14, 30] }),
      }).addTo(m);
      mk.on('dragend', () => {
        const p = mk.getLatLng();
        if (live.current.disabled) return sync();
        void dropRef.current(p.lat, p.lng);
      });
      marker.current = mk;
    } else marker.current.setLatLng([at.lat, at.lng]);
    if (!m.getBounds().contains([at.lat, at.lng])) m.setView([at.lat, at.lng], Math.max(m.getZoom(), 16));
  }
  useEffect(sync, [pin]);

  async function search() {
    if (disabled || busy || query.trim().length < 3) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch(searchUrl(query), { headers: { Accept: 'application/json' } });
      if (!res.ok) throw new Error();
      setHits(parsePlaces(await res.json()));
    } catch {
      setHits(null);
      setError('Não foi possível buscar agora. Toque no mapa ou digite o local.');
    } finally {
      setBusy(false);
    }
  }

  function pick(hit: PlaceHit) {
    setHits(null);
    map.current?.setView([hit.lat, hit.lon], 17);
    onPin({ lat: hit.lat, lng: hit.lon });
    onPlace(hit.label);
  }

  return (
    <div className="stack-xs">
      <label className="field" htmlFor={`${id}-q`}>
        <span>Buscar no mapa</span>
      </label>
      <div className="row">
        <input
          id={`${id}-q`}
          className="input"
          style={{ minHeight: 44, flex: 1 }}
          type="search"
          autoComplete="off"
          placeholder="Ex.: Escola Medianeira, Curitiba"
          value={query}
          readOnly={disabled}
          onChange={(e) => setQuery(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault(); // Enter aqui busca, não salva o jogo
              void search();
            }
          }}
        />
        <button type="button" className="btn" style={{ minHeight: 44 }} aria-disabled={disabled || busy || undefined} onClick={() => void search()}>
          {busy ? 'Buscando…' : 'Buscar'}
        </button>
      </div>
      <p aria-live="polite" className="muted">
        {error || (hits && (hits.length === 0 ? 'Nada encontrado. Tente o nome com a cidade.' : 'Escolha o local:'))}
      </p>
      {hits && hits.length > 0 && (
        <ul className="stack-xs" style={{ listStyle: 'none', padding: 0, margin: 0 }}>
          {hits.map((h) => (
            <li key={`${h.lat},${h.lon},${h.label}`}>
              <button type="button" className="btn" style={{ minHeight: 44, width: '100%', textAlign: 'left' }} onClick={() => pick(h)}>
                {h.label}
              </button>
            </li>
          ))}
        </ul>
      )}
      <div
        ref={box}
        role="application"
        aria-label="Mapa do local do jogo. Toque para pôr o pin; arraste o pin para ajustar."
        style={{ position: 'relative', zIndex: 0, isolation: 'isolate', height: 280, width: '100%', border: '1px solid var(--on-surface)', borderRadius: 'var(--r-md)', overflow: 'hidden' }}
      />
      <div className="row between">
        <p className="muted small">{pin ? 'Pin no mapa. Arraste para ajustar; confira se é o lugar certo.' : 'Toque no mapa para pôr o pin.'}</p>
        {pin && (
          <button type="button" className="btn btn-sm" style={{ minHeight: 44 }} aria-disabled={disabled || undefined} onClick={() => !disabled && onPin(null)}>
            Tirar o pin
          </button>
        )}
      </div>
    </div>
  );
}

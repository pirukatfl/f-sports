// Busca de local no mapa (OpenStreetMap/Nominatim): sem chave, sem biblioteca, só a busca que o usuário pede.

export type PlaceHit = { label: string; lat: number; lon: number };

const MAX = 60; // char_length(place) do banco

/** Corta em code points, sem partir uma palavra quando dá. */
function fit(text: string): string {
  const chars = Array.from(text);
  if (chars.length <= MAX) return text;
  const cut = chars.slice(0, MAX - 1).join('');
  const space = cut.lastIndexOf(' ');
  return `${(space > 20 ? cut.slice(0, space) : cut).replace(/[,\s]+$/, '')}…`;
}

/** Resposta do Nominatim (jsonv2 com addressdetails) → opções com nome curto, que cabe no campo do jogo. */
export function parsePlaces(data: unknown): PlaceHit[] {
  if (!Array.isArray(data)) return [];
  const hits: PlaceHit[] = [];
  for (const r of data) {
    if (!r || typeof r !== 'object') continue;
    const { name, display_name, lat, lon, address } = r as Record<string, unknown>;
    const la = Number(lat);
    const lo = Number(lon);
    if (!Number.isFinite(la) || !Number.isFinite(lo) || Math.abs(la) > 90 || Math.abs(lo) > 180) continue;
    const a = (address && typeof address === 'object' ? address : {}) as Record<string, unknown>;
    const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
    const head = str(name) || str(display_name).split(',')[0]?.trim() || '';
    if (!head) continue;
    const where = str(a.road) || str(a.suburb) || str(a.city) || str(a.town) || str(a.village);
    const label = fit(where && where !== head ? `${head}, ${where}` : head);
    if (Array.from(label).length < 2) continue;
    hits.push({ label, lat: la, lon: lo });
  }
  return hits;
}

export function searchUrl(query: string): string {
  const q = new URLSearchParams({ q: query.trim(), format: 'jsonv2', addressdetails: '1', limit: '5', countrycodes: 'br', 'accept-language': 'pt-BR' });
  return `https://nominatim.openstreetmap.org/search?${q}`;
}

/** Mapa embutido do OpenStreetMap, com o alfinete no local. */
export function embedUrl(lat: number, lon: number): string {
  const d = 0.004;
  const bbox = [lon - d, lat - d, lon + d, lat + d].join(',');
  return `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat},${lon}`;
}

/** Nome de um ponto do mapa (toque ou arraste do pin); a resposta é um objeto só, como um resultado da busca. */
export function reverseUrl(lat: number, lon: number): string {
  const q = new URLSearchParams({ lat: String(lat), lon: String(lon), format: 'jsonv2', zoom: '18', addressdetails: '1', 'accept-language': 'pt-BR' });
  return `https://nominatim.openstreetmap.org/reverse?${q}`;
}

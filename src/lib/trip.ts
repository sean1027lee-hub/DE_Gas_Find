import { distanceKm, type LatLng } from "./geo";

export function viaUrl(start: LatLng, stop: LatLng, end: LatLng) {
  const pair = (p: LatLng) => `${p.lat},${p.lng}`;
  return "https://www.google.com/maps/dir/?" + new URLSearchParams({
    api: "1", origin: pair(start), waypoints: pair(stop), destination: pair(end), travelmode: "driving",
  });
}

/** Minimum straight-line distance to a route segment, not a driving detour. */
export function routeDistance(point: LatLng, line: [number, number][]): number {
  let nearest = Infinity;
  const scale = Math.cos(point.lat * Math.PI / 180);
  for (let i = 1; i < line.length; i++) {
    const [lng, lat] = line[i - 1];
    const x = (line[i][0] - lng) * scale;
    const y = line[i][1] - lat;
    const d = x * x + y * y;
    const f = d ? Math.max(0, Math.min(1, ((point.lng - lng) * scale * x + (point.lat - lat) * y) / d)) : 0;
    nearest = Math.min(nearest, distanceKm(point, { lat: lat + f * y, lng: lng + f * x / scale }));
  }
  return nearest;
}

/** One continuous track. Reject gaps rather than drawing a shortcut between segments. */
export function readTrack(xml: string): [number, number][] {
  if (/<!DOCTYPE/i.test(xml)) throw Error("Unsupported GPX");
  const document = new DOMParser().parseFromString(xml, "application/xml");
  const segments = document.getElementsByTagNameNS("*", "trkseg");
  if (document.documentElement.localName !== "gpx" || segments.length !== 1) throw Error("Expected one track");
  const points = segments[0].getElementsByTagNameNS("*", "trkpt");
  if (points.length < 2 || points.length > 20000) throw Error("Invalid track length");
  return Array.from(points, p => {
    const lat = Number.parseFloat(p.getAttribute("lat") ?? "");
    const lng = Number.parseFloat(p.getAttribute("lon") ?? "");
    if (!(Math.abs(lat) < 90 && Math.abs(lng) <= 180)) throw Error("Invalid position");
    return [lng, lat];
  });
}

import { compressRoadGraph, distanceBetween } from "./graph";
import type { Coordinates, LocationData, NearbyData, Place, RoadEdge, RoadNode } from "../types";

// Public Overpass instances can become overloaded. Try several independent
// instances so a temporary 429/504 from one provider does not break the app.
const OVERPASS_ENDPOINTS = [
  "https://overpass.kumi.systems/api/interpreter",
  "https://overpass.nchc.org.tw/api/interpreter",
  "https://overpass-api.de/api/interpreter",
];
const SEARCH_RADIUS_METERS = 2_000;
const SERVICE_RADIUS_METERS = 2_500;
const MAX_ROAD_NODES = 7_000;

interface OverpassElement {
  id: number;
  type: "node" | "way" | "relation";
  lat?: number;
  lon?: number;
  nodes?: number[];
  center?: Coordinates;
  geometry?: Coordinates[];
  tags?: Record<string, string>;
}

interface OverpassResponse {
  elements: OverpassElement[];
}

interface NominatimResult {
  lat: string;
  lon: string;
  display_name: string;
  address?: {
    city?: string;
    town?: string;
    village?: string;
    county?: string;
    state?: string;
    country?: string;
  };
}

const SERVICE_FILTER =
  "hospital|clinic|doctors|pharmacy|police|fire_station|school|university|bus_station|fuel|bank";
const ROUTABLE_HIGHWAYS =
  "^(motorway|trunk|primary|secondary|tertiary|unclassified|residential|living_street|service|road|motorway_link|trunk_link|primary_link|secondary_link|tertiary_link)$";

export async function locateUser(): Promise<Coordinates> {
  if (!navigator.geolocation) {
    throw new Error("This browser does not support location access. Search for a city or address instead.");
  }

  return new Promise((resolve, reject) => {
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => resolve({ lat: coords.latitude, lon: coords.longitude }),
      (error) => {
        const messages: Record<number, string> = {
          1: "Location permission was denied. Allow location access in your browser or search for a place.",
          2: "Your location could not be determined. Try again or search for a place.",
          3: "Location lookup timed out. Try again or search for a place.",
        };
        reject(new Error(messages[error.code] ?? "Unable to access your location."));
      },
      { enableHighAccuracy: true, timeout: 15_000, maximumAge: 60_000 },
    );
  });
}

export async function searchLocation(query: string): Promise<Coordinates> {
  const parameters = new URLSearchParams({
    q: query,
    format: "jsonv2",
    addressdetails: "1",
    limit: "1",
  });
  const results = await fetchJson<NominatimResult[]>(
    `https://nominatim.openstreetmap.org/search?${parameters.toString()}`,
  );
  const result = results[0];
  if (!result) throw new Error("No matching place was found. Try a city, town, or full address.");
  return { lat: Number(result.lat), lon: Number(result.lon) };
}

export async function reverseGeocode(coordinates: Coordinates): Promise<LocationData> {
  const parameters = new URLSearchParams({
    lat: String(coordinates.lat),
    lon: String(coordinates.lon),
    format: "jsonv2",
    addressdetails: "1",
  });
  const result = await fetchJson<NominatimResult>(
    `https://nominatim.openstreetmap.org/reverse?${parameters.toString()}`,
  );
  const address = result.address ?? {};
  const city = address.city ?? address.town ?? address.village ?? address.county ?? "Your area";

  return {
    coordinates,
    city,
    state: address.state ?? "State not available",
    country: address.country ?? "",
    displayName: result.display_name,
  };
}

export async function loadNearbyData(coordinates: Coordinates): Promise<NearbyData> {
  // Keep the road and amenity requests separate. Asking Overpass for a large
  // road geometry response and every service in one query often causes 504s.
  const roadQuery = `
[out:json][timeout:25];
way(around:${SEARCH_RADIUS_METERS},${coordinates.lat},${coordinates.lon})["highway"~"${ROUTABLE_HIGHWAYS}"];
out geom;
`;
  const serviceQuery = `
[out:json][timeout:20];
nwr(around:${SERVICE_RADIUS_METERS},${coordinates.lat},${coordinates.lon})["amenity"~"${SERVICE_FILTER}"];
out center tags;
`;

  const [roadData, serviceData] = await Promise.all([
    fetchOverpass<OverpassResponse>(roadQuery, "road network"),
    fetchOverpass<OverpassResponse>(serviceQuery, "nearby services"),
  ]);

  return buildNearbyData(
    [...roadData.elements, ...serviceData.elements],
    coordinates,
  );
}

async function fetchOverpass<T>(query: string, dataLabel: string): Promise<T> {
  const failures: string[] = [];

  for (const endpoint of OVERPASS_ENDPOINTS) {
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
          Accept: "application/json",
        },
        body: new URLSearchParams({ data: query }),
        signal: AbortSignal.timeout(30_000),
      });

      if (!response.ok) {
        failures.push(`${new URL(endpoint).host}: HTTP ${response.status}`);
        continue;
      }

      return (await response.json()) as T;
    } catch (reason) {
      const detail = reason instanceof Error ? reason.message : "network error";
      failures.push(`${new URL(endpoint).host}: ${detail}`);
    }
  }

  throw new Error(
    `OpenStreetMap ${dataLabel} could not be loaded. All available map-data servers are busy or unreachable. Please wait a moment and retry. (${failures.join("; ")})`,
  );
}

export function buildNearbyData(elements: OverpassElement[], origin: Coordinates): NearbyData {
  const roadNodes = new Map<string, RoadNode>();
  const roadEdges: RoadEdge[] = [];
  const places: Place[] = [];
  const edgeKeys = new Set<string>();

  for (const element of elements) {
    const tags = element.tags ?? {};
    if (element.type === "way" && tags.highway && element.geometry) {
      const points = element.geometry.map((point, index) => {
        const nodeId = element.nodes?.[index];
        const id = nodeId === undefined ? coordinateId(point) : `osm-${nodeId}`;
        const node = { id, lat: point.lat, lon: point.lon };
        roadNodes.set(id, node);
        return node;
      });

      const oneWay = tags.oneway === "yes" || tags.junction === "roundabout";
      const reverseOnly = tags.oneway === "-1";
      for (let index = 1; index < points.length; index += 1) {
        const from = reverseOnly ? points[index] : points[index - 1];
        const to = reverseOnly ? points[index - 1] : points[index];
        const weight = distanceBetween(from, to);
        if (weight <= 0) continue;

        addEdge(roadEdges, edgeKeys, from.id, to.id, weight);
        if (!oneWay && !reverseOnly) addEdge(roadEdges, edgeKeys, to.id, from.id, weight);
      }
    }

    const amenity = tags.amenity;
    if (!amenity || !SERVICE_FILTER.split("|").includes(amenity)) continue;
    const position = element.lat !== undefined && element.lon !== undefined
      ? { lat: element.lat, lon: element.lon }
      : element.center;
    if (!position || distanceBetween(origin, position) > SEARCH_RADIUS_METERS + 100) continue;

    places.push({
      id: `${element.type}-${element.id}`,
      name: tags.name?.trim() || prettyCategory(amenity),
      category: amenity,
      lat: position.lat,
      lon: position.lon,
    });
  }

  if (roadNodes.size === 0) {
    throw new Error("No drivable road network was found nearby. Try another location.");
  }

  const graph = compressRoadGraph([...roadNodes.values()], roadEdges);
  if (graph.nodes.size > MAX_ROAD_NODES) {
    throw new Error(
      `This area has a very dense road network (${graph.nodes.size.toLocaleString()} junctions after simplifying road segments). Search a nearby neighborhood to build a manageable route graph.`,
    );
  }

  return {
    places: places.sort((a, b) => a.name.localeCompare(b.name)),
    graph,
  };
}

function coordinateId(coordinates: Coordinates): string {
  return `${coordinates.lat.toFixed(5)},${coordinates.lon.toFixed(5)}`;
}

function addEdge(edges: RoadEdge[], seen: Set<string>, from: string, to: string, weight: number): void {
  const key = `${from}>${to}`;
  if (seen.has(key)) return;
  seen.add(key);
  edges.push({ from, to, weight });
}

function prettyCategory(category: string): string {
  return category
    .split("_")
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

async function fetchJson<T>(url: string): Promise<T> {
  const response = await fetch(url, { headers: { Accept: "application/json" } });
  if (!response.ok) {
    throw new Error(`OpenStreetMap geocoding failed (HTTP ${response.status}). Please try again.`);
  }
  return (await response.json()) as T;
}

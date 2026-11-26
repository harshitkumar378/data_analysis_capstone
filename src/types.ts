export interface Coordinates {
  lat: number;
  lon: number;
}

export interface Place extends Coordinates {
  id: string;
  name: string;
  category: string;
}

export interface RoadNode extends Coordinates {
  id: string;
}

export interface RoadEdge {
  from: string;
  to: string;
  weight: number;
  geometry?: Coordinates[];
}

export interface RoadGraph {
  nodes: Map<string, RoadNode>;
  adjacency: Map<string, RoadEdge[]>;
  edges: RoadEdge[];
}

export interface LocationData {
  coordinates: Coordinates;
  city: string;
  state: string;
  country: string;
  displayName: string;
}

export interface RoutingResult {
  path: string[];
  distanceMeters: number;
  durationMs: number;
  visitedNodes: number;
}

export interface NearbyData {
  places: Place[];
  graph: RoadGraph;
}

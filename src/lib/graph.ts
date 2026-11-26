import type { Coordinates, RoadEdge, RoadGraph, RoadNode, RoutingResult } from "../types";

const EARTH_RADIUS_METERS = 6_371_000;

export function distanceBetween(a: Coordinates, b: Coordinates): number {
  const toRadians = (degrees: number) => (degrees * Math.PI) / 180;
  const latitudeDelta = toRadians(b.lat - a.lat);
  const longitudeDelta = toRadians(b.lon - a.lon);
  const firstLatitude = toRadians(a.lat);
  const secondLatitude = toRadians(b.lat);
  const haversine =
    Math.sin(latitudeDelta / 2) ** 2 +
    Math.cos(firstLatitude) * Math.cos(secondLatitude) * Math.sin(longitudeDelta / 2) ** 2;

  return 2 * EARTH_RADIUS_METERS * Math.asin(Math.sqrt(haversine));
}

export function nearestRoadNode(graph: RoadGraph, coordinates: Coordinates): RoadNode | null {
  let nearest: RoadNode | null = null;
  let nearestDistance = Number.POSITIVE_INFINITY;

  for (const node of graph.nodes.values()) {
    const distance = distanceBetween(node, coordinates);
    if (distance < nearestDistance) {
      nearest = node;
      nearestDistance = distance;
    }
  }

  return nearest;
}

export function dijkstra(graph: RoadGraph, startId: string, endId: string): RoutingResult | null {
  const startedAt = performance.now();
  const distances = new Map<string, number>();
  const previous = new Map<string, string>();
  const visited = new Set<string>();
  const queue = new MinPriorityQueue();
  queue.push({ id: startId, distance: 0 });

  if (!graph.nodes.has(startId) || !graph.nodes.has(endId)) return null;
  distances.set(startId, 0);

  while (queue.length > 0) {
    const current = queue.pop();
    if (!current) break;
    if (visited.has(current.id)) continue;
    visited.add(current.id);

    if (current.id === endId) break;

    for (const edge of graph.adjacency.get(current.id) ?? []) {
      const nextDistance = current.distance + edge.weight;
      if (nextDistance < (distances.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        distances.set(edge.to, nextDistance);
        previous.set(edge.to, current.id);
        queue.push({ id: edge.to, distance: nextDistance });
      }
    }
  }

  const distanceMeters = distances.get(endId);
  if (distanceMeters === undefined) return null;

  return {
    path: reconstructPath(previous, startId, endId),
    distanceMeters,
    durationMs: performance.now() - startedAt,
    visitedNodes: visited.size,
  };
}

export function bellmanFord(graph: RoadGraph, startId: string, endId: string): RoutingResult | null {
  const startedAt = performance.now();
  if (!graph.nodes.has(startId) || !graph.nodes.has(endId)) return null;

  const distances = new Map<string, number>([[startId, 0]]);
  const previous = new Map<string, string>();
  let visitedNodes = 0;
  const nodeCount = graph.nodes.size;

  for (let pass = 0; pass < nodeCount - 1; pass += 1) {
    let changed = false;
    for (const edge of graph.edges) {
      const currentDistance = distances.get(edge.from);
      if (currentDistance === undefined) continue;
      visitedNodes += 1;
      const nextDistance = currentDistance + edge.weight;
      if (nextDistance < (distances.get(edge.to) ?? Number.POSITIVE_INFINITY)) {
        distances.set(edge.to, nextDistance);
        previous.set(edge.to, edge.from);
        changed = true;
      }
    }
    if (!changed) break;
  }

  const distanceMeters = distances.get(endId);
  if (distanceMeters === undefined) return null;

  return {
    path: reconstructPath(previous, startId, endId),
    distanceMeters,
    durationMs: performance.now() - startedAt,
    visitedNodes,
  };
}

function reconstructPath(previous: Map<string, string>, startId: string, endId: string): string[] {
  const path = [endId];
  let current = endId;

  while (current !== startId) {
    const parent = previous.get(current);
    if (!parent) return [];
    path.push(parent);
    current = parent;
  }

  return path.reverse();
}

class MinPriorityQueue {
  private items: Array<{ id: string; distance: number }> = [];

  get length(): number {
    return this.items.length;
  }

  push(item: { id: string; distance: number }): void {
    this.items.push(item);
    let index = this.items.length - 1;
    while (index > 0) {
      const parent = Math.floor((index - 1) / 2);
      if (this.items[parent].distance <= item.distance) break;
      this.items[index] = this.items[parent];
      index = parent;
    }
    this.items[index] = item;
  }

  pop(): { id: string; distance: number } | undefined {
    const first = this.items[0];
    const last = this.items.pop();
    if (!first || !last || this.items.length === 0) return first;

    let index = 0;
    while (true) {
      const left = index * 2 + 1;
      const right = left + 1;
      if (left >= this.items.length) break;
      const smaller = right < this.items.length && this.items[right].distance < this.items[left].distance
        ? right
        : left;
      if (this.items[smaller].distance >= last.distance) break;
      this.items[index] = this.items[smaller];
      index = smaller;
    }
    this.items[index] = last;
    return first;
  }
}

export function createRoadGraph(nodes: RoadNode[], edges: RoadEdge[]): RoadGraph {
  const nodeMap = new Map(nodes.map((node) => [node.id, node]));
  const adjacency = new Map<string, RoadEdge[]>();

  for (const node of nodes) adjacency.set(node.id, []);
  for (const edge of edges) adjacency.get(edge.from)?.push(edge);

  return { nodes: nodeMap, adjacency, edges };
}

export function compressRoadGraph(nodes: RoadNode[], edges: RoadEdge[]): RoadGraph {
  const nodeById = new Map(nodes.map((node) => [node.id, node]));
  const neighbors = new Map<string, Set<string>>(nodes.map((node) => [node.id, new Set()]));
  const incoming = new Map<string, number>();
  const outgoing = new Map<string, number>();
  const directedEdges = new Map<string, RoadEdge>();

  for (const edge of edges) {
    neighbors.get(edge.from)?.add(edge.to);
    neighbors.get(edge.to)?.add(edge.from);
    outgoing.set(edge.from, (outgoing.get(edge.from) ?? 0) + 1);
    incoming.set(edge.to, (incoming.get(edge.to) ?? 0) + 1);
    directedEdges.set(`${edge.from}>${edge.to}`, edge);
  }

  const important = new Set(
    nodes
      .filter((node) => {
        const degree = neighbors.get(node.id)?.size ?? 0;
        const inDegree = incoming.get(node.id) ?? 0;
        const outDegree = outgoing.get(node.id) ?? 0;
        return degree !== 2 || inDegree !== outDegree || (inDegree !== 1 && inDegree !== 2);
      })
      .map((node) => node.id),
  );
  if (important.size === 0 && nodes[0]) important.add(nodes[0].id);

  const visitedSegments = new Set<string>();
  const compressedEdges: RoadEdge[] = [];

  for (const startId of important) {
    for (const firstNeighbor of neighbors.get(startId) ?? []) {
      if (visitedSegments.has(segmentId(startId, firstNeighbor))) continue;

      const path = [startId, firstNeighbor];
      let previous = startId;
      let current = firstNeighbor;
      while (!important.has(current)) {
        const next = [...(neighbors.get(current) ?? [])].find((neighbor) => neighbor !== previous);
        if (!next || path.length > nodes.length) break;
        previous = current;
        current = next;
        path.push(current);
      }

      for (let index = 1; index < path.length; index += 1) {
        visitedSegments.add(segmentId(path[index - 1], path[index]));
      }

      const forward = getPathEdges(path, directedEdges);
      if (forward) compressedEdges.push(combinePathEdges(path, forward, nodeById));

      const reversePath = [...path].reverse();
      const reverse = getPathEdges(reversePath, directedEdges);
      if (reverse) compressedEdges.push(combinePathEdges(reversePath, reverse, nodeById));
    }
  }

  return createRoadGraph(
    nodes.filter((node) => important.has(node.id)),
    compressedEdges,
  );
}

export function expandPath(graph: RoadGraph, path: string[]): Coordinates[] {
  if (path.length === 0) return [];
  const coordinates: Coordinates[] = [];

  for (let index = 0; index < path.length; index += 1) {
    if (index === path.length - 1) {
      const node = graph.nodes.get(path[index]);
      const last = coordinates[coordinates.length - 1];
      if (node && (!last || last.lat !== node.lat || last.lon !== node.lon)) {
        coordinates.push({ lat: node.lat, lon: node.lon });
      }
      continue;
    }

    const edge = graph.adjacency.get(path[index])?.find((candidate) => candidate.to === path[index + 1]);
    const segment = edge?.geometry ?? [
      graph.nodes.get(path[index]),
      graph.nodes.get(path[index + 1]),
    ].filter((node): node is RoadNode => Boolean(node));

    for (const point of segment) {
      const last = coordinates[coordinates.length - 1];
      if (!last || last.lat !== point.lat || last.lon !== point.lon) coordinates.push(point);
    }
  }

  return coordinates;
}

function getPathEdges(path: string[], edges: Map<string, RoadEdge>): RoadEdge[] | null {
  const pathEdges: RoadEdge[] = [];
  for (let index = 1; index < path.length; index += 1) {
    const edge = edges.get(`${path[index - 1]}>${path[index]}`);
    if (!edge) return null;
    pathEdges.push(edge);
  }
  return pathEdges;
}

function combinePathEdges(
  path: string[],
  edges: RoadEdge[],
  nodeById: Map<string, RoadNode>,
): RoadEdge {
  const geometry = path
    .map((id) => nodeById.get(id))
    .filter((node): node is RoadNode => Boolean(node))
    .map(({ lat, lon }) => ({ lat, lon }));

  return {
    from: path[0],
    to: path[path.length - 1],
    weight: edges.reduce((total, edge) => total + edge.weight, 0),
    geometry,
  };
}

function segmentId(first: string, second: string): string {
  return first < second ? `${first}|${second}` : `${second}|${first}`;
}

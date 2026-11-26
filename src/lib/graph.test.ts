import { describe, expect, it } from "vitest";
import { bellmanFord, compressRoadGraph, createRoadGraph, dijkstra, expandPath } from "./graph";
import { buildNearbyData } from "./openstreetmap";
import type { RoadEdge, RoadNode } from "../types";

const nodes: RoadNode[] = [
  { id: "A", lat: 0, lon: 0 },
  { id: "B", lat: 0, lon: 1 },
  { id: "C", lat: 0, lon: 2 },
  { id: "D", lat: 1, lon: 1 },
];

const edges: RoadEdge[] = [
  { from: "A", to: "B", weight: 5 },
  { from: "B", to: "C", weight: 5 },
  { from: "A", to: "D", weight: 2 },
  { from: "D", to: "C", weight: 1 },
];

describe("road graph shortest paths", () => {
  it("finds the minimum-distance route with both algorithms", () => {
    const graph = createRoadGraph(nodes, edges);

    expect(dijkstra(graph, "A", "C")).toMatchObject({ path: ["A", "D", "C"], distanceMeters: 3 });
    expect(bellmanFord(graph, "A", "C")).toMatchObject({ path: ["A", "D", "C"], distanceMeters: 3 });
  });

  it("respects one-way edges and reports unreachable destinations", () => {
    const graph = createRoadGraph(nodes, edges);

    expect(dijkstra(graph, "C", "A")).toBeNull();
    expect(bellmanFord(graph, "C", "A")).toBeNull();
  });

  it("returns a zero-length route when start and destination snap to the same road node", () => {
    const graph = createRoadGraph(nodes, edges);

    expect(dijkstra(graph, "A", "A")).toMatchObject({ path: ["A"], distanceMeters: 0 });
    expect(bellmanFord(graph, "A", "A")).toMatchObject({ path: ["A"], distanceMeters: 0 });
  });

  it("contracts degree-two road points while preserving one-way direction and drawable geometry", () => {
    const chainNodes: RoadNode[] = [
      { id: "A", lat: 0, lon: 0 },
      { id: "B", lat: 0, lon: 1 },
      { id: "C", lat: 0, lon: 2 },
      { id: "D", lat: 0, lon: 3 },
    ];
    const chainEdges: RoadEdge[] = [
      { from: "A", to: "B", weight: 1 },
      { from: "B", to: "C", weight: 1 },
      { from: "C", to: "D", weight: 1 },
    ];
    const graph = compressRoadGraph(chainNodes, chainEdges);

    expect([...graph.nodes.keys()]).toEqual(["A", "D"]);
    expect(dijkstra(graph, "A", "D")).toMatchObject({ path: ["A", "D"], distanceMeters: 3 });
    expect(dijkstra(graph, "D", "A")).toBeNull();
    expect(expandPath(graph, ["A", "D"])).toEqual([
      { lat: 0, lon: 0 },
      { lat: 0, lon: 1 },
      { lat: 0, lon: 2 },
      { lat: 0, lon: 3 },
    ]);
  });

  it("keeps crossing roads disconnected when OpenStreetMap uses distinct intersection node IDs", () => {
    const data = buildNearbyData(
      [
        {
          id: 1,
          type: "way",
          nodes: [1, 2, 3],
          geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 0, lon: 2 }],
          tags: { highway: "residential" },
        },
        {
          id: 2,
          type: "way",
          nodes: [4, 5, 6],
          geometry: [{ lat: 0, lon: 0 }, { lat: 0, lon: 1 }, { lat: 0, lon: 2 }],
          tags: { highway: "residential" },
        },
      ],
      { lat: 0, lon: 0 },
    );

    expect(data.graph.nodes.size).toBe(4);
    expect(dijkstra(data.graph, "osm-1", "osm-6")).toBeNull();
  });
});

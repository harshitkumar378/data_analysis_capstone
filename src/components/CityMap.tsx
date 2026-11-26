import { useEffect } from "react";
import L from "leaflet";
import { CircleMarker, MapContainer, Marker, Polyline, Popup, TileLayer, useMap } from "react-leaflet";
import MarkerClusterGroup from "react-leaflet-cluster";
import { expandPath } from "../lib/graph";
import type { Coordinates, Place, RoadGraph } from "../types";

interface CityMapProps {
  origin: Coordinates;
  places: Place[];
  graph: RoadGraph;
  routeIds: string[];
  selectedPlaceId: string;
  onSelectPlace: (id: string) => void;
}

const serviceColors: Record<string, string> = {
  hospital: "#fb7185",
  clinic: "#f59e0b",
  doctors: "#f59e0b",
  pharmacy: "#10b981",
  police: "#3b82f6",
  fire_station: "#fb7185",
  school: "#8b5cf6",
  university: "#8b5cf6",
  bus_station: "#06b6d4",
  fuel: "#f59e0b",
  bank: "#94a3b8",
};

function MapController({ origin, routeIds, graph }: Pick<CityMapProps, "origin" | "routeIds" | "graph">) {
  const map = useMap();

  useEffect(() => {
    if (routeIds.length > 1) {
      const points = routeIds
        .map((id) => graph.nodes.get(id))
        .filter((node): node is NonNullable<typeof node> => Boolean(node))
        .map((node) => [node.lat, node.lon] as [number, number]);
      if (points.length > 1) {
        map.fitBounds(L.latLngBounds(points), { padding: [70, 70], maxZoom: 15 });
        return;
      }
    }
    map.setView([origin.lat, origin.lon], 14, { animate: true });
  }, [graph, map, origin, routeIds]);

  return null;
}

function placeIcon(place: Place, selected: boolean, index: number): L.DivIcon {
  const color = serviceColors[place.category] ?? "#66756f";
  const letter = place.category === "hospital" ? "H" : place.category === "pharmacy" ? "+" : place.category.charAt(0).toUpperCase();
  return L.divIcon({
    className: "service-pin-wrap",
    html: `<span class="service-pin${selected ? " service-pin-selected" : ""}" style="--pin-color:${color};animation-delay:${Math.min(index * 28, 420)}ms"><span>${letter}</span></span>`,
    iconSize: [30, 36],
    iconAnchor: [15, 32],
    popupAnchor: [0, -30],
  });
}

function clusterIcon(cluster: L.MarkerCluster): L.DivIcon {
  const count = cluster.getChildCount();
  const size = count >= 100 ? "large" : count >= 10 ? "medium" : "small";
  return L.divIcon({
    html: `<span>${count.toLocaleString()}</span>`,
    className: `service-cluster service-cluster-${size}`,
    iconSize: L.point(44, 44),
  });
}

const userIcon = L.divIcon({
  className: "user-pin-wrap",
  html: '<span class="user-pin"><span></span></span>',
  iconSize: [30, 30],
  iconAnchor: [15, 15],
});

export function CityMap({ origin, places, graph, routeIds, selectedPlaceId, onSelectPlace }: CityMapProps) {
  const routeCoordinates = expandPath(graph, routeIds);
  const destination = places.find((place) => place.id === selectedPlaceId);
  const route = routeCoordinates.length > 0
    ? [
        [origin.lat, origin.lon] as [number, number],
        ...routeCoordinates.map((point) => [point.lat, point.lon] as [number, number]),
        ...(destination ? [[destination.lat, destination.lon] as [number, number]] : []),
      ]
    : [];

  return (
    <MapContainer center={[origin.lat, origin.lon]} zoom={14} scrollWheelZoom className="city-map">
      <MapController origin={origin} routeIds={routeIds} graph={graph} />
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
        maxZoom={19}
      />
      {route.length > 1 && (
        <>
          <Polyline positions={route} pathOptions={{ color: "#06b6d4", weight: 10, opacity: 0.18, className: "route-glow" }} />
          <Polyline positions={route} pathOptions={{ color: "#10b981", weight: 4, opacity: 0.96, className: "route-line" }} />
        </>
      )}
      <MarkerClusterGroup
        chunkedLoading
        showCoverageOnHover={false}
        spiderfyOnMaxZoom
        maxClusterRadius={40}
        disableClusteringAtZoom={17}
        iconCreateFunction={clusterIcon}
      >
        {places.map((place, index) => (
          <Marker
            key={place.id}
            position={[place.lat, place.lon]}
            icon={placeIcon(place, place.id === selectedPlaceId, index)}
            eventHandlers={{ click: () => onSelectPlace(place.id) }}
          >
            <Popup>
              <div className="map-popup">
                <strong>{place.name}</strong>
                <span>{place.category.replaceAll("_", " ")}</span>
              </div>
            </Popup>
          </Marker>
        ))}
      </MarkerClusterGroup>
      <CircleMarker
        center={[origin.lat, origin.lon]}
        radius={15}
        pathOptions={{ color: "#06b6d4", weight: 2, fillOpacity: 0.14 }}
        interactive={false}
      />
      <Marker position={[origin.lat, origin.lon]} icon={userIcon} zIndexOffset={1000}>
        <Popup>
          <div className="map-popup">
            <strong>Your location</strong>
            <span>Used to request nearby OpenStreetMap data; not stored by Wayfinder.</span>
          </div>
        </Popup>
      </Marker>
    </MapContainer>
  );
}

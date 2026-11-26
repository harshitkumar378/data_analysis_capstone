import { useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowDownUp,
  ArrowRight,
  Check,
  ChevronDown,
  Compass,
  Crosshair,
  Gauge,
  Hospital,
  LoaderCircle,
  MapPin,
  Navigation,
  Route,
  Search,
  ShieldCheck,
  Siren,
  Waypoints,
  X,
  type LucideIcon,
} from "lucide-react";
import type { FormEvent } from "react";
import { CityMap } from "./components/CityMap";
import { bellmanFord, dijkstra, nearestRoadNode } from "./lib/graph";
import { loadNearbyData, locateUser, reverseGeocode, searchLocation } from "./lib/openstreetmap";
import type { LocationData, NearbyData, RoutingResult } from "./types";

type Algorithm = "dijkstra" | "bellman-ford";

const algorithmNames: Record<Algorithm, string> = {
  dijkstra: "Dijkstra",
  "bellman-ford": "Bellman–Ford",
};

const categoryLabels: Record<string, string> = {
  hospital: "Hospital",
  clinic: "Clinic",
  doctors: "Doctor",
  pharmacy: "Pharmacy",
  police: "Police",
  fire_station: "Fire station",
  school: "School",
  university: "University",
  bus_station: "Bus station",
  fuel: "Fuel",
  bank: "Bank",
};

function App() {
  const [origin, setOrigin] = useState<{ lat: number; lon: number } | null>(null);
  const [location, setLocation] = useState<LocationData | null>(null);
  const [data, setData] = useState<NearbyData | null>(null);
  const [selectedPlaceId, setSelectedPlaceId] = useState("");
  const [algorithm, setAlgorithm] = useState<Algorithm>("dijkstra");
  const [results, setResults] = useState<Record<Algorithm, RoutingResult | null>>({
    dijkstra: null,
    "bellman-ford": null,
  });
  const [isLoading, setIsLoading] = useState(false);
  const [isRouting, setIsRouting] = useState(false);
  const [error, setError] = useState("");
  const [searchText, setSearchText] = useState("");

  const places = data?.places ?? [];
  const selectedPlace = places.find((place) => place.id === selectedPlaceId) ?? null;
  const activeResult = results[algorithm];

  const nearbyCounts = useMemo(() => {
    const categories = new Set(places.map((place) => place.category));
    return categories.size;
  }, [places]);

  async function loadLocation(coordinates: { lat: number; lon: number }) {
    setOrigin(coordinates);
    setLocation(null);
    setData(null);
    setSelectedPlaceId("");
    setResults({ dijkstra: null, "bellman-ford": null });
    setError("");
    setIsLoading(true);

    const [locationResult, nearbyResult] = await Promise.allSettled([
      reverseGeocode(coordinates),
      loadNearbyData(coordinates),
    ]);

    if (locationResult.status === "fulfilled") setLocation(locationResult.value);
    if (nearbyResult.status === "fulfilled") {
      setData(nearbyResult.value);
      setSelectedPlaceId(nearbyResult.value.places[0]?.id ?? "");
    }

    const failures = [locationResult, nearbyResult]
      .filter((result): result is PromiseRejectedResult => result.status === "rejected")
      .map((result) => (result.reason instanceof Error ? result.reason.message : "Unable to load location data."));
    setError(failures.join(" "));
    setIsLoading(false);
  }

  async function handleLocate() {
    setIsLoading(true);
    setError("");
    try {
      await loadLocation(await locateUser());
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to access your location.");
      setIsLoading(false);
    }
  }

  async function handleSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!searchText.trim()) return;
    setError("");
    setIsLoading(true);
    try {
      await loadLocation(await searchLocation(searchText.trim()));
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Unable to find that place.");
      setIsLoading(false);
    }
  }

  useEffect(() => {
    if (!origin || !data || !selectedPlace) {
      setResults({ dijkstra: null, "bellman-ford": null });
      return;
    }

    const startNode = nearestRoadNode(data.graph, origin);
    const endNode = nearestRoadNode(data.graph, selectedPlace);
    if (!startNode || !endNode) return;

    setIsRouting(true);
    const timer = window.setTimeout(() => {
      const dijkstraResult = dijkstra(data.graph, startNode.id, endNode.id);
      const bellmanResult = bellmanFord(data.graph, startNode.id, endNode.id);
      setResults({ dijkstra: dijkstraResult, "bellman-ford": bellmanResult });
      setIsRouting(false);
    }, 20);

    return () => window.clearTimeout(timer);
  }, [data, origin, selectedPlace]);

  const serviceIcon = selectedPlace?.category === "hospital" ? Hospital : selectedPlace?.category === "police" ? ShieldCheck : Siren;
  const DestinationIcon = serviceIcon;

  return (
    <main className="app-shell">
      <header className="topbar">
        <a className="brand" href="#" aria-label="Wayfinder home">
          <span className="brand-mark"><Waypoints size={20} strokeWidth={2.2} /></span>
          <span>wayfinder<span className="brand-period">.</span></span>
        </a>
        <div className="topbar-center"><span className="live-dot" /> CITY ROUTE INTELLIGENCE</div>
        <div className="topbar-right">
          <span className="privacy-chip"><ShieldCheck size={14} /> Private by design</span>
        </div>
      </header>

      <section className="page-heading">
        <div>
          <div className="eyebrow"><span className="eyebrow-line" /> SMART CITY ROUTE OPTIMIZATION</div>
          <h1>Find your way to <span>what matters.</span></h1>
          <p>Real roads. Nearby essential services. The shortest route, calculated two ways.</p>
        </div>
        {location && (
          <div className="location-badge">
            <span className="location-badge-icon"><MapPin size={16} /></span>
            <span><strong>{location.city}</strong><small>{location.state}</small></span>
            <ChevronDown size={15} className="location-chevron" />
          </div>
        )}
      </section>

      {!origin ? (
        <section className="welcome-panel">
          <div className="welcome-copy">
            <span className="welcome-icon"><Compass size={22} /></span>
            <span className="eyebrow">YOUR CITY, MAPPED</span>
            <h2>Start with your location.</h2>
            <p>We’ll find the roads and essential services around you, then build a real street-network graph to calculate your route.</p>
            <button className="primary-button" onClick={handleLocate} disabled={isLoading}>
              {isLoading ? <LoaderCircle size={17} className="spin" /> : <Crosshair size={17} />}
              {isLoading ? "Finding your location…" : "Use my location"}
              {!isLoading && <ArrowRight size={16} />}
            </button>
            <div className="privacy-note"><ShieldCheck size={14} /> Your browser asks permission first. Coordinates go to OpenStreetMap to load data and aren’t stored by this app.</div>
            {error && <div className="error-message"><X size={15} />{error}</div>}
          </div>
          <div className="welcome-divider"><span>OR</span></div>
          <form className="search-panel" onSubmit={handleSearch}>
            <span className="eyebrow">EXPLORE AN AREA</span>
            <h3>Search a city or address</h3>
            <p>Want to explore another place? Enter a location to get started.</p>
            <div className="mini-map-preview" aria-hidden="true">
              <svg viewBox="0 0 360 118" role="presentation">
                <path className="preview-road" d="M-8 22 82 48 137 20 192 44 263 18 372 45" />
                <path className="preview-road" d="m-4 86 83-30 71 27 68-32 73 25 77-27" />
                <path className="preview-road" d="m69-10 23 48-15 47 22 43M184-12l-2 40 23 42-7 54M302-10l-18 33 12 53-18 48" />
                <path className="preview-route" d="M79 55c34-25 46-17 73 8s41 10 54-3 32-19 64 6" />
              </svg>
              <span className="preview-pin preview-pin-start"><i /></span>
              <span className="preview-pin preview-pin-stop"><i /></span>
              <span className="preview-pin preview-pin-hospital">H</span>
              <span className="preview-map-label"><span /> ROUTE GRAPH PREVIEW</span>
            </div>
            <label className="search-field">
              <Search size={17} />
              <input
                value={searchText}
                onChange={(event) => setSearchText(event.target.value)}
                placeholder="e.g. Pune, Maharashtra"
                aria-label="Search a city or address"
              />
            </label>
            <button className="secondary-button" type="submit" disabled={isLoading || !searchText.trim()}>
              Explore this area <ArrowRight size={15} />
            </button>
            <div className="data-credit">Map &amp; place data © OpenStreetMap contributors</div>
          </form>
        </section>
      ) : (
        <>
          <section className="metrics-row" aria-label="Area overview">
            <Metric icon={Waypoints} label="ROAD NODES" value={data ? data.graph.nodes.size.toLocaleString() : "—"} detail="Connected intersections" />
            <Metric icon={MapPin} label="PLACES FOUND" value={data ? places.length.toString() : "—"} detail={`${nearbyCounts} service categories`} />
            <Metric icon={Route} label="ROUTE DISTANCE" value={activeResult ? formatDistance(activeResult.distanceMeters) : "—"} detail={activeResult ? "Shortest road distance" : "Choose a destination"} />
            <Metric icon={Gauge} label="ALGORITHM" value={algorithmNames[algorithm]} detail={activeResult ? `${activeResult.durationMs.toFixed(2)} ms compute time` : "Ready to calculate"} />
          </section>

          <section className="workspace">
            <aside className="control-panel">
              <div className="panel-title-row">
                <div>
                  <span className="eyebrow">ROUTE PLANNER</span>
                  <h2>Plan a journey</h2>
                </div>
                <span className="online-indicator"><span /> LIVE</span>
              </div>

              <div className="route-endpoints">
                <div className="endpoint">
                  <span className="endpoint-dot origin-dot" />
                  <div><small>STARTING POINT</small><strong>Your location</strong></div>
                  <Navigation size={16} className="endpoint-icon" />
                </div>
                <div className="endpoint-connector" />
                <label className="endpoint destination-endpoint">
                  <span className="endpoint-dot destination-dot" />
                  <div className="destination-field">
                    <small>DESTINATION</small>
                    <select
                      value={selectedPlaceId}
                      onChange={(event) => setSelectedPlaceId(event.target.value)}
                      aria-label="Choose a destination"
                    >
                      <option value="">Select a nearby service</option>
                      {places.map((place) => (
                        <option key={place.id} value={place.id}>
                          {place.name} · {categoryLabels[place.category] ?? place.category}
                        </option>
                      ))}
                    </select>
                  </div>
                  <ArrowDownUp size={16} className="endpoint-icon" />
                </label>
              </div>

              {error && <div className="inline-error"><X size={14} />{error}</div>}
              {isLoading && (
                <div className="loading-card">
                  <LoaderCircle size={18} className="spin" />
                  <span><strong>Mapping your area</strong><small>Finding real roads and nearby places…</small></span>
                </div>
              )}
              {data && places.length === 0 && (
                <div className="empty-card">No mapped essential services were found within 2.5 km. Try a nearby city or address.</div>
              )}

              <div className="section-rule" />
              <div className="section-label"><span>ROUTE ALGORITHM</span><span className="info-dot">i</span></div>
              <div className="algorithm-switch" role="group" aria-label="Select route algorithm">
                {(["dijkstra", "bellman-ford"] as Algorithm[]).map((value) => (
                  <button
                    key={value}
                    className={algorithm === value ? "algorithm-option active" : "algorithm-option"}
                    onClick={() => setAlgorithm(value)}
                    aria-pressed={algorithm === value}
                  >
                    {algorithm === value && <Check size={14} />}
                    {algorithmNames[value]}
                  </button>
                ))}
              </div>
              <div className="algorithm-description">
                {algorithm === "dijkstra"
                  ? "Efficiently explores outward from your location to find the shortest path."
                  : "Checks all road connections iteratively to verify the shortest path."}
              </div>

              <div className="section-rule" />
              <div className="section-label"><span>ROUTE SUMMARY</span><Activity size={15} /></div>
              {isRouting ? (
                <div className="route-loading"><LoaderCircle size={16} className="spin" /> Comparing both algorithms…</div>
              ) : activeResult && selectedPlace ? (
                <div className="route-summary">
                  <div className="summary-destination">
                    <span className="summary-icon"><DestinationIcon size={17} /></span>
                    <span><small>ROUTE TO</small><strong>{selectedPlace.name}</strong></span>
                  </div>
                  <div className="summary-stats">
                    <div><strong>{formatDistance(activeResult.distanceMeters)}</strong><small>ROAD DISTANCE</small></div>
                    <div><strong>{activeResult.path.length.toLocaleString()}</strong><small>ROAD NODES</small></div>
                  </div>
                  <div className="comparison-note">
                    <Check size={14} />
                    <span>
                      {algorithmNames[algorithm]} found the shortest route in {activeResult.durationMs.toFixed(2)} ms.
                    </span>
                  </div>
                  <div className="comparison-row">
                    <span>Dijkstra</span><strong>{formatDistance(results.dijkstra?.distanceMeters)}</strong>
                    <span>Bellman–Ford</span><strong>{formatDistance(results["bellman-ford"]?.distanceMeters)}</strong>
                  </div>
                </div>
              ) : (
                <div className="route-placeholder">
                  <Route size={17} />
                  <span>{selectedPlace ? "No drivable route connects these points." : "Choose a destination to calculate its route."}</span>
                </div>
              )}

              <div className="section-rule" />
              <div className="places-heading">
                <div className="section-label"><span>NEARBY PLACES</span><span className="place-count">{places.length}</span></div>
                <span className="places-caption">Every service is mapped. Click a numbered cluster to zoom in.</span>
              </div>
              <div className="places-list">
                {places.slice(0, 5).map((place) => (
                  <button
                    className={`place-row${place.id === selectedPlaceId ? " selected" : ""}`}
                    key={place.id}
                    onClick={() => setSelectedPlaceId(place.id)}
                  >
                    <span className={`place-symbol symbol-${place.category}`}><MapPin size={15} /></span>
                    <span className="place-name"><strong>{place.name}</strong><small>{categoryLabels[place.category] ?? place.category}</small></span>
                    {place.id === selectedPlaceId ? <span className="selected-tag">ROUTE</span> : <ArrowRight size={14} className="place-arrow" />}
                  </button>
                ))}
                {places.length > 5 && <div className="more-places">+ {places.length - 5} more nodes highlighted on the map</div>}
                {places.length === 0 && !isLoading && <div className="more-places">Nearby places will appear here.</div>}
              </div>

              <button className="change-location-button" onClick={() => { setOrigin(null); setLocation(null); setData(null); setError(""); }}>
                <Crosshair size={15} /> Change location
              </button>
            </aside>

            <div className="map-panel">
              <div className="map-header">
                <div className="map-title">
                  <span className="map-live-dot" />
                  <span><strong>{location?.city ?? "Local area"}</strong><small>{location?.state ?? "Finding state…"}{location?.country ? `, ${location.country}` : ""}</small></span>
                </div>
                <div className="map-legend">
                  <span><i className="legend-origin" /> YOU</span>
                  <span><i className="legend-place" /> SERVICES</span>
                  <span><i className="legend-route" /> ROUTE</span>
                </div>
              </div>
              {data ? (
                <CityMap
                  origin={origin}
                  places={places}
                  graph={data.graph}
                  routeIds={activeResult?.path ?? []}
                  selectedPlaceId={selectedPlaceId}
                  onSelectPlace={setSelectedPlaceId}
                />
              ) : (
                <div className="map-loading">
                  <LoaderCircle size={25} className={isLoading ? "spin" : ""} />
                  <strong>{isLoading ? "Preparing your map…" : "Map data is unavailable"}</strong>
                  <span>{isLoading ? "Loading OpenStreetMap roads and local services" : "The map-data servers may be busy. Retry in a moment or search for another location."}</span>
                  {!isLoading && origin && (
                    <button className="secondary-button map-retry-button" onClick={() => void loadLocation(origin)}>
                      <Activity size={15} /> Retry map data
                    </button>
                  )}
                </div>
              )}
              <div className="map-footer">
                <span><MapPin size={13} /> {data ? `${places.length} service nodes · 2.5 km radius` : "Map will appear after location data loads"}</span>
                <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">© OpenStreetMap contributors</a>
              </div>
            </div>
          </section>
        </>
      )}
      <footer className="app-footer">
        <span>Built on real, open street data</span>
        <span><span className="footer-dot" /> Dijkstra + Bellman–Ford</span>
        <span>OpenStreetMap · distance-weighted road graph</span>
      </footer>
    </main>
  );
}

function Metric({ icon: Icon, label, value, detail }: { icon: LucideIcon; label: string; value: string; detail: string }) {
  return (
    <article className="metric-card">
      <span className="metric-icon"><Icon size={16} /></span>
      <div className="metric-text"><span>{label}</span><strong>{value}</strong><small>{detail}</small></div>
    </article>
  );
}

function formatDistance(meters: number | undefined): string {
  if (meters === undefined || !Number.isFinite(meters)) return "—";
  return meters >= 1000 ? `${(meters / 1000).toFixed(2)} km` : `${Math.round(meters)} m`;
}

export default App;

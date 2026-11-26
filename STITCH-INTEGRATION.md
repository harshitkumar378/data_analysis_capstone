# Stitch hybrid UI integration notes

This project applies a hybrid visual direction from the four supplied Google Stitch explorations:

- Main dashboard: overall information hierarchy and route-planning workspace.
- 3D topography: dark map presentation and subtle contour-line overlay. The underlying interactive map remains Leaflet (not a 3D terrain renderer).
- Live animated UI: ambient cyan/blue/violet light blooms, live-status indicators, route and hover emphasis.
- Particle burst UI: restrained atmospheric glow and motion accents rather than a full-screen particle simulation.

## Functionality intentionally preserved

The existing React/TypeScript application logic, Dijkstra and Bellman-Ford implementations, OpenStreetMap geocoding/Overpass data loading, Leaflet markers/clustering, destination selection, route calculations, and comparison metrics are retained. The integration changes styling and map presentation; it does not replace the routing engine.

## Run locally

```bash
npm install
npm run dev
```

## Validation

TypeScript project compilation (`tsc -b`) passed in the integration environment. The bundled `node_modules` from the uploaded archive was platform-incomplete (missing Rolldown native bindings), so Vitest and Vite production build could not be run here. Reinstall dependencies on the target machine with `npm install`, then run:

```bash
npm test
npm run build
```

The map now uses CARTO's dark raster basemap with OpenStreetMap and CARTO attribution. Internet access is required for map tiles and OpenStreetMap data services.

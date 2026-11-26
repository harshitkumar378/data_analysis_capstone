# Wayfinder — Smart City Route Optimization

Wayfinder is a location-aware route-planning web app built around the capstone problem: represent a city road network as a weighted directed graph, then compare Dijkstra's and Bellman–Ford's shortest-path algorithms.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite. Browser geolocation requires the user's permission and a secure context; `localhost` is supported for local development. You can also search for a city or address without sharing device location.

## What the app does

- Reverse-geocodes a chosen location to show its city, state, and country.
- Loads drivable OpenStreetMap road ways and mapped essential services within 2.5 km of the chosen point.
- Creates a directed road graph weighted by segment distance in meters, preserves OpenStreetMap junction IDs and one-way directions, and contracts ordinary degree-two road points to keep dense city networks efficient.
- Snaps the start and selected service to nearby road nodes, calculates both shortest routes, and draws the selected route on the map.
- Highlights every returned service node, clusters overlapping markers until users zoom in, and reports graph size, route distance, path length, and algorithm execution time.

## Data and assumptions

Map tiles, road/place data, and geocoding are provided by OpenStreetMap services (the standard tile service, Overpass API, and Nominatim). An internet connection is required. Public endpoints can rate-limit or be temporarily unavailable, in which case the app displays an error instead of substituting sample data.

This prototype uses the selected point's surrounding neighborhood rather than downloading an entire state-sized road network. Road weights represent distance, not live traffic or estimated travel time. The graph follows mapped one-way tags but does not model turn restrictions, closures, accessibility, or traffic. For production or emergency dispatch, use a hosted routing/data provider with current traffic, service guarantees, and operational review.

Location is requested only after the user presses **Use my location**. Coordinates are sent to OpenStreetMap geocoding and data services to resolve the area and fetch the map; Wayfinder does not store them.

## Checks

```bash
npm test
npm run build
```

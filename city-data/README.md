# Lucknow GIS data

This folder separates source GIS data from generated game assets.

## Current state

`manifest.json` deliberately reports `source-configured-not-yet-extracted`. The repository currently contains a simplified runner route and procedural street props; it does not yet contain a verified city-wide road/building dataset. Do not label the current 3D environment as an exact Lucknow reconstruction.

## Data sources and reuse

- **Legacy core-city reference boundaries:** DataMeet's Lucknow municipal spatial-data collection, declared CC BY 4.0 unless the individual dataset says otherwise. Attribution: **Lucknow municipal spatial data by DataMeet India community**. The associated public planning map is dated January 2015; these six zones are a legacy extraction partition, not a verified current LDA development-area boundary.
- **Current planning reference:** LDA publishes Master Plan 2031 and revised conversion-plan downloads on its official [Master Plan Map page](https://ldalucknow.in/master-plan-map/). This project records that page as reference only; it has not copied or redistributed the map geometry because a reusable vector dataset and redistribution licence have not been established.
- **Roads, building footprints, water, parks and named POIs:** OpenStreetMap via Overpass. Attribution: **© OpenStreetMap contributors**; database licence: **ODbL 1.0**. Modified/combined database distributions must meet ODbL share-alike obligations.
- **Satellite/hybrid viewer:** MapTiler live iframe. It is view-only imagery under MapTiler's current plan and terms. Do not cache/repackage the imagery or derive the 3D mesh from it unless a separate licence expressly permits that use.

## Build

Run from the repository root:

```sh
npm run gis:build
npm run gis:validate
```

The builder downloads the DataMeet city/zone boundary GeoJSON, then queries the public Overpass API by legacy planning-zone bounding boxes and filters features to those polygons. It writes local generated district files under `city-data/generated/zone-*.geojson`, a generated manifest and a source attribution file. Generated OSM data is not checked in automatically: review feature coverage, ODbL distribution obligations, tile size and actual site matches before committing or distributing it.

The builder currently expects the published DataMeet boundary filenames and a valid Overpass service response. It supports `--skip-osm` for boundary-only setup and `--overpass-url` to select another compatible Overpass endpoint. It does not accept arbitrary saved extracts yet. Do not send repeated city-wide bulk requests to Overpass; the script serializes requests and applies backoff.

## Geometry confidence

- A footprint is an OSM-mapped outline, not a surveyed architectural model.
- Building height priority: OSM `height`, then `building:levels × 3.2m`, then a visibly marked estimated default by building type.
- Road width priority: OSM `width`, then an estimated width from `highway` class.
- Named mission sites are resolved from source feature tags. Missing or ambiguous matches remain flagged and are not assigned invented coordinates.
- Satellite imagery is never used as geometry input.

## Runtime

`city-coordinate.js` projects WGS84 lat/lon to local metre coordinates. `city-world.js` builds Three.js building and road meshes from GeoJSON. `district-streamer.js` loads/unloads generated zone chunks by distance. These modules are an isolated GIS foundation and are not wired into the runner scene yet; the existing six-stage campaign remains untouched.


## Active extraction run

The GIS extraction workflow is configured to run on updates to the GIS foundation branch. Generated files are build artifacts pending coverage, named-site, geometry and licence review; they are not treated as complete city coverage until that review passes.

# Project: Hanau Supermarket Building Analysis & Sales Area Estimation

## Role

Act as a senior GIS engineer, geospatial data scientist and full-stack software architect.

Your task is to build a fully functional application that identifies supermarkets and discount stores in Hanau, Germany, associates them with real building geometries, estimates their sales areas and calculates estimated annual revenue.

This must be a working application with real geospatial data processing. Do not build a mockup, use fake sample results, or hardcode supermarket locations.

---

# 1. Project objectives

For every supermarket and discounter in Hanau, determine:

1. Business name and address.
2. Geographic coordinates.
3. Business category and operator.
4. Associated building.
5. Building footprint area in square metres.
6. Approximate building height.
7. Estimated number of floors.
8. Estimated supermarket sales area (Verkaufsfläche).
9. Estimated annual sales revenue.
10. Estimated sales productivity (Umsatz je m² Verkaufsfläche).
11. Confidence level and explanation of the estimation.

The application must distinguish between actual measured data and calculated estimates.

The main objective is to produce a transparent, geographically accurate and reasonably defensible estimate of supermarket sales areas and revenues throughout Hanau.

---

# 2. Available geospatial datasets

I already have the following datasets:

- `Hanau-LoD2.gml`
- Hanau DOM1 GeoTIFF
- Hanau DGM1 GeoTIFF

First, inspect these files thoroughly.

Do not assume that the files have a particular schema, CRS, resolution or coordinate system. Inspect the actual metadata.

## 2.1 LoD2 GML

The file `Hanau-LoD2.gml` is expected to contain 3D building models.

Investigate:

- Whether it uses CityGML.
- CityGML version and namespaces.
- Building identifiers.
- Building geometries.
- Ground surfaces.
- Wall surfaces.
- Roof surfaces.
- Roof types and roof heights.
- Building attributes.
- Coordinate reference system.
- Whether geometries are valid.
- Whether the file contains the entire city or only a subset.

Determine whether the LoD2 dataset can replace ALKIS for our building footprint and height calculations.

Do not assume LoD2 and ALKIS contain identical information.

If the LoD2 dataset provides reliable building footprints, use it as the primary building geometry source.

If additional cadastral attributes or building information are required, investigate whether ALKIS should be added.

## 2.2 DOM1 and DGM1

DOM1 is the Digital Surface Model.

DGM1 is the Digital Terrain Model.

Use both datasets together.

Calculate:

    object_height = DOM1 - DGM1

This provides approximate object height above terrain.

Requirements:

- Inspect CRS and raster resolution.
- Inspect raster dimensions and nodata values.
- Check whether both datasets are spatially aligned.
- Handle different CRS and raster grids correctly.
- Use Rasterio and WarpedVRT where necessary.
- Do not load entire large rasters into memory unnecessarily.
- Process only relevant raster windows.
- Handle nodata values correctly.
- Never interpret vegetation heights as building heights without filtering.
- Calculate height statistics within actual building polygons.

For each building calculate:

- Minimum height.
- Mean height.
- Median height.
- 75th percentile.
- 90th percentile.
- 95th percentile.
- Maximum height.
- Valid pixel count.
- Percentage of pixels above selected height thresholds.

Use robust statistics instead of relying on maximum height.

Compare LoD2 heights with DOM1-DGM1 wherever possible.

Document discrepancies.

## 2.3 ALKIS

Investigate whether ALKIS is necessary.

The Hessian official geodata provider is HVBG.

Potential sources:

- https://www.gds.hessen.de/
- https://www.geoportal.hessen.de/

Investigate official WFS services and available building layers.

Do not invent API endpoints or layer names.

Only integrate ALKIS if it provides additional useful information.

---

# 3. Discover supermarkets in Hanau

Use OpenStreetMap and Overpass API.

Search within the administrative boundary of Hanau.

Relevant tags include:

    shop=supermarket
    shop=discount

Also investigate other relevant tags that might identify grocery stores.

Retrieve:

- OSM ID.
- Name.
- Brand.
- Operator.
- Shop category.
- Address.
- Coordinates.
- Opening hours, if available.
- Website, if available.

Avoid duplicate businesses.

A business can have multiple OSM objects, so implement duplicate detection based on location, name and geometry.

Do not invent missing information.

Allow manual correction of business names, operators and categories in the application.

---

# 4. Associate supermarkets with buildings

This is one of the most important parts of the project.

For each supermarket:

1. Retrieve its location and geometry.
2. Find nearby building polygons.
3. Identify the most likely associated building.
4. Calculate the spatial relationship.
5. Determine whether the supermarket occupies an entire building or only part of it.

Possible matching methods:

- Point-in-polygon.
- Polygon intersection.
- Distance between store location and building.
- Building centroid distance.
- Address matching.
- Manual confirmation.

Do not simply select the nearest building without considering geometry and distance.

A supermarket may occupy:

- An entire standalone building.
- Part of a larger retail building.
- A shopping centre.
- A mixed-use building.
- A building with several tenants.

Implement a confidence score for building associations.

Allow the user to manually correct the building association.

---

# 5. Estimate building footprint and sales area

Calculate the footprint area from actual building geometry.

Use an appropriate projected CRS in metres.

Do not calculate areas directly in longitude/latitude coordinates.

The building footprint is not necessarily equal to the supermarket sales area.

Implement a transparent estimation model.

Consider:

- Building footprint.
- Number of floors.
- Building use.
- Retail format.
- Supermarket operator.
- Parking and loading areas.
- Storage areas.
- Technical rooms.
- Office areas.
- Mixed-use buildings.
- Shopping centre structures.

For example, a standalone discount store may use most of its ground floor for retail, while a supermarket in a multi-tenant building may occupy only a portion.

Keep all assumptions configurable.

Do not pretend that the actual Verkaufsfläche is directly measurable from building footprints.

Provide:

- Minimum estimated sales area.
- Most likely estimated sales area.
- Maximum estimated sales area.
- Confidence level.
- Explanation of the calculation.

Make it possible to manually enter an officially known sales area.

Clearly distinguish manually verified values from automatic estimates.

---

# 6. Estimate annual revenue

Calculate estimated annual revenue using:

    annual_revenue = sales_area * annual_sales_per_sqm

Implement an operator-specific benchmark configuration.

Do not invent benchmark values or present unsupported figures as official statistics.

Investigate reliable public sources, including:

- Company annual reports.
- Retail industry reports.
- Published sales area and revenue figures.
- Official company information.
- Credible German retail market studies.

Store the following information for each benchmark:

- Operator.
- Source.
- Publication year.
- Revenue.
- Sales area.
- Calculated revenue per square metre.
- Geographic coverage.
- Methodology.
- Confidence.

Where exact operator-level productivity is unavailable, use configurable format-level assumptions.

Support different retail formats:

- Discount supermarket.
- Standard supermarket.
- Large supermarket.
- Hypermarket.
- Organic supermarket.
- Cash-and-carry, if relevant.

Calculate:

- Minimum annual revenue.
- Most likely annual revenue.
- Maximum annual revenue.

Clearly identify estimated figures.

Never confuse company-wide revenue with revenue generated by an individual store.

---

# 7. Technical architecture

Build a proper application.

Preferred architecture:

## Backend

Python 3.12+

FastAPI

Libraries:

- Rasterio
- NumPy
- Shapely
- GeoPandas
- PyProj
- Fiona
- GDAL
- CityGML-compatible XML processing library
- SQLAlchemy, if persistence is needed
- Pydantic

The backend is responsible for:

- Reading CityGML.
- Extracting building geometry.
- Processing DOM1 and DGM1.
- Calculating building heights.
- Querying OpenStreetMap.
- Associating businesses with buildings.
- Calculating building footprints.
- Estimating sales areas.
- Calculating revenue.
- Providing GeoJSON and REST API endpoints.

## Frontend

Angular with TypeScript.

Use:

- Angular standalone components.
- Angular Signals.
- Leaflet for maps.
- PrimeNG for UI components.
- ECharts for charts.

Build a professional GIS dashboard.

## Database

SQLite is optional.

Do not store raw raster pixels in SQLite.

Keep the original geospatial datasets on disk.

Use dynamic processing for raster analysis:

- Read only the required raster windows.
- Calculate statistics when requested.
- Cache results where useful.
- Avoid loading all raster data into RAM.

SQLite can store:

- Supermarket metadata.
- Building metadata.
- Business-building associations.
- Manual corrections.
- Benchmark sources.
- Calculated results.
- User settings.

Make the application usable without requiring SQLite for basic raster inspection.

No PostgreSQL.
No Docker requirement.

---

# 8. Frontend requirements

Build a complete dashboard with the following views.

## 8.1 Overview

Display:

- Total supermarkets.
- Total discount stores.
- Total estimated sales area.
- Total estimated annual revenue.
- Average sales productivity.
- Number of verified building associations.
- Number of uncertain associations.

## 8.2 Interactive map

Show:

- All supermarkets in Hanau.
- Associated building footprints.
- Building height information.
- Estimated sales area.
- Estimated revenue.

Use different visual styles for:

- Verified associations.
- Automatically matched buildings.
- Uncertain associations.
- Missing building associations.

Clicking a supermarket opens a detailed information panel.

Allow map filtering by operator, category and confidence.

## 8.3 Store list

Provide a searchable and sortable table.

Columns:

- Business name.
- Operator.
- Address.
- Category.
- Building footprint.
- Height.
- Estimated floors.
- Estimated sales area.
- Estimated annual revenue.
- Confidence.

Support filtering, sorting and CSV export.

## 8.4 Building details

When selecting a building, display:

- Building geometry.
- Footprint area.
- LoD2 height.
- DOM1/DGM1 height statistics.
- Roof information.
- Number of associated businesses.
- Building-store matching confidence.

## 8.5 Store details

Display:

- Business information.
- Building association.
- Footprint.
- Estimated floors.
- Sales area estimation.
- Revenue estimation.
- Productivity benchmark.
- Sources and assumptions.

Allow manual corrections.

## 8.6 Data inspection

Provide a page where I can inspect:

- Loaded files.
- CRS.
- Raster dimensions.
- Resolution.
- NoData values.
- CityGML building count.
- Valid and invalid geometries.
- Available attributes.
- Processing errors.

This page is important for debugging the GIS pipeline.

---

# 9. Backend API

Implement REST endpoints, for example:

    GET /api/health
    GET /api/datasets
    GET /api/datasets/inspect
    GET /api/buildings
    GET /api/buildings/{id}
    GET /api/buildings/{id}/height
    GET /api/buildings/{id}/footprint
    GET /api/stores
    GET /api/stores/{id}
    GET /api/stores/{id}/estimate
    GET /api/map/geojson
    POST /api/stores/{id}/association
    POST /api/stores/{id}/manual-estimate
    GET /api/export/csv

Implement proper request validation and error handling.

Use GeoJSON for map geometries.

Support bounding-box queries to avoid returning the entire city unnecessarily.

Document all endpoints using FastAPI OpenAPI.

---

# 10. Estimation methodology

Make the calculation model transparent.

For example:

    footprint_area = polygon.area

    estimated_building_height = robust_height_statistics

    estimated_floors = estimate_from_height_and_roof_geometry

    estimated_gross_floor_area =
        footprint_area * estimated_floors

    estimated_sales_area =
        estimated_gross_floor_area * retail_area_factor

    estimated_revenue =
        estimated_sales_area * sales_productivity

These are initial calculation concepts, not fixed universal formulas.

Improve the methodology based on the actual available data.

Avoid double counting when several supermarkets share one building.

Do not count parking areas as sales areas.

Use separate assumptions for single-storey discount buildings and multi-storey mixed-use buildings.

Every estimate must retain its calculation inputs and assumptions.

---

# 11. Data processing and performance

The application must handle real geospatial data efficiently.

Requirements:

- Do not load all raster pixels into RAM.
- Use Rasterio windowed reads.
- Align DOM1 and DGM1 when necessary.
- Use spatial indexing for building queries.
- Use GeoPandas/Shapely efficiently.
- Cache expensive calculations.
- Avoid repeatedly parsing the complete CityGML file for individual requests.
- Support large GML files.
- Provide progress information for long-running imports.
- Handle malformed geometries and missing attributes.
- Keep the original datasets unchanged.

If parsing the CityGML file is expensive, implement a one-time extraction/indexing process for building geometries. This is different from storing raw raster pixels.

---

# 12. Project structure

Create a clean project structure similar to:

    hanau-retail-analysis/
    ├── backend/
    │   ├── app/
    │   │   ├── api/
    │   │   ├── core/
    │   │   ├── gis/
    │   │   ├── services/
    │   │   ├── models/
    │   │   └── main.py
    │   ├── tests/
    │   └── requirements.txt
    ├── frontend/
    │   └── Angular application
    ├── data/
    │   ├── citygml/
    │   ├── raster/
    │   └── processed/
    ├── docs/
    │   ├── ARCHITECTURE.md
    │   ├── DATA_SOURCES.md
    │   ├── ESTIMATION_METHODOLOGY.md
    │   └── API.md
    ├── scripts/
    ├── README.md
    └── start.ps1

Do not commit large source datasets into Git.

Allow data paths to be configured through environment variables or a configuration file.

---

# 13. Testing

Create real tests for:

- CityGML parsing.
- CRS detection.
- Geometry validity.
- Footprint area calculations.
- Raster alignment.
- DOM1-DGM1 height calculations.
- Polygon-based raster extraction.
- Building-store association.
- Sales area estimation.
- Revenue calculations.
- API endpoints.

Use small synthetic test datasets where necessary.

Also provide an integration test that works with the actual Hanau data when available.

---

# 14. Development workflow

Work in the following order.

### Phase 1: Inspect actual datasets

Before implementing the complete application:

1. Locate the provided files.
2. Inspect `Hanau-LoD2.gml`.
3. Inspect DOM1.
4. Inspect DGM1.
5. Determine the coordinate reference systems.
6. Determine whether LoD2 provides suitable building footprints.
7. Identify whether ALKIS is still required.
8. Write a dataset inspection report.

Do not skip this phase.

### Phase 2: Build the GIS processing backend

Implement:

- CityGML parser.
- Building geometry extraction.
- Raster processing.
- Height statistics.
- Footprint calculations.
- Spatial indexing.
- OSM supermarket discovery.
- Building-store association.

Verify the results against real Hanau data.

### Phase 3: Build the estimation engine

Implement configurable assumptions and transparent calculations.

### Phase 4: Build the Angular frontend

Implement the dashboard, interactive map, store list and detail pages.

### Phase 5: Integration and validation

Connect everything.

Test using actual data.

Fix errors rather than hiding them.

### Phase 6: Documentation and startup

Provide complete documentation and simple startup scripts.

---

# 15. Important development rules

1. Do not build a static mockup.
2. Do not fabricate real-world data.
3. Do not hardcode estimated store results.
4. Do not assume ALKIS is necessary until inspecting LoD2.
5. Do not assume DOM1 and DGM1 are aligned.
6. Do not treat DOM1-DGM1 as building height without polygon filtering.
7. Do not equate building footprint with sales area.
8. Do not present estimates as official figures.
9. Do not put raster pixels into SQLite.
10. Do not require Docker.
11. Do not leave major features as TODOs.
12. Do not silently ignore processing errors.
13. Prefer complete, working implementations over simplified demonstrations.

If a data source is unavailable, explain the limitation and implement the rest of the system.

Do not stop after writing an architecture document or a few example files.

The final deliverable must be a complete, runnable application.

---

# 16. Final deliverables

Provide:

1. Complete backend source code.
2. Complete Angular frontend.
3. Dataset inspection tools.
4. GIS processing pipeline.
5. Sales area and revenue estimation engine.
6. Interactive map.
7. Documentation.
8. Automated tests.
9. Windows PowerShell startup scripts.
10. Example configuration.
11. A clear guide explaining where to place the GML and GeoTIFF files.

The application must start locally on Windows 11.

Use real data whenever available and clearly label any unavailable or estimated information.

Start by inspecting the existing datasets, then implement the application systematically.
import {useEffect, useRef} from 'react';
import L from 'leaflet';
import {
  formatDepth,
  formatKstDateTime,
  formatMagnitude,
  getDepthCategory,
  getMagnitudeRadius,
  type EarthquakeItem,
} from '../lib/usgsEarthquakes';
import {
  PLATE_BOUNDARY_CATEGORIES,
  PLATE_BOUNDARY_ORDER,
  type LoadedPlateBoundaries,
  type PlateBoundaryCategoryKey,
  type PlateBoundaryFeature,
  type PlateBoundaryProperties,
} from '../lib/plateBoundaries';

export interface MapViewState {
  lat: number;
  lng: number;
  zoom: number;
}

export interface MapFocusRequest {
  id: string;
  seq: number;
}

interface WorldMapProps {
  initialCenter: [number, number];
  initialZoom: number;
  earthquakes: EarthquakeItem[];
  selectedEarthquakeId: string | null;
  focusRequest?: MapFocusRequest | null;
  onSelectEarthquake?: (earthquake: EarthquakeItem) => void;
  plateBoundaries: LoadedPlateBoundaries | null;
  showPlateBoundaries: boolean;
  visiblePlateCategories: Record<PlateBoundaryCategoryKey, boolean>;
  onSelectPlateBoundary?: (boundary: PlateBoundaryProperties) => void;
  onViewChange?: (view: MapViewState) => void;
  mapInstanceRef?: React.MutableRefObject<L.Map | null>;
}

const MIN_ZOOM = 2;
const ZOOM_SNAP = 1;
const MAX_ZOOM = 18;
const OSM_TILE_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap contributors</a>';

const PLATE_BOUNDARIES_PANE = 'plateBoundariesPane';
const EARTHQUAKES_PANE = 'earthquakesPane';

function getMarkerStyle(
  eq: EarthquakeItem,
  isSelected: boolean,
): L.CircleMarkerOptions {
  const depthInfo = getDepthCategory(eq.depthKm);
  const radius = getMagnitudeRadius(eq.mag);

  if (isSelected) {
    return {
      pane: EARTHQUAKES_PANE,
      radius,
      color: '#0f172a',
      weight: 3,
      opacity: 1,
      fillColor: depthInfo.fillColor,
      fillOpacity: 0.92,
    };
  }

  return {
    pane: EARTHQUAKES_PANE,
    radius,
    color: depthInfo.strokeColor,
    weight: 1.5,
    opacity: 0.9,
    fillColor: depthInfo.fillColor,
    fillOpacity: 0.72,
  };
}

function appendDetailRow(
  parent: HTMLElement,
  label: string,
  value: string,
) {
  const row = document.createElement('div');
  row.style.display = 'flex';
  row.style.flexDirection = 'column';
  row.style.gap = '1px';

  const dt = document.createElement('span');
  dt.textContent = label;
  dt.style.fontSize = '11px';
  dt.style.fontWeight = '600';
  dt.style.color = '#64748b';

  const dd = document.createElement('span');
  dd.textContent = value;
  dd.style.fontSize = '12.5px';
  dd.style.color = '#0f172a';
  dd.style.lineHeight = '1.4';

  row.appendChild(dt);
  row.appendChild(dd);
  parent.appendChild(row);
}

function buildSafeEarthquakePopupElement(eq: EarthquakeItem): HTMLElement {
  const depthInfo = getDepthCategory(eq.depthKm);

  const root = document.createElement('div');
  root.style.minWidth = '220px';
  root.style.maxWidth = '280px';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '7px';
  root.style.fontFamily = '"Plus Jakarta Sans", "Noto Sans KR", sans-serif';

  const title = document.createElement('div');
  title.textContent = eq.place ?? '위치 설명 없음';
  title.style.fontSize = '13.5px';
  title.style.fontWeight = '700';
  title.style.color = '#0f172a';
  title.style.lineHeight = '1.35';
  title.style.borderBottom = '1px solid #e2e8f0';
  title.style.paddingBottom = '6px';
  root.appendChild(title);

  appendDetailRow(root, '규모', formatMagnitude(eq.mag, eq.magType));
  if (eq.magType) {
    appendDetailRow(root, '규모 종류', eq.magType);
  }

  const depthDisplay =
    eq.depthKm !== null
      ? `${formatDepth(eq.depthKm)} (${depthInfo.label} · ${depthInfo.colorName})`
      : `${depthInfo.label} (${depthInfo.colorName})`;
  appendDetailRow(root, '깊이 및 구간', depthDisplay);

  if (eq.depthKm !== null && eq.depthKm < 0) {
    const negNote = document.createElement('div');
    negNote.textContent =
      '원자료의 음수 깊이는 기준면 설정이나 위치 추정값과 관련될 수 있습니다.';
    negNote.style.fontSize = '11px';
    negNote.style.color = '#475569';
    negNote.style.lineHeight = '1.35';
    root.appendChild(negNote);
  }

  appendDetailRow(root, '발생 시각', formatKstDateTime(eq.timeMs));

  const linkWrap = document.createElement('div');
  linkWrap.style.paddingTop = '4px';
  linkWrap.style.borderTop = '1px solid #e2e8f0';

  if (eq.detailUrl) {
    const link = document.createElement('a');
    link.href = eq.detailUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = 'USGS 상세 페이지 보기';
    link.style.fontSize = '12.5px';
    link.style.fontWeight = '600';
    link.style.color = '#0369a1';
    link.style.textDecoration = 'underline';
    linkWrap.appendChild(link);
  } else {
    const notice = document.createElement('span');
    notice.textContent = 'USGS 상세 페이지 링크 없음';
    notice.style.fontSize = '12px';
    notice.style.color = '#64748b';
    linkWrap.appendChild(notice);
  }

  root.appendChild(linkWrap);
  return root;
}

function buildSafePlateBoundaryPopupElement(
  props: PlateBoundaryProperties,
): HTMLElement {
  const styleInfo = PLATE_BOUNDARY_CATEGORIES[props.category];

  const root = document.createElement('div');
  root.style.minWidth = '200px';
  root.style.maxWidth = '260px';
  root.style.display = 'flex';
  root.style.flexDirection = 'column';
  root.style.gap = '7px';
  root.style.fontFamily = '"Plus Jakarta Sans", "Noto Sans KR", sans-serif';

  const title = document.createElement('div');
  title.textContent = '판 경계 정보';
  title.style.fontSize = '13.5px';
  title.style.fontWeight = '700';
  title.style.color = '#0f172a';
  title.style.borderBottom = '1px solid #e2e8f0';
  title.style.paddingBottom = '5px';
  root.appendChild(title);

  appendDetailRow(
    root,
    '경계 종류',
    `${props.labelKo} (${styleInfo.styleDescription})`,
  );

  if (props.name) {
    appendDetailRow(root, '원문 경계 이름(NAME)', props.name);
  } else {
    appendDetailRow(root, '원문 경계 이름(NAME)', '제공된 이름 없음');
  }

  return root;
}

export function WorldMap({
  initialCenter,
  initialZoom,
  earthquakes,
  selectedEarthquakeId,
  focusRequest,
  onSelectEarthquake,
  plateBoundaries,
  showPlateBoundaries,
  visiblePlateCategories,
  onSelectPlateBoundary,
  onViewChange,
  mapInstanceRef,
}: WorldMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const internalMapRef = useRef<L.Map | null>(null);
  const earthquakeLayerGroupRef = useRef<L.LayerGroup | null>(null);
  const markersByIdRef = useRef<
    Map<string, {marker: L.CircleMarker; eq: EarthquakeItem}>
  >(new Map());

  const plateLayerCacheRef = useRef<{
    source: LoadedPlateBoundaries | null;
    layersByCategory: Partial<Record<PlateBoundaryCategoryKey, L.GeoJSON>>;
  }>({
    source: null,
    layersByCategory: {},
  });

  const onViewChangeRef = useRef(onViewChange);
  const onSelectEarthquakeRef = useRef(onSelectEarthquake);
  const onSelectPlateBoundaryRef = useRef(onSelectPlateBoundary);

  useEffect(() => {
    onViewChangeRef.current = onViewChange;
  }, [onViewChange]);

  useEffect(() => {
    onSelectEarthquakeRef.current = onSelectEarthquake;
  }, [onSelectEarthquake]);

  useEffect(() => {
    onSelectPlateBoundaryRef.current = onSelectPlateBoundary;
  }, [onSelectPlateBoundary]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container || internalMapRef.current) {
      return;
    }

    const map = L.map(container, {
      center: initialCenter,
      zoom: initialZoom,
      minZoom: MIN_ZOOM,
      maxZoom: MAX_ZOOM,
      zoomSnap: ZOOM_SNAP,
      zoomDelta: ZOOM_SNAP,
      scrollWheelZoom: true,
      dragging: true,
      touchZoom: true,
      doubleClickZoom: true,
      boxZoom: true,
      keyboard: true,
      zoomControl: true,
      attributionControl: true,
    });

    // Ensure plate boundaries always sit underneath earthquake circle markers.
    const platePane = map.createPane(PLATE_BOUNDARIES_PANE);
    platePane.style.zIndex = '410';

    const earthquakePane = map.createPane(EARTHQUAKES_PANE);
    earthquakePane.style.zIndex = '450';

    internalMapRef.current = map;
    if (mapInstanceRef) {
      mapInstanceRef.current = map;
    }

    L.tileLayer(OSM_TILE_URL, {
      maxZoom: MAX_ZOOM,
      attribution: OSM_ATTRIBUTION,
    }).addTo(map);

    const earthquakeLayer = L.layerGroup().addTo(map);
    earthquakeLayerGroupRef.current = earthquakeLayer;

    const emitView = () => {
      const center = map.getCenter();
      onViewChangeRef.current?.({
        lat: Number(center.lat.toFixed(1)),
        lng: Number(center.lng.toFixed(1)),
        zoom: map.getZoom(),
      });
    };

    emitView();
    map.on('moveend zoomend', emitView);

    // Block zoom-out wheel events in capture phase before Leaflet processes them
    // whenever another zoom step would drop below minZoom, preventing lateral drift.
    const handleWheelCapture = (event: WheelEvent) => {
      const zoomSnap = map.options.zoomSnap ?? ZOOM_SNAP;
      if (event.deltaY > 0 && map.getZoom() - zoomSnap < map.getMinZoom()) {
        event.preventDefault();
        event.stopPropagation();
      }
    };

    container.addEventListener('wheel', handleWheelCapture, {
      capture: true,
      passive: false,
    });

    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize();
    });
    resizeObserver.observe(container);

    return () => {
      resizeObserver.disconnect();
      container.removeEventListener('wheel', handleWheelCapture, {
        capture: true,
      });
      map.off('moveend zoomend', emitView);
      earthquakeLayer.clearLayers();
      earthquakeLayerGroupRef.current = null;
      markersByIdRef.current.clear();

      PLATE_BOUNDARY_ORDER.forEach((cat) => {
        const cachedLayer = plateLayerCacheRef.current.layersByCategory[cat];
        if (cachedLayer) {
          cachedLayer.remove();
        }
      });
      plateLayerCacheRef.current = {source: null, layersByCategory: {}};

      map.remove();
      internalMapRef.current = null;
      if (mapInstanceRef) {
        mapInstanceRef.current = null;
      }
    };
  }, [initialCenter, initialZoom, mapInstanceRef]);

  // Build and reuse L.geoJSON layers per boundary category when plateBoundaries arrives.
  useEffect(() => {
    const map = internalMapRef.current;
    if (!map || !plateBoundaries) {
      return;
    }

    if (plateLayerCacheRef.current.source !== plateBoundaries) {
      PLATE_BOUNDARY_ORDER.forEach((cat) => {
        const existing = plateLayerCacheRef.current.layersByCategory[cat];
        if (existing) {
          map.removeLayer(existing);
        }
      });

      const nextLayers: Partial<Record<PlateBoundaryCategoryKey, L.GeoJSON>> = {};

      PLATE_BOUNDARY_ORDER.forEach((cat) => {
        const features = plateBoundaries.featuresByCategory[cat];
        const styleInfo = PLATE_BOUNDARY_CATEGORIES[cat];
        const collection = {
          type: 'FeatureCollection' as const,
          features,
        };

        const geoJsonLayer = L.geoJSON(collection, {
          pane: PLATE_BOUNDARIES_PANE,
          style: () => ({
            color: styleInfo.color,
            weight: styleInfo.weight,
            opacity: styleInfo.opacity,
            dashArray: styleInfo.dashArray,
            lineCap: 'round',
            lineJoin: 'round',
          }),
          onEachFeature: (feature: PlateBoundaryFeature, layer: L.Layer) => {
            const props = feature.properties;
            layer.bindPopup(() => buildSafePlateBoundaryPopupElement(props), {
              maxWidth: 280,
            });
            layer.on('click', () => {
              onSelectPlateBoundaryRef.current?.(props);
            });
          },
        });

        nextLayers[cat] = geoJsonLayer;
      });

      plateLayerCacheRef.current = {
        source: plateBoundaries,
        layersByCategory: nextLayers,
      };
    }

    PLATE_BOUNDARY_ORDER.forEach((cat) => {
      const layer = plateLayerCacheRef.current.layersByCategory[cat];
      if (!layer) {
        return;
      }
      const shouldShow = showPlateBoundaries && visiblePlateCategories[cat];
      const isOnMap = map.hasLayer(layer);
      if (shouldShow && !isOnMap) {
        layer.addTo(map);
      } else if (!shouldShow && isOnMap) {
        map.removeLayer(layer);
      }
    });
  }, [plateBoundaries, showPlateBoundaries, visiblePlateCategories]);

  useEffect(() => {
    const layerGroup = earthquakeLayerGroupRef.current;
    if (!layerGroup) {
      return;
    }

    layerGroup.clearLayers();
    markersByIdRef.current.clear();

    earthquakes.forEach((eq) => {
      // GeoJSON coordinates are [lng, lat, depth], while L.circleMarker takes [lat, lng].
      const marker = L.circleMarker([eq.lat, eq.lng], getMarkerStyle(eq, false));
      marker.bindPopup(() => buildSafeEarthquakePopupElement(eq), {
        maxWidth: 310,
      });
      marker.on('click', () => {
        onSelectEarthquakeRef.current?.(eq);
      });
      marker.addTo(layerGroup);
      markersByIdRef.current.set(eq.id, {marker, eq});
    });
  }, [earthquakes]);

  useEffect(() => {
    markersByIdRef.current.forEach(({marker, eq}, id) => {
      const isSelected = id === selectedEarthquakeId;
      marker.setStyle(getMarkerStyle(eq, isSelected));
      if (isSelected) {
        marker.bringToFront();
      }
    });
  }, [selectedEarthquakeId, earthquakes]);

  useEffect(() => {
    if (!focusRequest) {
      return;
    }

    const map = internalMapRef.current;
    const entry = markersByIdRef.current.get(focusRequest.id);
    if (!map || !entry) {
      return;
    }

    let cancelled = false;
    const rafId = window.requestAnimationFrame(() => {
      if (cancelled) {
        return;
      }
      map.invalidateSize();
      const targetZoom = Math.max(map.getZoom(), 5);
      map.setView([entry.eq.lat, entry.eq.lng], targetZoom, {
        animate: false,
      });
      entry.marker.bringToFront();
      entry.marker.openPopup();
    });

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
    };
  }, [focusRequest]);

  return (
    <div
      ref={containerRef}
      aria-label="세계지도"
      className="h-[420px] w-full sm:h-[520px] lg:h-[600px]"
    />
  );
}

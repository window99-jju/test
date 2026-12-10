import type {Feature, FeatureCollection, LineString, MultiLineString} from 'geojson';

export const PLATE_BOUNDARIES_QUERY_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query?where=1%3D1&outFields=NAME%2CLABEL&outSR=4326&f=geojson';

export const PLATE_BOUNDARIES_BASE_QUERY_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer/1/query';

export const PLATE_BOUNDARIES_SERVICE_URL =
  'https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer';

export type PlateBoundaryStatus = 'idle' | 'loading' | 'success' | 'error';

export type PlateBoundaryCategoryKey =
  | 'convergent'
  | 'divergent'
  | 'transform'
  | 'other';

export interface PlateBoundaryStyleInfo {
  key: PlateBoundaryCategoryKey;
  labelKo: string;
  styleDescription: string;
  color: string;
  weight: number;
  opacity: number;
  dashArray?: string;
}

export const PLATE_BOUNDARY_CATEGORIES: Record<
  PlateBoundaryCategoryKey,
  PlateBoundaryStyleInfo
> = {
  convergent: {
    key: 'convergent',
    labelKo: '수렴 경계',
    styleDescription: '짙은 붉은 실선',
    color: '#991b1b',
    weight: 2.5,
    opacity: 0.9,
  },
  divergent: {
    key: 'divergent',
    labelKo: '발산 경계',
    styleDescription: '짙은 청록색 긴 점선',
    color: '#0f766e',
    weight: 2.5,
    opacity: 0.9,
    dashArray: '10 6',
  },
  transform: {
    key: 'transform',
    labelKo: '보존 경계',
    styleDescription: '짙은 회색 짧은 점선',
    color: '#374151',
    weight: 2.3,
    opacity: 0.9,
    dashArray: '4 5',
  },
  other: {
    key: 'other',
    labelKo: '기타·미분류 경계',
    styleDescription: '옅은 회색 점선',
    color: '#94a3b8',
    weight: 2,
    opacity: 0.85,
    dashArray: '2 5',
  },
};

export const PLATE_BOUNDARY_ORDER: PlateBoundaryCategoryKey[] = [
  'convergent',
  'divergent',
  'transform',
  'other',
];

export interface PlateBoundaryProperties {
  id: string;
  name: string | null;
  rawLabel: string | null;
  category: PlateBoundaryCategoryKey;
  labelKo: string;
}

export type PlateBoundaryFeature = Feature<
  LineString | MultiLineString,
  PlateBoundaryProperties
>;

export type PlateBoundaryCollection = FeatureCollection<
  LineString | MultiLineString,
  PlateBoundaryProperties
>;

export interface LoadedPlateBoundaries {
  featuresByCategory: Record<PlateBoundaryCategoryKey, PlateBoundaryFeature[]>;
  totalCount: number;
  excludedCount: number;
  fetchedAtMs: number;
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function checkArcGisError(raw: unknown): string | null {
  if (!isPlainObject(raw)) {
    return '응답 데이터 형식이 올바르지 않습니다.';
  }
  if ('error' in raw && raw.error !== undefined && raw.error !== null) {
    if (isPlainObject(raw.error)) {
      const msg =
        typeof raw.error.message === 'string' && raw.error.message.trim()
          ? raw.error.message.trim()
          : 'ArcGIS 서비스 오류 응답이 반환되었습니다.';
      const code =
        typeof raw.error.code === 'number' ? ` (코드 ${raw.error.code})` : '';
      return `${msg}${code}`;
    }
    return 'ArcGIS 서비스 오류 응답이 반환되었습니다.';
  }
  return null;
}

function validateGeoJsonCrs(raw: Record<string, unknown>): boolean {
  if (!('crs' in raw) || raw.crs === undefined || raw.crs === null) {
    return true;
  }
  if (!isPlainObject(raw.crs)) {
    return false;
  }
  const props = raw.crs.properties;
  if (!isPlainObject(props) || typeof props.name !== 'string') {
    return false;
  }
  const crsName = props.name.toUpperCase();
  return (
    crsName.includes('4326') ||
    crsName.includes('CRS84') ||
    crsName.includes('WGS84')
  );
}

function isExceededTransferLimit(raw: Record<string, unknown>): boolean {
  if (raw.exceededTransferLimit === true) {
    return true;
  }
  if (isPlainObject(raw.properties) && raw.properties.exceededTransferLimit === true) {
    return true;
  }
  return false;
}

export function classifyPlateBoundaryLabel(
  rawLabel: unknown,
): {category: PlateBoundaryCategoryKey; labelKo: string; rawLabel: string | null} {
  if (typeof rawLabel !== 'string') {
    return {
      category: 'other',
      labelKo: PLATE_BOUNDARY_CATEGORIES.other.labelKo,
      rawLabel: null,
    };
  }
  const trimmed = rawLabel.trim();
  if (!trimmed) {
    return {
      category: 'other',
      labelKo: PLATE_BOUNDARY_CATEGORIES.other.labelKo,
      rawLabel: null,
    };
  }

  const normalized = trimmed.toLowerCase();
  if (normalized === 'convergent boundary') {
    return {
      category: 'convergent',
      labelKo: PLATE_BOUNDARY_CATEGORIES.convergent.labelKo,
      rawLabel: trimmed,
    };
  }
  if (normalized === 'divergent boundary') {
    return {
      category: 'divergent',
      labelKo: PLATE_BOUNDARY_CATEGORIES.divergent.labelKo,
      rawLabel: trimmed,
    };
  }
  if (normalized === 'transform boundary') {
    return {
      category: 'transform',
      labelKo: PLATE_BOUNDARY_CATEGORIES.transform.labelKo,
      rawLabel: trimmed,
    };
  }

  return {
    category: 'other',
    labelKo: PLATE_BOUNDARY_CATEGORIES.other.labelKo,
    rawLabel: trimmed,
  };
}

function normalizeLongitude(lng: number): number {
  if (lng >= -180 && lng <= 180) {
    return lng;
  }
  const wrapped = ((((lng + 180) % 360) + 360) % 360) - 180;
  return wrapped === -180 && lng > 0 ? 180 : wrapped;
}

function parseValidPosition(coord: unknown): [number, number] | null {
  if (!Array.isArray(coord) || coord.length < 2) {
    return null;
  }
  const rawLng = coord[0];
  const rawLat = coord[1];
  if (
    typeof rawLng !== 'number' ||
    !Number.isFinite(rawLng) ||
    typeof rawLat !== 'number' ||
    !Number.isFinite(rawLat)
  ) {
    return null;
  }
  // Reject coordinates outside WGS84 degree bounds (e.g., projected meter CRS).
  if (rawLng < -360 || rawLng > 360 || rawLat < -90 || rawLat > 90) {
    return null;
  }
  return [normalizeLongitude(rawLng), rawLat];
}

function splitLineCoordsAtAntimeridian(rawCoords: unknown[]): [number, number][][] {
  const validPoints: [number, number][] = [];
  for (const item of rawCoords) {
    const pt = parseValidPosition(item);
    if (pt) {
      validPoints.push(pt);
    }
  }

  if (validPoints.length < 2) {
    return [];
  }

  const segments: [number, number][][] = [];
  let current: [number, number][] = [validPoints[0]];

  for (let i = 1; i < validPoints.length; i += 1) {
    const prev = current[current.length - 1];
    const curr = validPoints[i];
    const deltaLng = curr[0] - prev[0];

    if (Math.abs(deltaLng) > 180) {
      if (deltaLng < -180) {
        // Crossing eastward over +180 -> -180
        const unwrappedLng = curr[0] + 360;
        const denom = unwrappedLng - prev[0];
        const t = denom !== 0 ? (180 - prev[0]) / denom : 0.5;
        const crossLat = prev[1] + t * (curr[1] - prev[1]);
        current.push([180, crossLat]);
        if (current.length >= 2) {
          segments.push(current);
        }
        current = [[-180, crossLat], curr];
      } else {
        // Crossing westward over -180 -> +180
        const unwrappedLng = curr[0] - 360;
        const denom = unwrappedLng - prev[0];
        const t = denom !== 0 ? (-180 - prev[0]) / denom : 0.5;
        const crossLat = prev[1] + t * (curr[1] - prev[1]);
        current.push([-180, crossLat]);
        if (current.length >= 2) {
          segments.push(current);
        }
        current = [[180, crossLat], curr];
      }
    } else {
      current.push(curr);
    }
  }

  if (current.length >= 2) {
    segments.push(current);
  }

  return segments;
}

function normalizeGeometryAtAntimeridian(
  rawGeometry: unknown,
): LineString | MultiLineString | null {
  if (!isPlainObject(rawGeometry)) {
    return null;
  }

  if (rawGeometry.type === 'LineString' && Array.isArray(rawGeometry.coordinates)) {
    const segments = splitLineCoordsAtAntimeridian(rawGeometry.coordinates);
    if (segments.length === 0) {
      return null;
    }
    if (segments.length === 1) {
      return {
        type: 'LineString',
        coordinates: segments[0],
      };
    }
    return {
      type: 'MultiLineString',
      coordinates: segments,
    };
  }

  if (
    rawGeometry.type === 'MultiLineString' &&
    Array.isArray(rawGeometry.coordinates)
  ) {
    const allSegments: [number, number][][] = [];
    for (const line of rawGeometry.coordinates) {
      if (Array.isArray(line)) {
        const split = splitLineCoordsAtAntimeridian(line);
        allSegments.push(...split);
      }
    }
    if (allSegments.length === 0) {
      return null;
    }
    return {
      type: 'MultiLineString',
      coordinates: allSegments,
    };
  }

  return null;
}

function getFeatureStableKey(feature: unknown, fallbackIndex: number): string {
  if (isPlainObject(feature)) {
    if (typeof feature.id === 'string' || typeof feature.id === 'number') {
      return `id:${String(feature.id)}`;
    }
    if (isPlainObject(feature.properties)) {
      const oid = feature.properties.OBJECTID ?? feature.properties.objectid;
      if (typeof oid === 'number' || typeof oid === 'string') {
        return `oid:${String(oid)}`;
      }
    }
  }
  return `idx:${fallbackIndex}`;
}

async function fetchJsonWithValidation(
  url: string,
  signal: AbortSignal,
): Promise<Record<string, unknown>> {
  const response = await fetch(url, {
    method: 'GET',
    headers: {
      Accept: 'application/geo+json, application/json',
    },
    signal,
  });

  if (!response.ok) {
    throw new Error(`HTTP ${response.status} 응답 오류가 발생했습니다.`);
  }

  const raw: unknown = await response.json();
  const arcGisError = checkArcGisError(raw);
  if (arcGisError) {
    throw new Error(arcGisError);
  }
  if (!isPlainObject(raw)) {
    throw new Error('판 경계 응답이 JSON 객체 형식이 아닙니다.');
  }
  return raw;
}

async function fetchRemainingByObjectIds(
  alreadyCollectedKeys: Set<string>,
  signal: AbortSignal,
): Promise<unknown[]> {
  const idsUrl = `${PLATE_BOUNDARIES_BASE_QUERY_URL}?where=1%3D1&returnIdsOnly=true&f=json`;
  const idsRaw = await fetchJsonWithValidation(idsUrl, signal);
  const rawIds = idsRaw.objectIds;
  if (!Array.isArray(rawIds)) {
    throw new Error('판 경계 전체 목록 확인(objectIds)에 실패했습니다.');
  }

  const remainingIds = rawIds.filter(
    (id): id is number =>
      typeof id === 'number' &&
      Number.isFinite(id) &&
      !alreadyCollectedKeys.has(`id:${id}`) &&
      !alreadyCollectedKeys.has(`oid:${id}`),
  );

  const extraFeatures: unknown[] = [];
  const chunkSize = 200;

  for (let i = 0; i < remainingIds.length; i += chunkSize) {
    const chunk = remainingIds.slice(i, i + chunkSize);
    const chunkUrl = `${PLATE_BOUNDARIES_BASE_QUERY_URL}?objectIds=${chunk.join(',')}&outFields=NAME%2CLABEL&outSR=4326&f=geojson`;
    const chunkRaw = await fetchJsonWithValidation(chunkUrl, signal);
    if (
      chunkRaw.type !== 'FeatureCollection' ||
      !Array.isArray(chunkRaw.features) ||
      !validateGeoJsonCrs(chunkRaw)
    ) {
      throw new Error('판 경계 추가 페이지 GeoJSON 형식이 올바르지 않습니다.');
    }
    extraFeatures.push(...chunkRaw.features);
  }

  return extraFeatures;
}

export async function fetchAllPlateBoundaries(
  signal: AbortSignal,
): Promise<LoadedPlateBoundaries> {
  const firstRaw = await fetchJsonWithValidation(PLATE_BOUNDARIES_QUERY_URL, signal);

  if (firstRaw.type !== 'FeatureCollection' || !Array.isArray(firstRaw.features)) {
    throw new Error('판 경계 응답이 GeoJSON FeatureCollection 형식이 아닙니다.');
  }
  if (!validateGeoJsonCrs(firstRaw)) {
    throw new Error('판 경계 좌표계가 WGS84(EPSG:4326) 형식이 아닙니다.');
  }

  const collectedRawFeatures: unknown[] = [...firstRaw.features];
  const seenKeys = new Set<string>();
  firstRaw.features.forEach((f, idx) => {
    seenKeys.add(getFeatureStableKey(f, idx));
  });

  if (isExceededTransferLimit(firstRaw)) {
    let paginationWorked = false;
    let offset = collectedRawFeatures.length;
    const maxPages = 50;

    for (let page = 0; page < maxPages; page += 1) {
      const pageUrl = `${PLATE_BOUNDARIES_QUERY_URL}&resultOffset=${offset}`;
      try {
        const pageRaw = await fetchJsonWithValidation(pageUrl, signal);
        if (
          pageRaw.type !== 'FeatureCollection' ||
          !Array.isArray(pageRaw.features) ||
          !validateGeoJsonCrs(pageRaw)
        ) {
          break;
        }
        let addedInPage = 0;
        pageRaw.features.forEach((f, idx) => {
          const key = getFeatureStableKey(f, offset + idx);
          if (!seenKeys.has(key)) {
            seenKeys.add(key);
            collectedRawFeatures.push(f);
            addedInPage += 1;
          }
        });
        if (addedInPage === 0) {
          break;
        }
        paginationWorked = true;
        offset += pageRaw.features.length;
        if (!isExceededTransferLimit(pageRaw)) {
          break;
        }
      } catch {
        paginationWorked = false;
        break;
      }
    }

    if (!paginationWorked) {
      const extraFeatures = await fetchRemainingByObjectIds(seenKeys, signal);
      collectedRawFeatures.push(...extraFeatures);
    }
  }

  const featuresByCategory: Record<PlateBoundaryCategoryKey, PlateBoundaryFeature[]> = {
    convergent: [],
    divergent: [],
    transform: [],
    other: [],
  };

  let excludedCount = 0;
  let totalCount = 0;

  collectedRawFeatures.forEach((rawFeature, index) => {
    if (!isPlainObject(rawFeature)) {
      excludedCount += 1;
      return;
    }

    const geometry = normalizeGeometryAtAntimeridian(rawFeature.geometry);
    if (!geometry) {
      excludedCount += 1;
      return;
    }

    const props = isPlainObject(rawFeature.properties)
      ? rawFeature.properties
      : {};

    const rawName = props.NAME ?? props.name;
    const name =
      typeof rawName === 'string' && rawName.trim().length > 0
        ? rawName.trim()
        : null;

    const rawLabelValue = props.LABEL ?? props.label;
    const {category, labelKo, rawLabel} = classifyPlateBoundaryLabel(rawLabelValue);

    const id = getFeatureStableKey(rawFeature, index);

    const normalizedFeature: PlateBoundaryFeature = {
      type: 'Feature',
      id,
      geometry,
      properties: {
        id,
        name,
        rawLabel,
        category,
        labelKo,
      },
    };

    featuresByCategory[category].push(normalizedFeature);
    totalCount += 1;
  });

  return {
    featuresByCategory,
    totalCount,
    excludedCount,
    fetchedAtMs: Date.now(),
  };
}

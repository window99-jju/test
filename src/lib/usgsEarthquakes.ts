export type PeriodKey = 'day' | 'week' | 'month';

export type DepthFilterKey =
  | 'all'
  | 'shallow'
  | 'intermediate'
  | 'deep'
  | 'unknown';

export interface PeriodOption {
  key: PeriodKey;
  label: string;
  url: string;
}

export const PERIOD_OPTIONS: Record<PeriodKey, PeriodOption> = {
  day: {
    key: 'day',
    label: '최근 24시간',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_day.geojson',
  },
  week: {
    key: 'week',
    label: '최근 7일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_week.geojson',
  },
  month: {
    key: 'month',
    label: '최근 30일',
    url: 'https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/2.5_month.geojson',
  },
};

export const PERIOD_ORDER: PeriodKey[] = ['day', 'week', 'month'];

export const MIN_MAGNITUDE_OPTIONS: number[] = [
  2.5, 3.0, 3.5, 4.0, 4.5, 5.0, 5.5, 6.0, 6.5, 7.0,
];

export const DEPTH_FILTER_OPTIONS: Array<{key: DepthFilterKey; label: string}> = [
  {key: 'all', label: '전체'},
  {key: 'shallow', label: '70km 미만'},
  {key: 'intermediate', label: '70~300km 미만'},
  {key: 'deep', label: '300km 이상'},
  {key: 'unknown', label: '정보 없음'},
];

export const DEFAULT_PERIOD: PeriodKey = 'week';
export const DEFAULT_MIN_MAGNITUDE = 2.5;
export const DEFAULT_DEPTH_FILTER: DepthFilterKey = 'all';

export type FeedStatus = 'loading' | 'success' | 'empty' | 'error';

export type DepthCategoryKey = 'shallow' | 'intermediate' | 'deep' | 'unknown';

export interface DepthCategoryInfo {
  key: DepthCategoryKey;
  label: string;
  rangeLabel: string;
  colorName: string;
  fillColor: string;
  strokeColor: string;
}

export interface EarthquakeItem {
  id: string;
  lat: number;
  lng: number;
  depthKm: number | null;
  mag: number | null;
  magType: string | null;
  place: string | null;
  timeMs: number | null;
  detailUrl: string | null;
}

export interface ParsedUsgsFeed {
  earthquakes: EarthquakeItem[];
  excludedCount: number;
  generatedAtMs: number | null;
}

export const DEPTH_CATEGORIES: Record<DepthCategoryKey, DepthCategoryInfo> = {
  shallow: {
    key: 'shallow',
    label: '70km 미만',
    rangeLabel: '70km 미만',
    colorName: '주황색',
    fillColor: '#f97316',
    strokeColor: '#9a3412',
  },
  intermediate: {
    key: 'intermediate',
    label: '70km 이상 300km 미만',
    rangeLabel: '70km 이상 ~ 300km 미만',
    colorName: '파란색',
    fillColor: '#2563eb',
    strokeColor: '#1e3a8a',
  },
  deep: {
    key: 'deep',
    label: '300km 이상',
    rangeLabel: '300km 이상',
    colorName: '보라색',
    fillColor: '#7c3aed',
    strokeColor: '#4c1d95',
  },
  unknown: {
    key: 'unknown',
    label: '깊이 정보 없음',
    rangeLabel: '깊이 정보 없음',
    colorName: '회색',
    fillColor: '#64748b',
    strokeColor: '#334155',
  },
};

export function getDepthCategory(depthKm: number | null): DepthCategoryInfo {
  if (depthKm === null || !Number.isFinite(depthKm)) {
    return DEPTH_CATEGORIES.unknown;
  }
  if (depthKm < 70) {
    return DEPTH_CATEGORIES.shallow;
  }
  if (depthKm < 300) {
    return DEPTH_CATEGORIES.intermediate;
  }
  return DEPTH_CATEGORIES.deep;
}

export function getMagnitudeRadius(mag: number | null): number {
  if (mag === null || !Number.isFinite(mag)) {
    return 4;
  }
  return Math.max(4, Math.min(22, 4 + (mag - 2.5) * 3));
}

export type EarthquakeSortKey = 'timeDesc' | 'magDesc';

export interface EarthquakeSummary {
  totalCount: number;
  maxValidMagnitude: number | null;
  validMagnitudeCount: number;
  missingMagnitudeCount: number;
  depthCounts: {
    shallow: number;
    intermediate: number;
    deep: number;
    unknown: number;
  };
}

export function getMaxValidMagnitude(earthquakes: EarthquakeItem[]): number | null {
  let maxMag: number | null = null;
  for (const eq of earthquakes) {
    if (eq.mag !== null && Number.isFinite(eq.mag)) {
      if (maxMag === null || eq.mag > maxMag) {
        maxMag = eq.mag;
      }
    }
  }
  return maxMag;
}

export function summarizeEarthquakes(
  earthquakes: EarthquakeItem[],
): EarthquakeSummary {
  let maxValidMagnitude: number | null = null;
  let validMagnitudeCount = 0;
  let missingMagnitudeCount = 0;
  const depthCounts = {
    shallow: 0,
    intermediate: 0,
    deep: 0,
    unknown: 0,
  };

  for (const eq of earthquakes) {
    if (eq.mag !== null && Number.isFinite(eq.mag)) {
      validMagnitudeCount += 1;
      if (maxValidMagnitude === null || eq.mag > maxValidMagnitude) {
        maxValidMagnitude = eq.mag;
      }
    } else {
      missingMagnitudeCount += 1;
    }

    const depthKey = getDepthCategory(eq.depthKm).key;
    depthCounts[depthKey] += 1;
  }

  return {
    totalCount: earthquakes.length,
    maxValidMagnitude,
    validMagnitudeCount,
    missingMagnitudeCount,
    depthCounts,
  };
}

export function sortEarthquakes(
  earthquakes: EarthquakeItem[],
  sortBy: EarthquakeSortKey,
): EarthquakeItem[] {
  const copy = [...earthquakes];
  copy.sort((a, b) => {
    if (sortBy === 'magDesc') {
      const aMagValid = a.mag !== null && Number.isFinite(a.mag);
      const bMagValid = b.mag !== null && Number.isFinite(b.mag);
      if (aMagValid && bMagValid) {
        if (b.mag! !== a.mag!) {
          return b.mag! - a.mag!;
        }
      } else if (aMagValid !== bMagValid) {
        return aMagValid ? -1 : 1;
      }
    }

    const aTimeValid = a.timeMs !== null && Number.isFinite(a.timeMs);
    const bTimeValid = b.timeMs !== null && Number.isFinite(b.timeMs);
    if (aTimeValid && bTimeValid) {
      return b.timeMs! - a.timeMs!;
    }
    if (aTimeValid !== bTimeValid) {
      return aTimeValid ? -1 : 1;
    }
    return a.id.localeCompare(b.id);
  });
  return copy;
}

export function filterEarthquakes(
  earthquakes: EarthquakeItem[],
  minMagnitude: number,
  depthFilter: DepthFilterKey,
): EarthquakeItem[] {
  return earthquakes.filter((eq) => {
    if (minMagnitude > 2.5) {
      if (eq.mag === null || eq.mag < minMagnitude) {
        return false;
      }
    } else if (eq.mag !== null && eq.mag < 2.5) {
      return false;
    }

    if (depthFilter !== 'all') {
      const depthCategory = getDepthCategory(eq.depthKm).key;
      if (depthCategory !== depthFilter) {
        return false;
      }
    }

    return true;
  });
}

export function parseFiniteNumber(value: unknown): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return null;
  }
  return value;
}

export function validateUsgsHttpsUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') {
    return null;
  }
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return null;
  }

  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    const hostname = parsed.hostname.toLowerCase();
    const isUsgsHost =
      hostname === 'earthquake.usgs.gov' || hostname.endsWith('.usgs.gov');
    if (!isUsgsHost) {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}

export function formatKstDateTime(timestampMs: number | null): string {
  if (timestampMs === null || !Number.isFinite(timestampMs)) {
    return '시각 정보 없음';
  }

  const formatted = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
  }).format(new Date(timestampMs));

  return `${formatted} (한국시간 KST)`;
}

export function formatMagnitude(mag: number | null, magType: string | null): string {
  if (mag === null || !Number.isFinite(mag)) {
    return magType ? `값 없음 (${magType})` : '값 없음';
  }
  const magText = `${mag.toFixed(1)}`;
  return magType ? `${magText} (${magType})` : magText;
}

export function formatDepth(depthKm: number | null): string {
  if (depthKm === null || !Number.isFinite(depthKm)) {
    return '깊이 정보 없음';
  }
  return `${depthKm.toFixed(1)} km`;
}

export function parseUsgsGeoJson(raw: unknown): ParsedUsgsFeed {
  if (typeof raw !== 'object' || raw === null) {
    throw new Error('GeoJSON 응답 형식이 올바르지 않습니다.');
  }

  const record = raw as Record<string, unknown>;
  if (!Array.isArray(record.features)) {
    throw new Error('GeoJSON features 목록을 찾을 수 없습니다.');
  }

  const metadata =
    typeof record.metadata === 'object' && record.metadata !== null
      ? (record.metadata as Record<string, unknown>)
      : null;

  const generatedAtMs = metadata ? parseFiniteNumber(metadata.generated) : null;

  const earthquakes: EarthquakeItem[] = [];
  let excludedCount = 0;

  record.features.forEach((rawFeature, index) => {
    if (typeof rawFeature !== 'object' || rawFeature === null) {
      return;
    }

    const feature = rawFeature as Record<string, unknown>;
    const properties =
      typeof feature.properties === 'object' && feature.properties !== null
        ? (feature.properties as Record<string, unknown>)
        : null;

    if (!properties || properties.type !== 'earthquake') {
      return;
    }

    const geometry =
      typeof feature.geometry === 'object' && feature.geometry !== null
        ? (feature.geometry as Record<string, unknown>)
        : null;

    if (
      !geometry ||
      geometry.type !== 'Point' ||
      !Array.isArray(geometry.coordinates) ||
      geometry.coordinates.length < 2
    ) {
      excludedCount += 1;
      return;
    }

    const lng = parseFiniteNumber(geometry.coordinates[0]);
    const lat = parseFiniteNumber(geometry.coordinates[1]);

    if (
      lng === null ||
      lat === null ||
      lng < -180 ||
      lng > 180 ||
      lat < -90 ||
      lat > 90
    ) {
      excludedCount += 1;
      return;
    }

    // Preserve raw depth value as-is (including negative depths) without coercing null to 0.
    const depthKm =
      geometry.coordinates.length >= 3
        ? parseFiniteNumber(geometry.coordinates[2])
        : null;

    const mag = parseFiniteNumber(properties.mag);
    const magType =
      typeof properties.magType === 'string' && properties.magType.trim().length > 0
        ? properties.magType.trim()
        : null;
    const place =
      typeof properties.place === 'string' && properties.place.trim().length > 0
        ? properties.place.trim()
        : null;
    const timeMs = parseFiniteNumber(properties.time);
    const detailUrl = validateUsgsHttpsUrl(properties.url);

    const id =
      typeof feature.id === 'string' && feature.id.trim().length > 0
        ? feature.id.trim()
        : `earthquake-${index}-${lat}-${lng}`;

    earthquakes.push({
      id,
      lat,
      lng,
      depthKm,
      mag,
      magType,
      place,
      timeMs,
      detailUrl,
    });
  });

  return {
    earthquakes,
    excludedCount,
    generatedAtMs,
  };
}

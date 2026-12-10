import {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import type L from 'leaflet';
import {
  AlertCircle,
  ExternalLink,
  Filter,
  Globe2,
  Layers,
  List,
  Loader2,
  Map as MapIcon,
  MapPin,
  RefreshCw,
  RotateCcw,
} from 'lucide-react';
import {ClassroomInquiryPanel} from './components/ClassroomInquiryPanel';
import {EarthquakeLegend} from './components/EarthquakeLegend';
import {EarthquakeList} from './components/EarthquakeList';
import {EarthquakeSummaryCards} from './components/EarthquakeSummaryCards';
import {
  WorldMap,
  type MapFocusRequest,
  type MapViewState,
} from './components/WorldMap';
import {
  DEFAULT_DEPTH_FILTER,
  DEFAULT_MIN_MAGNITUDE,
  DEFAULT_PERIOD,
  DEPTH_FILTER_OPTIONS,
  MIN_MAGNITUDE_OPTIONS,
  PERIOD_OPTIONS,
  PERIOD_ORDER,
  filterEarthquakes,
  formatDepth,
  formatKstDateTime,
  formatMagnitude,
  getDepthCategory,
  parseUsgsGeoJson,
  summarizeEarthquakes,
  type DepthFilterKey,
  type EarthquakeItem,
  type FeedStatus,
  type PeriodKey,
} from './lib/usgsEarthquakes';
import {
  PLATE_BOUNDARIES_SERVICE_URL,
  PLATE_BOUNDARY_CATEGORIES,
  PLATE_BOUNDARY_ORDER,
  fetchAllPlateBoundaries,
  type LoadedPlateBoundaries,
  type PlateBoundaryCategoryKey,
  type PlateBoundaryProperties,
  type PlateBoundaryStatus,
} from './lib/plateBoundaries';

const INITIAL_LAT = 20;
const INITIAL_LNG = 0;
const INITIAL_ZOOM = 2;
const CACHE_TTL_MS = 3 * 60 * 1000;

interface CachedPeriodFeed {
  earthquakes: EarthquakeItem[];
  excludedCount: number;
  generatedAtMs: number | null;
  lastFetchedAtMs: number;
  cachedAtMs: number;
}

const DEFAULT_VISIBLE_PLATE_CATEGORIES: Record<PlateBoundaryCategoryKey, boolean> = {
  convergent: true,
  divergent: true,
  transform: true,
  other: true,
};

type MobileViewTab = 'map' | 'list';

export default function App() {
  const mapRef = useRef<L.Map | null>(null);
  const mapSectionRef = useRef<HTMLElement | null>(null);
  const initialCenter = useMemo<[number, number]>(
    () => [INITIAL_LAT, INITIAL_LNG],
    [],
  );

  const [viewState, setViewState] = useState<MapViewState>({
    lat: INITIAL_LAT,
    lng: INITIAL_LNG,
    zoom: INITIAL_ZOOM,
  });

  const [mobileTab, setMobileTab] = useState<MobileViewTab>('map');

  // Earthquake feed state
  const [period, setPeriod] = useState<PeriodKey>(DEFAULT_PERIOD);
  const [minMagnitude, setMinMagnitude] = useState<number>(DEFAULT_MIN_MAGNITUDE);
  const [depthFilter, setDepthFilter] = useState<DepthFilterKey>(DEFAULT_DEPTH_FILTER);

  const [status, setStatus] = useState<FeedStatus>('loading');
  const [rawEarthquakes, setRawEarthquakes] = useState<EarthquakeItem[]>([]);
  const [excludedCount, setExcludedCount] = useState<number>(0);
  const [generatedAtMs, setGeneratedAtMs] = useState<number | null>(null);
  const [lastFetchedAtMs, setLastFetchedAtMs] = useState<number | null>(null);
  const [servedFromCache, setServedFromCache] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [selectedEarthquake, setSelectedEarthquake] =
    useState<EarthquakeItem | null>(null);
  const [focusRequest, setFocusRequest] = useState<MapFocusRequest | null>(null);

  // Plate boundaries state (completely independent from earthquake period/filters)
  const [showPlateBoundaries, setShowPlateBoundaries] = useState<boolean>(false);
  const [visiblePlateCategories, setVisiblePlateCategories] = useState<
    Record<PlateBoundaryCategoryKey, boolean>
  >(DEFAULT_VISIBLE_PLATE_CATEGORIES);
  const [plateStatus, setPlateStatus] = useState<PlateBoundaryStatus>('idle');
  const [plateBoundaries, setPlateBoundaries] =
    useState<LoadedPlateBoundaries | null>(null);
  const [plateError, setPlateError] = useState<string | null>(null);
  const [selectedPlateBoundary, setSelectedPlateBoundary] =
    useState<PlateBoundaryProperties | null>(null);

  const cacheRef = useRef<Partial<Record<PeriodKey, CachedPeriodFeed>>>({});
  const activePeriodRef = useRef<PeriodKey>(period);
  const inFlightPeriodRef = useRef<PeriodKey | null>(null);
  const requestSeqRef = useRef<number>(0);
  const abortControllerRef = useRef<AbortController | null>(null);

  const plateAbortControllerRef = useRef<AbortController | null>(null);
  const isFetchingPlatesRef = useRef<boolean>(false);
  const focusSeqRef = useRef<number>(0);

  const fetchPeriodFeed = useCallback(
    async (targetPeriod: PeriodKey, options?: {forceRefresh?: boolean}) => {
      const forceRefresh = options?.forceRefresh ?? false;
      activePeriodRef.current = targetPeriod;

      if (!forceRefresh) {
        const cached = cacheRef.current[targetPeriod];
        if (cached && Date.now() - cached.cachedAtMs < CACHE_TTL_MS) {
          if (abortControllerRef.current) {
            abortControllerRef.current.abort();
            abortControllerRef.current = null;
          }
          inFlightPeriodRef.current = null;
          requestSeqRef.current += 1;

          setRawEarthquakes(cached.earthquakes);
          setExcludedCount(cached.excludedCount);
          setGeneratedAtMs(cached.generatedAtMs);
          setLastFetchedAtMs(cached.lastFetchedAtMs);
          setServedFromCache(true);
          setErrorMessage(null);
          setStatus(cached.earthquakes.length > 0 ? 'success' : 'empty');
          return;
        }
      }

      if (forceRefresh && inFlightPeriodRef.current === targetPeriod) {
        return;
      }

      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
      }

      const controller = new AbortController();
      abortControllerRef.current = controller;
      inFlightPeriodRef.current = targetPeriod;
      const requestSeq = ++requestSeqRef.current;

      setStatus('loading');
      setErrorMessage(null);
      setServedFromCache(false);

      try {
        const feedUrl = PERIOD_OPTIONS[targetPeriod].url;
        const response = await fetch(feedUrl, {
          method: 'GET',
          headers: {
            Accept: 'application/geo+json, application/json',
          },
          signal: controller.signal,
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status} 응답 오류가 발생했습니다.`);
        }

        const rawData: unknown = await response.json();
        const parsed = parseUsgsGeoJson(rawData);
        const receivedAt = Date.now();

        if (
          controller.signal.aborted ||
          requestSeq !== requestSeqRef.current ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        cacheRef.current[targetPeriod] = {
          earthquakes: parsed.earthquakes,
          excludedCount: parsed.excludedCount,
          generatedAtMs: parsed.generatedAtMs,
          lastFetchedAtMs: receivedAt,
          cachedAtMs: receivedAt,
        };

        setRawEarthquakes(parsed.earthquakes);
        setExcludedCount(parsed.excludedCount);
        setGeneratedAtMs(parsed.generatedAtMs);
        setLastFetchedAtMs(receivedAt);
        setServedFromCache(false);
        setStatus(parsed.earthquakes.length > 0 ? 'success' : 'empty');
      } catch (error) {
        if (
          (error instanceof DOMException && error.name === 'AbortError') ||
          requestSeq !== requestSeqRef.current ||
          activePeriodRef.current !== targetPeriod
        ) {
          return;
        }

        setRawEarthquakes([]);
        setExcludedCount(0);
        setGeneratedAtMs(null);
        setSelectedEarthquake(null);
        setLastFetchedAtMs(Date.now());
        setServedFromCache(false);
        setStatus('error');
        setErrorMessage(
          error instanceof Error && error.message
            ? `USGS 지진 자료를 불러오지 못했습니다. (${error.message})`
            : 'USGS 지진 자료를 불러오지 못했습니다. 네트워크 연결을 확인한 뒤 다시 시도해 주세요.',
        );
      } finally {
        if (abortControllerRef.current === controller) {
          abortControllerRef.current = null;
          inFlightPeriodRef.current = null;
        }
      }
    },
    [],
  );

  useEffect(() => {
    void fetchPeriodFeed(period);

    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort();
        abortControllerRef.current = null;
      }
      inFlightPeriodRef.current = null;
    };
  }, [period, fetchPeriodFeed]);

  const loadPlateBoundaries = useCallback(async () => {
    if (isFetchingPlatesRef.current) {
      return;
    }

    isFetchingPlatesRef.current = true;
    const controller = new AbortController();
    plateAbortControllerRef.current = controller;
    setPlateStatus('loading');
    setPlateError(null);

    try {
      const loaded = await fetchAllPlateBoundaries(controller.signal);
      if (controller.signal.aborted) {
        return;
      }
      setPlateBoundaries(loaded);
      setPlateStatus('success');
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') {
        return;
      }
      setPlateStatus('error');
      setPlateError(
        error instanceof Error && error.message
          ? `판 경계 자료를 불러오지 못했습니다. (${error.message})`
          : '판 경계 자료를 불러오지 못했습니다. 네트워크 상태를 확인해 주세요.',
      );
    } finally {
      if (plateAbortControllerRef.current === controller) {
        plateAbortControllerRef.current = null;
        isFetchingPlatesRef.current = false;
      }
    }
  }, []);

  useEffect(() => {
    return () => {
      if (plateAbortControllerRef.current) {
        plateAbortControllerRef.current.abort();
        plateAbortControllerRef.current = null;
      }
      isFetchingPlatesRef.current = false;
    };
  }, []);

  const handleTogglePlateBoundaries = useCallback(() => {
    setShowPlateBoundaries((prev) => {
      const next = !prev;
      if (next && !plateBoundaries && !isFetchingPlatesRef.current) {
        void loadPlateBoundaries();
      }
      if (!next) {
        setSelectedPlateBoundary(null);
      }
      return next;
    });
  }, [plateBoundaries, loadPlateBoundaries]);

  const handleTogglePlateCategory = useCallback(
    (category: PlateBoundaryCategoryKey) => {
      setVisiblePlateCategories((prev) => {
        const next = {...prev, [category]: !prev[category]};
        if (selectedPlateBoundary && !next[selectedPlateBoundary.category]) {
          setSelectedPlateBoundary(null);
        }
        return next;
      });
    },
    [selectedPlateBoundary],
  );

  // Map, Summary Cards, and List all share the exact same filteredEarthquakes result.
  const filteredEarthquakes = useMemo(
    () => filterEarthquakes(rawEarthquakes, minMagnitude, depthFilter),
    [rawEarthquakes, minMagnitude, depthFilter],
  );

  const summary = useMemo(
    () => summarizeEarthquakes(filteredEarthquakes),
    [filteredEarthquakes],
  );

  useEffect(() => {
    setSelectedEarthquake((prev) =>
      prev ? filteredEarthquakes.find((eq) => eq.id === prev.id) ?? null : null,
    );
  }, [filteredEarthquakes]);

  const handleSelectEarthquake = useCallback((eq: EarthquakeItem) => {
    setSelectedEarthquake(eq);
    setSelectedPlateBoundary(null);
  }, []);

  const handleSelectEarthquakeFromList = useCallback((eq: EarthquakeItem) => {
    setSelectedEarthquake(eq);
    setSelectedPlateBoundary(null);
    setMobileTab('map');
    const nextSeq = ++focusSeqRef.current;
    setFocusRequest({id: eq.id, seq: nextSeq});
    mapSectionRef.current?.scrollIntoView({behavior: 'smooth', block: 'nearest'});
  }, []);

  const handleSelectPlateBoundary = useCallback(
    (boundary: PlateBoundaryProperties) => {
      setSelectedPlateBoundary(boundary);
      setSelectedEarthquake(null);
    },
    [],
  );

  const handleRefresh = useCallback(() => {
    void fetchPeriodFeed(period, {forceRefresh: true});
  }, [fetchPeriodFeed, period]);

  const handleResetFilters = useCallback(() => {
    setPeriod(DEFAULT_PERIOD);
    setMinMagnitude(DEFAULT_MIN_MAGNITUDE);
    setDepthFilter(DEFAULT_DEPTH_FILTER);
  }, []);

  const handleResetView = useCallback(() => {
    mapRef.current?.setView([INITIAL_LAT, INITIAL_LNG], INITIAL_ZOOM, {
      animate: true,
    });
  }, []);

  const formatLatitude = (lat: number) => {
    if (lat === 0) return '0.0°';
    return `${Math.abs(lat).toFixed(1)}° ${lat > 0 ? 'N' : 'S'}`;
  };

  const formatLongitude = (lng: number) => {
    const normalized = ((((lng + 180) % 360) + 360) % 360) - 180;
    if (Math.abs(normalized) < 0.05) return '0.0°';
    return `${Math.abs(normalized).toFixed(1)}° ${normalized > 0 ? 'E' : 'W'}`;
  };

  const isLoading = status === 'loading';
  const currentPeriodLabel = PERIOD_OPTIONS[period].label;
  const currentDepthLabel =
    DEPTH_FILTER_OPTIONS.find((opt) => opt.key === depthFilter)?.label ?? '전체';
  const hasActiveData = status === 'success' || status === 'empty';
  const isFilteredEmpty = hasActiveData && filteredEarthquakes.length === 0;
  const selectedDepthCategory = selectedEarthquake
    ? getDepthCategory(selectedEarthquake.depthKm)
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <header className="flex flex-col gap-3 border-b border-slate-200 pb-5">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <p className="text-sm font-medium text-sky-700">
              USGS {currentPeriodLabel} · 규모 2.5 이상 자료
            </p>
            <p className="text-xs text-slate-500">중학교 과학 · 지구와 지각 변동 탐구</p>
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl [text-wrap:balance]">
            지구는 지금 어디서 흔들릴까?
          </h1>
          <p className="max-w-3xl text-sm leading-relaxed text-slate-600 sm:text-base">
            미국 지질조사국(USGS)에서 제공하는 규모 2.5 이상 지진 자료를 기간·최소 규모·깊이
            조건별로 살펴보고, 필요할 때 판 경계 레이어를 겹쳐 지진 분포와의 관계를 탐구해 보세요.
          </p>
        </header>

        <main className="flex flex-col gap-5">
          <section
            aria-label="지진 조회 조건 및 판 경계 레이어 제어"
            className="flex flex-col gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
          >
            <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:flex lg:flex-wrap lg:items-end lg:gap-5">
                <div className="flex flex-col gap-1.5 sm:col-span-2">
                  <span className="text-xs font-semibold text-slate-600">기간</span>
                  <div
                    role="group"
                    aria-label="지진 자료 기간 선택"
                    className="inline-flex w-fit flex-wrap gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1"
                  >
                    {PERIOD_ORDER.map((key) => {
                      const opt = PERIOD_OPTIONS[key];
                      const active = period === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setPeriod(key)}
                          aria-pressed={active}
                          className={`min-h-[36px] whitespace-nowrap rounded-md px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                            active
                              ? 'bg-white text-sky-800 shadow-xs'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="min-magnitude-select"
                    className="text-xs font-semibold text-slate-600"
                  >
                    최소 규모
                  </label>
                  <select
                    id="min-magnitude-select"
                    value={minMagnitude}
                    onChange={(e) => setMinMagnitude(Number(e.target.value))}
                    className="font-mono-tabular min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 transition-colors focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  >
                    {MIN_MAGNITUDE_OPTIONS.map((mag) => (
                      <option key={mag} value={mag}>
                        {mag.toFixed(1)} 이상
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex flex-col gap-1.5">
                  <label
                    htmlFor="depth-filter-select"
                    className="text-xs font-semibold text-slate-600"
                  >
                    깊이
                  </label>
                  <select
                    id="depth-filter-select"
                    value={depthFilter}
                    onChange={(e) => setDepthFilter(e.target.value as DepthFilterKey)}
                    className="min-h-[42px] rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-medium text-slate-900 transition-colors focus:border-sky-600 focus:outline-none focus:ring-2 focus:ring-sky-600/20"
                  >
                    {DEPTH_FILTER_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetFilters}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                >
                  <Filter className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>조건 초기화</span>
                </button>

                <button
                  type="button"
                  onClick={handleRefresh}
                  disabled={isLoading}
                  className="inline-flex min-h-[42px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg bg-sky-700 px-4 py-2 text-xs font-medium text-white transition-colors hover:bg-sky-800 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 disabled:cursor-not-allowed disabled:bg-slate-400 sm:text-sm"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 shrink-0 ${isLoading ? 'animate-spin' : ''}`}
                    aria-hidden="true"
                  />
                  <span>{isLoading ? '불러오는 중' : '데이터 새로고침'}</span>
                </button>
              </div>
            </div>

            <div className="flex flex-col gap-3 border-t border-slate-100 pt-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    role="switch"
                    aria-checked={showPlateBoundaries}
                    onClick={handleTogglePlateBoundaries}
                    className={`inline-flex min-h-[40px] shrink-0 items-center gap-2 whitespace-nowrap rounded-lg border px-3.5 py-2 text-xs font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm ${
                      showPlateBoundaries
                        ? 'border-sky-700 bg-sky-50 text-sky-900'
                        : 'border-slate-300 bg-white text-slate-700 hover:border-slate-400'
                    }`}
                  >
                    <Layers className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>
                      판 경계 레이어: {showPlateBoundaries ? '켜짐' : '꺼짐'}
                    </span>
                  </button>

                  <span className="text-xs text-slate-500">
                    {plateStatus === 'idle' &&
                      '기본 상태는 꺼짐입니다. 켤 때 USGS 판 경계 자료를 한 번 불러옵니다.'}
                    {plateStatus === 'loading' && '판 경계 자료를 불러오는 중...'}
                    {plateStatus === 'success' && plateBoundaries && (
                      <>
                        판 경계 불러옴:{' '}
                        <span className="font-mono-tabular font-medium text-slate-700">
                          {plateBoundaries.totalCount.toLocaleString('ko-KR')}개 구간
                        </span>
                        {plateBoundaries.excludedCount > 0 && (
                          <span>
                            {' '}
                            (형식 제외 {plateBoundaries.excludedCount}건)
                          </span>
                        )}
                      </>
                    )}
                    {plateStatus === 'error' && '판 경계 불러오기 실패'}
                  </span>
                </div>

                {plateStatus === 'error' && (
                  <button
                    type="button"
                    onClick={() => void loadPlateBoundaries()}
                    className="inline-flex min-h-[38px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-red-300 bg-red-50 px-3 py-1.5 text-xs font-medium text-red-800 transition-colors hover:bg-red-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-red-600"
                  >
                    <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>판 경계 다시 불러오기</span>
                  </button>
                )}
              </div>

              <div
                aria-disabled={!showPlateBoundaries}
                className={`flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border px-3.5 py-2.5 text-xs sm:text-sm ${
                  showPlateBoundaries
                    ? 'border-slate-200 bg-slate-50/80 text-slate-800'
                    : 'border-slate-200/70 bg-slate-50/40 text-slate-400'
                }`}
              >
                <span className="font-semibold">경계 종류 선택:</span>
                {PLATE_BOUNDARY_ORDER.map((cat) => {
                  const info = PLATE_BOUNDARY_CATEGORIES[cat];
                  const checked = visiblePlateCategories[cat];
                  return (
                    <label
                      key={cat}
                      className={`inline-flex min-h-[32px] items-center gap-2 ${
                        showPlateBoundaries ? 'cursor-pointer' : 'cursor-not-allowed'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        disabled={!showPlateBoundaries}
                        onChange={() => handleTogglePlateCategory(cat)}
                        className="h-4 w-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 disabled:cursor-not-allowed disabled:opacity-50"
                      />
                      <span>{info.labelKo}</span>
                    </label>
                  );
                })}
                {!showPlateBoundaries && (
                  <span className="text-xs text-slate-500">
                    (판 경계 레이어를 켜면 종류별로 선택할 수 있습니다)
                  </span>
                )}
              </div>

              {plateStatus === 'error' && plateError && (
                <div
                  role="alert"
                  className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-900 sm:text-sm"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <p>
                    {plateError} 판 경계를 불러오지 못했지만 지진 지도와 필터는 계속 사용할 수
                    있습니다.
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
              <p className="text-xs text-slate-700 sm:text-sm">
                <span className="font-semibold text-slate-900">현재 조건:</span>{' '}
                {currentPeriodLabel} · 최소 규모{' '}
                <span className="font-mono-tabular font-medium">
                  {minMagnitude.toFixed(1)}
                </span>{' '}
                이상 · 깊이 {currentDepthLabel}
              </p>

              <p className="text-xs text-slate-600 sm:text-sm">
                {status === 'loading' && '선택한 기간의 지진 자료를 불러오는 중입니다.'}
                {status === 'error' &&
                  '지진 자료를 불러오지 못해 조건에 맞는 지진 수를 계산할 수 없습니다.'}
                {hasActiveData && (
                  <>
                    조건에 맞는 지진:{' '}
                    <strong className="font-mono-tabular font-semibold text-sky-800">
                      {filteredEarthquakes.length.toLocaleString('ko-KR')}건
                    </strong>{' '}
                    <span className="text-xs text-slate-500">
                      (현재 지도 화면 안쪽의 개수가 아닌 선택 조건 전체의 개수)
                    </span>
                  </>
                )}
              </p>
            </div>

            {isFilteredEmpty && (
              <div
                role="status"
                className="rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm font-medium text-slate-800"
              >
                현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.
              </div>
            )}
          </section>

          <EarthquakeSummaryCards
            summary={summary}
            isLoading={isLoading}
            hasError={status === 'error'}
          />

          <div
            role="tablist"
            aria-label="모바일 지도 및 목록 전환"
            className="grid grid-cols-2 gap-1 rounded-xl border border-slate-200 bg-slate-100 p-1 lg:hidden"
          >
            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'map'}
              onClick={() => setMobileTab('map')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                mobileTab === 'map'
                  ? 'bg-white text-sky-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <MapIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>지도 보기</span>
            </button>

            <button
              type="button"
              role="tab"
              aria-selected={mobileTab === 'list'}
              onClick={() => setMobileTab('list')}
              className={`inline-flex min-h-[44px] items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
                mobileTab === 'list'
                  ? 'bg-white text-sky-800 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <List className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>
                목록 보기
                {hasActiveData
                  ? ` (${filteredEarthquakes.length.toLocaleString('ko-KR')}건)`
                  : ''}
              </span>
            </button>
          </div>

          <div
            className={`${
              mobileTab === 'map' ? 'grid' : 'hidden'
            } grid-cols-1 items-stretch gap-5 lg:grid lg:grid-cols-12`}
          >
            <section
              ref={mapSectionRef}
              aria-label="세계지도 탐색 영역"
              className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm lg:col-span-8 xl:col-span-9"
            >
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
                <div className="flex flex-wrap items-center gap-2 text-sm font-medium text-slate-800">
                  <Globe2 className="h-4 w-4 shrink-0 text-sky-700" aria-hidden="true" />
                  <span>세계지도</span>
                  <span aria-hidden="true" className="text-slate-300">
                    ·
                  </span>
                  <span className="font-mono-tabular text-xs font-normal text-slate-600 sm:text-sm">
                    중심 {formatLatitude(viewState.lat)}, {formatLongitude(viewState.lng)} · 확대{' '}
                    {viewState.zoom}단계
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleResetView}
                  className="inline-flex min-h-[40px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                >
                  <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>처음 위치로</span>
                </button>
              </div>

              <WorldMap
                initialCenter={initialCenter}
                initialZoom={INITIAL_ZOOM}
                earthquakes={filteredEarthquakes}
                selectedEarthquakeId={selectedEarthquake?.id ?? null}
                focusRequest={focusRequest}
                onSelectEarthquake={handleSelectEarthquake}
                plateBoundaries={plateBoundaries}
                showPlateBoundaries={showPlateBoundaries}
                visiblePlateCategories={visiblePlateCategories}
                onSelectPlateBoundary={handleSelectPlateBoundary}
                onViewChange={setViewState}
                mapInstanceRef={mapRef}
              />
            </section>

            <div className="flex flex-col lg:col-span-4 xl:col-span-3">
              <EarthquakeLegend
                maxValidMagnitude={summary.maxValidMagnitude}
                missingMagnitudeCount={summary.missingMagnitudeCount}
              />
            </div>
          </div>

          <div className={`${mobileTab === 'list' ? 'block' : 'hidden'} lg:block`}>
            <EarthquakeList
              earthquakes={filteredEarthquakes}
              status={status}
              errorMessage={errorMessage}
              selectedEarthquakeId={selectedEarthquake?.id ?? null}
              onSelectEarthquakeFromList={handleSelectEarthquakeFromList}
            />
          </div>

          <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
            <section
              aria-label="자료 수신 상태 및 출처"
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                  자료 수신 상태
                </h2>
                <span className="text-xs font-medium text-slate-600">
                  {status === 'loading' && '지진 자료: 불러오는 중'}
                  {status === 'success' &&
                    (servedFromCache
                      ? '지진 자료: 정상 수신 (최근 캐시)'
                      : '지진 자료: 정상 수신')}
                  {status === 'empty' && '지진 자료: 유효한 원본 0건'}
                  {status === 'error' && '지진 자료: 네트워크 실패'}
                </span>
              </div>

              {status === 'loading' && (
                <div className="flex items-center gap-2.5 text-sm text-slate-700">
                  <Loader2 className="h-4 w-4 shrink-0 animate-spin text-sky-700" aria-hidden="true" />
                  <p>
                    USGS에서 {currentPeriodLabel} · 규모 2.5 이상 지진 자료를 불러오는 중입니다.
                  </p>
                </div>
              )}

              {hasActiveData && (
                <div className="flex flex-col gap-1.5 text-sm text-slate-700">
                  <p className="font-medium text-slate-900">
                    선택 조건 일치 지진:{' '}
                    <span className="font-mono-tabular font-semibold text-sky-700">
                      {filteredEarthquakes.length.toLocaleString('ko-KR')}건
                    </span>
                    <span className="text-slate-400"> · </span>
                    기간 내 전체 수신:{' '}
                    <span className="font-mono-tabular font-semibold text-slate-800">
                      {rawEarthquakes.length.toLocaleString('ko-KR')}건
                    </span>
                  </p>
                  <p className="text-xs text-slate-500">
                    좌표가 유효하지 않아 제외된 항목:{' '}
                    <span className="font-mono-tabular font-medium text-slate-700">
                      {excludedCount.toLocaleString('ko-KR')}건
                    </span>
                    <span className="text-slate-400"> · </span>
                    현재 조건 최대 규모:{' '}
                    <span className="font-mono-tabular font-medium text-slate-700">
                      {summary.maxValidMagnitude !== null
                        ? summary.maxValidMagnitude.toFixed(1)
                        : '해당 없음'}
                    </span>
                  </p>
                </div>
              )}

              {status === 'error' && (
                <div
                  role="alert"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-3 text-sm text-red-900"
                >
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
                  <div className="flex flex-col gap-1">
                    <p className="font-medium">
                      {errorMessage ?? '지진 자료를 불러오지 못했습니다.'}
                    </p>
                    <p className="text-xs text-red-800">
                      네트워크 또는 서버 응답 실패 상태이며, 자료 없음(0건)과 구분하여 표시합니다.
                    </p>
                  </div>
                </div>
              )}

              <dl className="mt-1 grid grid-cols-1 gap-2 border-t border-slate-100 pt-3 text-xs text-slate-600 sm:text-sm">
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <dt className="font-medium text-slate-500">USGS 지진 데이터 생성 시각</dt>
                  <dd className="font-mono-tabular text-slate-800">
                    {status === 'error'
                      ? '수신 실패로 확인 불가'
                      : generatedAtMs !== null
                        ? formatKstDateTime(generatedAtMs)
                        : isLoading
                          ? '확인 중...'
                          : '정보 없음'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <dt className="font-medium text-slate-500">앱 마지막 지진 수신 시각</dt>
                  <dd className="font-mono-tabular text-slate-800">
                    {lastFetchedAtMs !== null
                      ? formatKstDateTime(lastFetchedAtMs)
                      : isLoading
                        ? '요청 중...'
                        : '기록 없음'}
                  </dd>
                </div>
                <div className="flex flex-col gap-0.5 sm:flex-row sm:items-baseline sm:justify-between">
                  <dt className="font-medium text-slate-500">판 경계 레이어 상태</dt>
                  <dd className="text-slate-800">
                    {plateStatus === 'idle' && '미요청 (레이어 꺼짐)'}
                    {plateStatus === 'loading' && '불러오는 중...'}
                    {plateStatus === 'success' && plateBoundaries
                      ? `수신 완료 (${plateBoundaries.totalCount.toLocaleString('ko-KR')}개 구간 · ${
                          showPlateBoundaries ? '표시 중' : '숨김'
                        })`
                      : null}
                    {plateStatus === 'error' && '수신 실패 (지진 지도와 별도 상태)'}
                  </dd>
                </div>
              </dl>

              <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-600">
                <p>
                  지도 출처:{' '}
                  <a
                    href="https://www.openstreetmap.org/copyright"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-sky-700 underline underline-offset-2 hover:text-sky-800"
                  >
                    © OpenStreetMap contributors
                  </a>{' '}
                  · 지진 자료: 미국 지질조사국(USGS)
                </p>
                <p>
                  판 경계 출처:{' '}
                  <a
                    href={PLATE_BOUNDARIES_SERVICE_URL}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-medium text-sky-700 underline underline-offset-2 hover:text-sky-800"
                  >
                    USGS Tectonic Plate Boundaries
                  </a>{' '}
                  (원자료: Peter Bird, 2003)
                </p>
                <p className="text-slate-500">
                  판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는
                  미래 지진을 예측하지 않습니다.
                </p>
              </div>
            </section>

            <section
              aria-label="선택한 지진 또는 판 경계 상세 정보"
              className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white p-4 sm:p-5 lg:col-span-6"
            >
              <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
                <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
                  {selectedPlateBoundary ? '선택한 판 경계 정보' : '선택한 지진 정보'}
                </h2>
                {selectedEarthquake && (
                  <span className="font-mono-tabular text-xs text-slate-500">
                    {selectedEarthquake.lat.toFixed(2)}°, {selectedEarthquake.lng.toFixed(2)}°
                  </span>
                )}
              </div>

              {selectedEarthquake && selectedDepthCategory ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-start gap-2">
                    <MapPin
                      className="mt-0.5 h-4 w-4 shrink-0"
                      style={{color: selectedDepthCategory.fillColor}}
                      aria-hidden="true"
                    />
                    <p className="text-sm font-semibold text-slate-900 sm:text-base">
                      {selectedEarthquake.place ?? '위치 설명 없음'}
                    </p>
                  </div>

                  <dl className="grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 text-sm sm:grid-cols-2">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs font-medium text-slate-500">규모</dt>
                      <dd className="font-mono-tabular font-semibold text-slate-900">
                        {formatMagnitude(
                          selectedEarthquake.mag,
                          selectedEarthquake.magType,
                        )}
                      </dd>
                    </div>

                    {selectedEarthquake.magType && (
                      <div className="flex flex-col gap-0.5">
                        <dt className="text-xs font-medium text-slate-500">규모 종류</dt>
                        <dd className="font-mono-tabular font-medium text-slate-800">
                          {selectedEarthquake.magType}
                        </dd>
                      </div>
                    )}

                    <div className="flex flex-col gap-0.5 sm:col-span-2">
                      <dt className="text-xs font-medium text-slate-500">깊이 및 구간</dt>
                      <dd className="flex flex-wrap items-center gap-2 font-mono-tabular font-medium text-slate-800">
                        <span
                          aria-hidden="true"
                          className="h-3 w-3 shrink-0 rounded-full border"
                          style={{
                            backgroundColor: selectedDepthCategory.fillColor,
                            borderColor: selectedDepthCategory.strokeColor,
                          }}
                        />
                        <span>
                          {selectedEarthquake.depthKm !== null
                            ? `${formatDepth(selectedEarthquake.depthKm)} (${selectedDepthCategory.label} · ${selectedDepthCategory.colorName})`
                            : `${selectedDepthCategory.label} (${selectedDepthCategory.colorName})`}
                        </span>
                      </dd>
                      {selectedEarthquake.depthKm !== null &&
                        selectedEarthquake.depthKm < 0 && (
                          <p className="mt-1 text-xs text-slate-500">
                            원자료의 음수 깊이는 기준면 설정이나 위치 추정값과 관련될 수 있습니다.
                          </p>
                        )}
                    </div>

                    <div className="flex flex-col gap-0.5 sm:col-span-2">
                      <dt className="text-xs font-medium text-slate-500">발생 시각</dt>
                      <dd className="font-mono-tabular text-slate-800">
                        {formatKstDateTime(selectedEarthquake.timeMs)}
                      </dd>
                    </div>
                  </dl>

                  <div className="border-t border-slate-100 pt-3">
                    {selectedEarthquake.detailUrl ? (
                      <a
                        href={selectedEarthquake.detailUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[40px] items-center gap-1.5 rounded-lg border border-sky-200 bg-sky-50 px-3.5 py-2 text-xs font-semibold text-sky-800 transition-colors hover:bg-sky-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                      >
                        <span>USGS 상세 페이지 열기</span>
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      </a>
                    ) : (
                      <p className="text-xs text-slate-500">
                        제공된 상세 페이지 링크가 없거나 유효한 USGS HTTPS 주소가 아닙니다.
                      </p>
                    )}
                  </div>
                </div>
              ) : selectedPlateBoundary ? (
                <div className="flex flex-col gap-3">
                  <div className="flex items-center gap-3">
                    <svg
                      width="36"
                      height="10"
                      viewBox="0 0 36 10"
                      className="shrink-0"
                      aria-hidden="true"
                    >
                      <line
                        x1="1"
                        y1="5"
                        x2="35"
                        y2="5"
                        stroke={PLATE_BOUNDARY_CATEGORIES[selectedPlateBoundary.category].color}
                        strokeWidth="2.8"
                        strokeLinecap="round"
                        strokeDasharray={
                          PLATE_BOUNDARY_CATEGORIES[selectedPlateBoundary.category].dashArray
                        }
                      />
                    </svg>
                    <p className="text-sm font-semibold text-slate-900 sm:text-base">
                      {selectedPlateBoundary.labelKo}
                    </p>
                  </div>

                  <dl className="grid grid-cols-1 gap-2.5 border-t border-slate-100 pt-3 text-sm">
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs font-medium text-slate-500">경계 종류</dt>
                      <dd className="font-medium text-slate-900">
                        {selectedPlateBoundary.labelKo} (
                        {PLATE_BOUNDARY_CATEGORIES[selectedPlateBoundary.category].styleDescription})
                      </dd>
                    </div>
                    <div className="flex flex-col gap-0.5">
                      <dt className="text-xs font-medium text-slate-500">
                        원문 경계 이름(NAME)
                      </dt>
                      <dd className="text-slate-800">
                        {selectedPlateBoundary.name ?? '제공된 이름 없음'}
                      </dd>
                    </div>
                  </dl>

                  <p className="border-t border-slate-100 pt-3 text-xs leading-relaxed text-slate-500">
                    원자료에 없는 판 이름이나 이동 속도는 표시하지 않으며, 수렴·섭입 방향이
                    확인되지 않은 경우 방향 기호를 그리지 않습니다.
                  </p>
                </div>
              ) : (
                <div className="flex flex-1 items-center justify-center rounded-lg border border-dashed border-slate-200 bg-slate-50/60 px-4 py-8 text-center">
                  <p className="text-sm text-slate-500">
                    {status === 'error'
                      ? '지진 자료를 불러온 뒤 지도 위의 원이나 판 경계선을 눌러 상세 정보를 확인할 수 있습니다.'
                      : isFilteredEmpty
                        ? '현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.'
                        : '지도 또는 목록에서 지진을 선택하거나 판 경계선을 누르면 상세 정보를 확인할 수 있습니다.'}
                  </p>
                </div>
              )}
            </section>
          </div>

          <ClassroomInquiryPanel />
        </main>
      </div>
    </div>
  );
}

import {useEffect, useMemo, useState} from 'react';
import {ArrowDownWideNarrow, Clock, MapPin} from 'lucide-react';
import {
  formatDepth,
  formatKstDateTime,
  formatMagnitude,
  getDepthCategory,
  sortEarthquakes,
  type EarthquakeItem,
  type EarthquakeSortKey,
  type FeedStatus,
} from '../lib/usgsEarthquakes';

interface EarthquakeListProps {
  earthquakes: EarthquakeItem[];
  status: FeedStatus;
  errorMessage: string | null;
  selectedEarthquakeId: string | null;
  onSelectEarthquakeFromList: (eq: EarthquakeItem) => void;
}

const PAGE_SIZE = 20;

export function EarthquakeList({
  earthquakes,
  status,
  errorMessage,
  selectedEarthquakeId,
  onSelectEarthquakeFromList,
}: EarthquakeListProps) {
  const [sortBy, setSortBy] = useState<EarthquakeSortKey>('timeDesc');
  const [visibleCount, setVisibleCount] = useState<number>(PAGE_SIZE);

  const sortedEarthquakes = useMemo(
    () => sortEarthquakes(earthquakes, sortBy),
    [earthquakes, sortBy],
  );

  useEffect(() => {
    setVisibleCount(PAGE_SIZE);
  }, [earthquakes, sortBy]);

  const displayedItems = useMemo(
    () => sortedEarthquakes.slice(0, visibleCount),
    [sortedEarthquakes, visibleCount],
  );

  const totalCount = sortedEarthquakes.length;
  const shownCount = displayedItems.length;
  const remainingCount = Math.max(0, totalCount - shownCount);

  return (
    <section
      aria-label="선택 조건에 맞는 지진 목록"
      className="flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-sm"
    >
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
        <div className="flex flex-col gap-0.5">
          <h2 className="text-sm font-semibold text-slate-900 sm:text-base">
            지진 목록
          </h2>
          <p className="font-mono-tabular text-xs text-slate-600">
            {status === 'error'
              ? '자료를 불러오지 못했습니다.'
              : `전체 ${totalCount.toLocaleString('ko-KR')}건 중 ${shownCount.toLocaleString('ko-KR')}건 표시`}
          </p>
        </div>

        <div
          role="group"
          aria-label="지진 목록 정렬"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-100 p-1"
        >
          <button
            type="button"
            onClick={() => setSortBy('timeDesc')}
            aria-pressed={sortBy === 'timeDesc'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              sortBy === 'timeDesc'
                ? 'bg-white text-sky-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>최신순</span>
          </button>

          <button
            type="button"
            onClick={() => setSortBy('magDesc')}
            aria-pressed={sortBy === 'magDesc'}
            className={`inline-flex min-h-[34px] items-center gap-1.5 whitespace-nowrap rounded-md px-3 py-1 text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 ${
              sortBy === 'magDesc'
                ? 'bg-white text-sky-800 shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            <ArrowDownWideNarrow className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>규모 큰 순</span>
          </button>
        </div>
      </div>

      {status === 'loading' && totalCount === 0 && (
        <div className="px-4 py-10 text-center text-sm text-slate-600">
          지진 목록을 불러오는 중입니다...
        </div>
      )}

      {status === 'error' && (
        <div className="px-4 py-10 text-center text-sm text-red-800">
          {errorMessage ?? 'USGS 지진 자료를 불러오지 못해 목록을 표시할 수 없습니다.'}
        </div>
      )}

      {status !== 'loading' && status !== 'error' && totalCount === 0 && (
        <div className="px-4 py-10 text-center text-sm text-slate-600">
          현재 조건에 맞는 지진이 없습니다. 기간을 늘리거나 최소 규모를 낮춰 보세요.
        </div>
      )}

      {displayedItems.length > 0 && (
        <ul className="divide-y divide-slate-100">
          {displayedItems.map((eq) => {
            const depthInfo = getDepthCategory(eq.depthKm);
            const isSelected = eq.id === selectedEarthquakeId;

            return (
              <li key={eq.id}>
                <button
                  type="button"
                  onClick={() => onSelectEarthquakeFromList(eq)}
                  aria-current={isSelected ? 'true' : undefined}
                  className={`flex w-full flex-col gap-2 px-4 py-3.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-sky-600 sm:flex-row sm:items-center sm:justify-between sm:gap-4 sm:px-5 ${
                    isSelected
                      ? 'bg-sky-50/90 hover:bg-sky-50'
                      : 'bg-white hover:bg-slate-50'
                  }`}
                >
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <span
                      aria-hidden="true"
                      className="mt-1.5 h-3 w-3 shrink-0 rounded-full border"
                      style={{
                        backgroundColor: depthInfo.fillColor,
                        borderColor: depthInfo.strokeColor,
                      }}
                    />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-slate-900 sm:text-base">
                        {eq.place ?? '위치 설명 없음'}
                      </p>
                      <p className="font-mono-tabular mt-0.5 text-xs text-slate-600">
                        {formatKstDateTime(eq.timeMs)}
                      </p>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pl-5 text-xs sm:shrink-0 sm:pl-0 sm:text-sm">
                    <span className="font-mono-tabular font-semibold text-slate-900">
                      규모 {formatMagnitude(eq.mag, eq.magType)}
                    </span>
                    <span className="font-mono-tabular text-slate-700">
                      깊이{' '}
                      {eq.depthKm !== null
                        ? `${formatDepth(eq.depthKm)} (${depthInfo.label})`
                        : depthInfo.label}
                    </span>
                    <span className="inline-flex items-center gap-1 font-medium text-sky-700">
                      <MapPin className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>지도에서 보기</span>
                    </span>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      {remainingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 bg-slate-50/70 px-4 py-3 sm:px-5">
          <span className="font-mono-tabular text-xs text-slate-600">
            전체 {totalCount.toLocaleString('ko-KR')}건 중{' '}
            {shownCount.toLocaleString('ko-KR')}건 표시 중 · 남은 목록{' '}
            {remainingCount.toLocaleString('ko-KR')}건
          </span>

          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
            className="inline-flex min-h-[40px] items-center justify-center rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-slate-800 transition-colors hover:border-sky-600 hover:text-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
          >
            더 보기 (+{Math.min(PAGE_SIZE, remainingCount)}건)
          </button>
        </div>
      )}
    </section>
  );
}

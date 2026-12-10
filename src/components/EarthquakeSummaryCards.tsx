import {DEPTH_CATEGORIES, type EarthquakeSummary} from '../lib/usgsEarthquakes';

interface EarthquakeSummaryCardsProps {
  summary: EarthquakeSummary;
  isLoading: boolean;
  hasError: boolean;
}

export function EarthquakeSummaryCards({
  summary,
  isLoading,
  hasError,
}: EarthquakeSummaryCardsProps) {
  const {totalCount, maxValidMagnitude, missingMagnitudeCount, depthCounts} =
    summary;

  return (
    <section
      aria-label="선택 조건 지진 요약 정보"
      className="grid grid-cols-1 gap-4 md:grid-cols-3"
    >
      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold text-slate-500 sm:text-sm">
            조건에 맞는 지진 수
          </h2>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900 sm:text-3xl">
            {isLoading && totalCount === 0
              ? '불러오는 중'
              : hasError
                ? '확인 불가'
                : `${totalCount.toLocaleString('ko-KR')}건`}
          </p>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          지도 화면 안쪽이 아닌 선택한 기간·규모·깊이 조건 전체 기준입니다.
        </p>
      </div>

      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <div className="flex flex-col gap-1">
          <h2 className="text-xs font-semibold text-slate-500 sm:text-sm">
            최대 규모
          </h2>
          <p className="font-mono-tabular text-2xl font-bold text-slate-900 sm:text-3xl">
            {isLoading && totalCount === 0
              ? '불러오는 중'
              : hasError
                ? '확인 불가'
                : totalCount === 0 || maxValidMagnitude === null
                  ? '해당 없음'
                  : maxValidMagnitude.toFixed(1)}
          </p>
        </div>
        <p className="text-xs leading-relaxed text-slate-500">
          {hasError
            ? '자료를 불러온 뒤 유효한 규모의 최댓값을 계산합니다.'
            : totalCount === 0
              ? '조건에 맞는 지진이 없어 최댓값이 없습니다.'
              : `유효한 규모만 포함${
                  missingMagnitudeCount > 0
                    ? ` · 규모 정보 없음 ${missingMagnitudeCount.toLocaleString('ko-KR')}건 제외`
                    : ' · 누락 값 없음'
                }`}
        </p>
      </div>

      <div className="flex flex-col justify-between gap-2 rounded-xl border border-slate-200 bg-white p-4 shadow-xs sm:p-5">
        <h2 className="text-xs font-semibold text-slate-500 sm:text-sm">
          깊이 구간별 건수
        </h2>
        {hasError ? (
          <p className="text-sm text-slate-500">자료를 불러오지 못해 집계할 수 없습니다.</p>
        ) : (
          <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5 text-xs sm:text-sm">
            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-700">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{backgroundColor: DEPTH_CATEGORIES.shallow.fillColor}}
                />
                <span>70km 미만</span>
              </dt>
              <dd className="font-mono-tabular font-semibold text-slate-900">
                {depthCounts.shallow.toLocaleString('ko-KR')}건
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-700">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{backgroundColor: DEPTH_CATEGORIES.intermediate.fillColor}}
                />
                <span>70~300km</span>
              </dt>
              <dd className="font-mono-tabular font-semibold text-slate-900">
                {depthCounts.intermediate.toLocaleString('ko-KR')}건
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-700">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{backgroundColor: DEPTH_CATEGORIES.deep.fillColor}}
                />
                <span>300km 이상</span>
              </dt>
              <dd className="font-mono-tabular font-semibold text-slate-900">
                {depthCounts.deep.toLocaleString('ko-KR')}건
              </dd>
            </div>

            <div className="flex items-center justify-between gap-2">
              <dt className="flex items-center gap-1.5 text-slate-600">
                <span
                  aria-hidden="true"
                  className="h-2.5 w-2.5 shrink-0 rounded-full"
                  style={{backgroundColor: DEPTH_CATEGORIES.unknown.fillColor}}
                />
                <span>정보 없음</span>
              </dt>
              <dd className="font-mono-tabular font-semibold text-slate-800">
                {depthCounts.unknown.toLocaleString('ko-KR')}건
              </dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}

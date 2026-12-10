import {
  DEPTH_CATEGORIES,
  getMagnitudeRadius,
  type DepthCategoryKey,
} from '../lib/usgsEarthquakes';
import {
  PLATE_BOUNDARY_CATEGORIES,
  PLATE_BOUNDARY_ORDER,
} from '../lib/plateBoundaries';

interface EarthquakeLegendProps {
  maxValidMagnitude: number | null;
  missingMagnitudeCount: number;
}

const DEPTH_ORDER: DepthCategoryKey[] = [
  'shallow',
  'intermediate',
  'deep',
  'unknown',
];

const MAGNITUDE_SAMPLES = [2.5, 4.5, 6.5, 8.5];

export function EarthquakeLegend({
  maxValidMagnitude,
  missingMagnitudeCount,
}: EarthquakeLegendProps) {
  return (
    <aside
      aria-label="지진 및 판 경계 범례"
      className="flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
    >
      <div className="flex flex-col gap-4">
        <div className="border-b border-slate-100 pb-3">
          <h2 className="text-base font-bold text-slate-900">지도 범례</h2>
          <p className="mt-1 text-xs leading-relaxed text-slate-500">
            지진(원)의 색·크기와 판 경계(선)의 종류를 구분하여 확인하세요.
          </p>
        </div>

        <section aria-label="지진 깊이 색 범례" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-slate-900">
            지진 깊이 색 범례 (원)
          </h3>
          <ul className="flex flex-col gap-1.5">
            {DEPTH_ORDER.map((key) => {
              const item = DEPTH_CATEGORIES[key];
              return (
                <li key={item.key} className="flex items-center gap-2.5 text-xs sm:text-sm">
                  <span
                    aria-hidden="true"
                    className="h-3.5 w-3.5 shrink-0 rounded-full border"
                    style={{
                      backgroundColor: item.fillColor,
                      borderColor: item.strokeColor,
                    }}
                  />
                  <span className="font-medium text-slate-800">{item.label}</span>
                  <span className="text-xs text-slate-500">· {item.colorName}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs leading-relaxed text-slate-600">
            깊이 색은 지진이 발생한 깊이 구간만 구분하며 위험 등급을 뜻하지 않습니다.
          </p>
          <p className="text-xs leading-relaxed text-slate-500">
            원자료에 음수 깊이 값이 포함된 경우 0으로 바꾸지 않고 그대로 표시하며, 이는 기준면
            설정이나 추정값과 관련될 수 있습니다.
          </p>
        </section>

        <section
          aria-label="지진 규모 크기 범례"
          className="flex flex-col gap-2.5 border-t border-slate-100 pt-3.5"
        >
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-slate-900">
              지진 규모 크기 범례 (원)
            </h3>
            <span className="font-mono-tabular text-xs text-slate-600">
              최댓값:{' '}
              <strong className="font-semibold text-slate-900">
                {maxValidMagnitude !== null ? maxValidMagnitude.toFixed(1) : '값 없음'}
              </strong>
            </span>
          </div>

          <div className="flex items-end justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50/70 px-3 py-2.5">
            {MAGNITUDE_SAMPLES.map((sampleMag) => {
              const radius = getMagnitudeRadius(sampleMag);
              const diameter = radius * 2;
              return (
                <div
                  key={sampleMag}
                  className="flex flex-col items-center gap-1 text-center"
                >
                  <div className="flex h-12 items-center justify-center">
                    <span
                      aria-hidden="true"
                      className="rounded-full border border-slate-600 bg-slate-300/80"
                      style={{
                        width: `${diameter}px`,
                        height: `${diameter}px`,
                      }}
                    />
                  </div>
                  <span className="font-mono-tabular text-xs font-medium text-slate-700">
                    {sampleMag.toFixed(1)}
                  </span>
                </div>
              );
            })}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-600">
            <span
              aria-hidden="true"
              className="h-2 w-2 shrink-0 rounded-full border border-slate-600 bg-slate-300/80"
            />
            <span>
              규모 정보 없음: 값 없음 표시 (반지름 4px, 최댓값 제외
              {missingMagnitudeCount > 0 ? ` · ${missingMagnitudeCount}건` : ''})
            </span>
          </div>

          <p className="text-xs leading-relaxed text-slate-600">
            원의 크기 식은 시각적 비교를 위한 것이며 실제 에너지 비율이나 피해 반경을 뜻하지
            않습니다.
          </p>
        </section>

        <section
          aria-label="판 경계 선 범례"
          className="flex flex-col gap-2 border-t border-slate-100 pt-3.5"
        >
          <h3 className="text-sm font-semibold text-slate-900">판 경계 선 범례 (선)</h3>
          <ul className="flex flex-col gap-2">
            {PLATE_BOUNDARY_ORDER.map((key) => {
              const item = PLATE_BOUNDARY_CATEGORIES[key];
              return (
                <li key={item.key} className="flex items-center gap-2.5 text-xs sm:text-sm">
                  <svg
                    width="34"
                    height="10"
                    viewBox="0 0 34 10"
                    className="shrink-0"
                    aria-hidden="true"
                  >
                    <line
                      x1="1"
                      y1="5"
                      x2="33"
                      y2="5"
                      stroke={item.color}
                      strokeWidth="2.6"
                      strokeLinecap="round"
                      strokeDasharray={item.dashArray}
                    />
                  </svg>
                  <span className="font-medium text-slate-800">{item.labelKo}</span>
                  <span className="text-xs text-slate-500">· {item.styleDescription}</span>
                </li>
              );
            })}
          </ul>
          <p className="text-xs leading-relaxed text-slate-500">
            수렴·섭입 방향이 자료에 확인되지 않은 경계에는 임의의 삼각형이나 화살표를 표시하지
            않습니다.
          </p>
        </section>
      </div>

      <div className="flex flex-col gap-1.5 border-t border-slate-100 pt-3">
        <p className="text-xs leading-relaxed text-slate-700">
          규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의 정도입니다.
        </p>
        <p className="text-xs leading-relaxed text-slate-600">
          판 경계는 참고 모델입니다. 지진은 판 내부에서도 발생할 수 있으며, 이 지도는 미래 지진을
          예측하지 않습니다.
        </p>
      </div>
    </aside>
  );
}

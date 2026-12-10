# 지구는 지금 어디서 흔들릴까?

중학교 과학 수업에서 전 세계 지진 분포와 지구 판 경계 모델을 세계지도 위에서 함께 비교·탐구하기 위해 만든 React + Vite 정적 웹앱입니다.

## 주요 기능

- **세계지도 탐색**: Leaflet + OpenStreetMap 기반 세계지도 이동 및 확대·축소
- **USGS 지진 자료 연동**: 최근 24시간 · 7일 · 30일(규모 2.5 이상) 지진의 위치, 규모(원 크기), 깊이 구간(원 색상), 한국시간(KST) 발생 시각 및 USGS 상세 링크 표시
- **조건 필터와 요약/목록**: 기간·최소 규모(2.5~7.0)·깊이별 필터링, 요약 카드(건수, 최대 규모, 깊이별 건수), 정렬 가능한 지진 목록 및 지도 이동·팝업 연동
- **USGS 판 경계 레이어**: 수렴·발산·보존·기타 경계선 구분 표시 및 선택 시 원문 이름·경계 종류 안내
- **수업에서 탐구하기**: 관찰 → 예상 → 비교 → 설명 흐름의 고정 탐구 활동 5종과 펼치기 가능한 교사용 해설 제공

## 데이터 출처

- **지진 자료**: [USGS Earthquake Hazards Program GeoJSON Summary Feeds](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) (`2.5_day`, `2.5_week`, `2.5_month`)
- **판 경계 자료**: [USGS Tectonic Plate Boundaries](https://earthquake.usgs.gov/arcgis/rest/services/eq/map_plateboundaries/MapServer) (원자료: Peter Bird, 2003)
- **배경 지도**: [OpenStreetMap](https://www.openstreetmap.org/copyright) (`© OpenStreetMap contributors`)

모든 공개 데이터는 별도 서버나 API 키 없이 브라우저에서 직접 요청합니다.

## 로컬 실행 및 빌드 명령

```bash
# 의존성 설치
npm install

# 개발 서버 실행 (http://localhost:3000)
npm run dev

# TypeScript 타입 검사
npm run lint

# 프로덕션 정적 빌드 (dist/ 생성)
npm run build
```

## Netlify 배포 설정

저장소 루트의 `netlify.toml`에 다음 설정이 포함되어 있습니다.

- **Build command**: `npm run build`
- **Publish directory**: `dist`
- **필요한 환경 변수 / 서버 / DB**: 없음 (순수 정적 웹앱, 단일 화면 구성)

## 자료의 한계

- 선택한 기간(최근 24시간·7일·30일)과 최소 규모(2.5 이상) 조건에 해당하는 USGS 피드 자료만 표시하므로 전 세계의 모든 지진을 빠짐없이 보여 주지 않습니다.
- 지진 원의 크기는 화면상 시각적 비교를 위한 식이며 실제 에너지 비율이나 피해 반경을 뜻하지 않습니다. 규모는 지진의 크기를 나타내는 값이고, 진도는 장소에 따라 달라지는 흔들림의 정도입니다.
- 깊이 색상은 진원의 깊이 구간을 구분할 뿐 위험 등급을 나타내지 않으며, 원자료의 음수 깊이 값은 기준면 설정이나 위치 추정값과 관련될 수 있습니다.
- 판 경계선은 참고 모델이며 지진은 판 내부에서도 발생할 수 있습니다. 또한 이 지도는 과거·최근 사건의 분포를 보여 줄 뿐 미래의 지진을 예측하지 않습니다.

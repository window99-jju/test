import {useState} from 'react';
import {BookOpen, ChevronDown, ChevronUp} from 'lucide-react';

interface InquiryActivity {
  id: string;
  numberLabel: string;
  title: string;
  stageLabel: string;
  controlsGuide: string;
  studentQuestions: string[];
  studentFollowUp?: string;
  teacherExplanation?: string;
}

const INQUIRY_ACTIVITIES: InquiryActivity[] = [
  {
    id: 'activity-1',
    numberLabel: '활동 1',
    title: '경계 예상하기',
    stageLabel: '관찰 · 예상 → 비교',
    controlsGuide:
      '조작 안내: 기간을 ‘최근 30일’, 최소 규모를 ‘2.5’, 깊이를 ‘전체’로 선택하고 판 경계 레이어는 ‘꺼짐’ 상태로 둡니다. 충분히 예상한 뒤 판 경계 레이어를 ‘켜짐’으로 바꾸어 보세요.',
    studentQuestions: [
      '지진이 모여 있는 곳은 어떤 모양인가? 이 분포를 보고 판 경계를 어디에 그릴 수 있을까?',
    ],
    studentFollowUp:
      '비교 활동: 이어서 판 경계를 켜고 내가 예상한 경계와 자료의 판 경계선을 비교해 봅시다.',
  },
  {
    id: 'activity-2',
    numberLabel: '활동 2',
    title: '예외 찾기',
    stageLabel: '관찰 → 비교 → 설명',
    controlsGuide:
      '조작 안내: 판 경계 레이어를 ‘켜짐’으로 두고 지도를 확대하여 경계선 주변과 판 안쪽을 살펴봅니다.',
    studentQuestions: ['모든 지진이 표시된 판 경계선 위에 있는가?'],
    teacherExplanation:
      '판 내부 지진도 있으며 경계 모델의 단순화, 위치 추정과 지도 축척의 영향도 함께 고려해야 한다.',
  },
  {
    id: 'activity-3',
    numberLabel: '활동 3',
    title: '깊이 비교하기',
    stageLabel: '관찰 → 비교 → 설명',
    controlsGuide:
      '조작 안내: 판 경계 레이어를 ‘켜짐’으로 두고 ‘수렴 경계’를 관찰하면서 깊이 필터(‘70km 미만’, ‘70~300km 미만’, ‘300km 이상’)를 차례로 바꾸어 봅니다.',
    studentQuestions: ['얕은 지진과 깊은 지진은 같은 곳에 분포하는가?'],
    teacherExplanation:
      '섭입 지역에서 깊이 분포를 비교할 수 있지만, 최근 자료에 깊은 지진이 충분하지 않을 수 있다. 원하는 패턴이 보이지 않는 경우도 관찰 결과로 기록한다.',
  },
  {
    id: 'activity-4',
    numberLabel: '활동 4',
    title: '규모 조건 바꾸기',
    stageLabel: '관찰 → 비교 → 설명',
    controlsGuide:
      '조작 안내: 같은 기간을 유지한 상태에서 최소 규모를 ‘2.5 이상’과 ‘4.5 이상’으로 바꾸며 지도와 요약 카드의 변화를 비교합니다.',
    studentQuestions: ['조건을 바꾸니 무엇이 보이고 무엇이 사라지는가?'],
    teacherExplanation:
      '필터 조건은 우리가 관찰하는 자료의 범위를 바꾼다.',
  },
  {
    id: 'activity-5',
    numberLabel: '활동 5',
    title: '자료의 한계 찾기',
    stageLabel: '비교 · 정리 → 설명',
    controlsGuide:
      '조작 안내: 지금까지 살펴본 기간·규모·깊이 조건과 판 경계 화면을 바탕으로 이 자료가 보여 주는 범위와 한계를 이야기해 봅니다.',
    studentQuestions: [
      '오늘 화면만으로 어느 지역이 가장 안전한지 또는 다음 지진이 어디서 날지 알 수 있는가?',
    ],
    teacherExplanation:
      '짧은 기간의 사건 분포만으로 안전도나 미래 지진을 판단할 수 없다.',
  },
];

export function ClassroomInquiryPanel() {
  const [openTeacherNotes, setOpenTeacherNotes] = useState<Record<string, boolean>>({});

  const toggleTeacherNote = (id: string) => {
    setOpenTeacherNotes((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  };

  const explainableIds = INQUIRY_ACTIVITIES.filter((a) => Boolean(a.teacherExplanation)).map(
    (a) => a.id,
  );
  const areAllExpanded =
    explainableIds.length > 0 &&
    explainableIds.every((id) => Boolean(openTeacherNotes[id]));

  const handleToggleAll = () => {
    const nextValue = !areAllExpanded;
    const nextState: Record<string, boolean> = {};
    explainableIds.forEach((id) => {
      nextState[id] = nextValue;
    });
    setOpenTeacherNotes(nextState);
  };

  return (
    <section
      aria-label="수업에서 탐구하기"
      className="flex flex-col gap-5 rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-col gap-3 border-b border-slate-200 pb-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2 text-sky-800">
            <BookOpen className="h-5 w-5 shrink-0" aria-hidden="true" />
            <h2 className="text-lg font-bold tracking-tight text-slate-900 sm:text-xl">
              수업에서 탐구하기
            </h2>
          </div>
          <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
            탐구 흐름: <strong className="font-semibold text-slate-900">1. 관찰</strong> →{' '}
            <strong className="font-semibold text-slate-900">2. 예상</strong> →{' '}
            <strong className="font-semibold text-slate-900">3. 비교</strong> →{' '}
            <strong className="font-semibold text-slate-900">4. 설명</strong> · 각 활동의 조작
            안내를 따라 위의 지도와 필터를 직접 조절해 보세요.
          </p>
        </div>

        <button
          type="button"
          onClick={handleToggleAll}
          className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 self-start whitespace-nowrap rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:self-auto sm:text-sm"
        >
          {areAllExpanded ? (
            <>
              <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>교사용 해설 모두 접기</span>
            </>
          ) : (
            <>
              <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>교사용 해설 모두 펼치기</span>
            </>
          )}
        </button>
      </div>

      <ol className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        {INQUIRY_ACTIVITIES.map((activity, index) => {
          const isLastOdd =
            INQUIRY_ACTIVITIES.length % 2 === 1 && index === INQUIRY_ACTIVITIES.length - 1;
          const isOpen = Boolean(openTeacherNotes[activity.id]);

          return (
            <li
              key={activity.id}
              className={`flex flex-col justify-between gap-4 rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5 ${
                isLastOdd ? 'lg:col-span-2' : ''
              }`}
            >
              <div className="flex flex-col gap-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2 border-b border-slate-200/80 pb-2.5">
                  <h3 className="text-base font-bold text-slate-900">
                    {activity.numberLabel}. {activity.title}
                  </h3>
                  <span className="text-xs font-medium text-sky-800">
                    {activity.stageLabel}
                  </span>
                </div>

                <p className="text-xs leading-relaxed text-slate-600 sm:text-sm">
                  {activity.controlsGuide}
                </p>

                <div className="flex flex-col gap-1.5 rounded-lg border border-slate-200 bg-white p-3.5">
                  <p className="text-xs font-semibold text-sky-800">학생용 질문</p>
                  {activity.studentQuestions.map((question) => (
                    <p
                      key={question}
                      className="text-sm font-medium leading-relaxed text-slate-900"
                    >
                      {question}
                    </p>
                  ))}
                  {activity.studentFollowUp && (
                    <p className="mt-1 border-t border-slate-100 pt-2 text-xs leading-relaxed text-slate-700 sm:text-sm">
                      {activity.studentFollowUp}
                    </p>
                  )}
                </div>
              </div>

              {activity.teacherExplanation && (
                <div className="flex flex-col gap-2">
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    aria-controls={`${activity.id}-teacher-note`}
                    onClick={() => toggleTeacherNote(activity.id)}
                    className="inline-flex min-h-[40px] w-fit items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-sky-600 hover:text-sky-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sky-600 sm:text-sm"
                  >
                    {isOpen ? (
                      <>
                        <ChevronUp className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>교사용 해설 접기</span>
                      </>
                    ) : (
                      <>
                        <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
                        <span>교사용 해설 펼치기</span>
                      </>
                    )}
                  </button>

                  {isOpen && (
                    <div
                      id={`${activity.id}-teacher-note`}
                      className="rounded-lg border border-slate-200 bg-white p-3.5 text-xs leading-relaxed text-slate-700 sm:text-sm"
                    >
                      <p className="mb-1 text-xs font-semibold text-slate-900">
                        교사용 해설
                      </p>
                      <p>{activity.teacherExplanation}</p>
                    </div>
                  )}
                </div>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

# 분석 개선 루프 (Feedback → replay → fix)

사이트의 「분석이 틀렸나요?」 카드로 사용자가 고친 내용이 모이고, 매주 그걸로 분석 규칙을 점검합니다.

## 1. 모이는 데이터

Firestore 컬렉션 `feedback`, 문서 하나에 분석 하나:

| 필드 | 내용 |
|---|---|
| `ev` | 종목 `lj` `sj` `mb` `su` |
| `ver` | 보낸 사이트 버전 (`FB_VER`) |
| `at` | 보낸 시각 |
| `fps` | 분석 프레임 속도 |
| `auto` (JSON) | 사이트가 낸 결과: `main`, `keys` [[이름, 초]], 영상 크기 `vw` `vh`, 키 `h`, 기준 보정 여부 `cal`, 모델, 정밀도 |
| `fix` (JSON) | 사용자가 고친 것: `keys` {이름: 초}, 실제 값 `val`, 메모 `memo` |
| `fr` (JSON) | 프레임마다 `[t, 화면 관절 33×(x,y,vis), 3D 관절 33×(x,y,z,vis)]` |

영상, 사진, 이름, 성별, 학년은 보내지 않습니다. 사용자가 동의에 체크해야 보내집니다.

## 2. Firebase 설정 (한 번만)

1. console.firebase.google.com → 프로젝트 만들기 (애널리틱스 꺼도 됨, 무료 Spark 요금제, 카드 등록 없음)
2. 빌드 → Firestore Database → 데이터베이스 만들기 → 위치 `asia-northeast3 (서울)` → 프로덕션 모드
3. 규칙 탭에 아래를 붙여 넣고 게시
4. 프로젝트 설정(톱니바퀴) → 내 앱 → 웹 앱 추가(</>) → 표시되는 `projectId`, `apiKey`를 `index.html`의 `const FB={projectId:'',apiKey:''}`에 넣기

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /feedback/{id} {
      // 관절 숫자와 고친 내용뿐이라 읽기는 공개: 매주 점검이 비밀번호 없이 받아 갑니다
      allow read: if true;
      allow create: if request.resource.data.keys().hasOnly(['ev','ver','at','fps','auto','fix','fr'])
        && request.resource.data.ev in ['lj','sj','mb','su']
        && request.resource.data.fr is string && request.resource.data.fr.size() < 900000
        && request.resource.data.auto is string && request.resource.data.auto.size() < 5000
        && request.resource.data.fix is string && request.resource.data.fix.size() < 3000;
      allow update, delete: if false;
    }
  }
}
```

웹 `apiKey`는 비밀번호가 아닙니다. 무엇을 쓸 수 있는지는 위 규칙이 정합니다.

## 3. 도구

```bash
npm i playwright           # 크롬은 이미 깔려 있으면 그대로 씀; ffmpeg 필요
node tools/fetch-feedback.mjs <projectId> <apiKey> feedback        # 새 피드백 내려받기
node tools/replay.mjs feedback                                    # 지금 코드로 다시 분석해서 고친 값과 비교
node tools/replay.mjs tests/fixtures                              # 회귀 테스트 (정답을 아는 실제 영상들)
```

`replay.mjs`는 같은 크기의 빈 영상을 띄우고 `#debug`의 `__inject`로 관절 데이터만 다시 분석합니다.
공 색은 없어서 메디신볼 놓는 순간은 손 기준으로 바뀔 수 있습니다.

## 4. 매주 점검 순서

1. 피드백을 내려받고 `replay.mjs feedback`으로 지금 코드가 고친 값과 얼마나 다른지 표로 만든다.
2. 같은 종류의 틀림을 묶는다 (예: "착지를 0.1초 늦게 잡음, 12건"). 한두 건짜리 이상한 값, 장난, 동작과 안 맞는 메모는 빼고 이유를 적는다.
3. 원인이 되는 규칙을 `index.html`에서 찾아 고친다. 숫자 하나 맞추는 땜질 말고, 왜 틀렸는지 설명되는 고침만.
4. `replay.mjs tests/fixtures`가 통과하고, 피드백 재분석의 오차가 줄었는지 확인한다. 나빠진 게 있으면 되돌린다.
5. 고친 피드백 중 대표적인 것을 `tests/fixtures/`에 정답(`truth`)과 함께 추가한다 (메모는 지움).
6. `reports/YYYY-MM-DD.md`에 결과를 쓴다: 받은 건수, 묶은 틀림, 고친 것과 근거, 전후 오차, 고치지 않은 것.
7. 사이트 반영은 사람이 보고 승인한 뒤에만.

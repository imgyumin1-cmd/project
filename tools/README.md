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
| `ref` | 분석 번호. 드라이브 영상 파일 이름과 같음 (`<ref>.mp4` 또는 `.webm`) |
| `kind` | `fix` = 사용자가 고친 것, `auto` = 「분석 개선에 참여하기」로 자동 전송 (고친 것 없음) |
| `clip` | 이 분석의 영상이 드라이브에 있는지 |

이름, 성별, 학년, 원본 영상은 보내지 않습니다. 사용자가 동의에 체크해야 보내집니다.

영상은 따로, 만 14세 이상이 선택했을 때만 구글 드라이브로 갑니다: 동작 구간(첫 핵심 장면 −0.5초 ~ 마지막 +0.5초, 최대 8초)만,
검은 띠를 잘라내고 짧은 변 480px로 다시 녹화한 것. 파일 설명(JSON)에 `t0` `t1`(원본 영상 기준 시작·끝 초), 원본 크기 `vw` `vh`,
자른 영역 `crop`, 삭제 코드 해시 `h`가 있습니다. 1년 지나면 매일 정리(`cleanup`)가 휴지통으로 보냅니다.
사용자는 사이트의 개인정보 처리방침 페이지에서 직접 지울 수 있습니다.

## 2. Firebase 설정 (한 번만)

1. console.firebase.google.com → 프로젝트 만들기 (애널리틱스 꺼도 됨, 무료 Spark 요금제, 카드 등록 없음)
2. 빌드 → Firestore Database → 데이터베이스 만들기 → 위치 `asia-northeast3 (서울)` → 프로덕션 모드
3. 규칙 탭에 아래를 붙여 넣고 게시
4. 프로젝트 설정(톱니바퀴) → 내 앱 → 웹 앱 추가(</>) → 표시되는 `projectId`, `apiKey`를 `config.js`의 `fb`에 넣기

### 영상 저장소 (구글 드라이브, 한 번만)

1. 구글 드라이브에 폴더를 만들고(공유하지 않음), 주소의 `/folders/` 뒤 문자열(폴더 ID)을 복사
2. script.google.com → 새 프로젝트 → `tools/apps-script/Code.gs` 내용을 붙여 넣고 `FOLDER_ID`에 폴더 ID 넣기 → 저장
3. 위쪽 함수 선택에서 `setup` → 실행 → 권한 허용 (매일 1년 지난 영상 정리 예약)
4. 배포 → 새 배포 → 유형 「웹 앱」, 실행 사용자 「나」, 액세스 권한 「모든 사용자」 → 배포 → 웹 앱 URL을 `config.js`의 `clipUrl`에 넣기

```
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /feedback/{id} {
      // 관절 숫자와 고친 내용뿐이라 읽기는 공개: 매주 점검이 비밀번호 없이 받아 갑니다
      allow read: if true;
      allow create: if request.resource.data.keys().hasOnly(['ev','ver','at','fps','auto','fix','fr','ref','kind','clip'])
        && request.resource.data.ev in ['lj','sj','mb','su']
        && request.resource.data.kind in ['fix','auto']
        && request.resource.data.ref is string && request.resource.data.ref.size() <= 36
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
node tools/analyze-video.mjs <clip.mp4> <ev> [키]                  # 드라이브 영상으로 자세 인식부터 전부 다시 (시간 + t0 = 원본 기준)
```

`replay.mjs`는 같은 크기의 빈 영상을 띄우고 `#debug`의 `__inject`로 관절 데이터만 다시 분석합니다.
공 색은 없어서 메디신볼 놓는 순간은 손 기준으로 바뀔 수 있습니다.

## 4. 매주 점검 순서

1. 피드백을 내려받고 `replay.mjs feedback`으로 지금 코드가 고친 값과 얼마나 다른지 표로 만든다.
   `clip`이 있는 건 구글 드라이브 폴더에서 `<ref>` 영상을 받아 직접 보고(프레임 추출), 고친 값이 맞는지, 공·발·손이 어디 있는지 확인한다.
   필요하면 `analyze-video.mjs`로 자세 인식부터 다시 돌린다 (공 추적, 다른 모델 비교).
2. 같은 종류의 틀림을 묶는다 (예: "착지를 0.1초 늦게 잡음, 12건"). 한두 건짜리 이상한 값, 장난, 동작과 안 맞는 메모는 빼고 이유를 적는다.
3. 원인이 되는 규칙을 `index.html`에서 찾아 고친다. 숫자 하나 맞추는 땜질 말고, 왜 틀렸는지 설명되는 고침만.
4. `replay.mjs tests/fixtures`가 통과하고, 피드백 재분석의 오차가 줄었는지 확인한다. 나빠진 게 있으면 되돌린다.
5. 고친 피드백 중 대표적인 것을 `tests/fixtures/`에 정답(`truth`)과 함께 추가한다 (메모는 지움).
6. `reports/YYYY-MM-DD.md`에 결과를 쓴다: 받은 건수, 묶은 틀림, 고친 것과 근거, 전후 오차, 고치지 않은 것.
7. 사이트 반영은 사람이 보고 승인한 뒤에만.

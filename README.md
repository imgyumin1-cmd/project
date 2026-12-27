# LEAP (리프) · 체대입시 실기 동작 코치

실기 영상을 올리면 브라우저 안에서 자세를 인식해 관절 각도와 타이밍을 재고 고칠 점을 코칭해 주는 정적 웹사이트입니다. 기록은 짐작하지 않고 방문자가 직접 잰 값을 넣습니다.

- 지원 종목: 제자리멀리뛰기, 메디신볼 던지기 (서전트점프, 윗몸일으키기는 2026-12-25에 뺌)
- 영상은 서버로 올라가지 않고 방문자 브라우저에서만 분석됩니다.
- 기본 코칭은 측정값으로 자동 생성되고, AI 코칭은 방문자가 넣은 무료 Gemini 키(또는 OpenAI 호환 주소)로 동작합니다.

## 구성
| 파일 | 내용 |
| --- | --- |
| `index.html` | 화면, 분석 로직, 코칭 |
| `vision_bundle.mjs`, `wasm/` | MediaPipe Tasks Vision 0.10.21 (Apache-2.0) |
| `pose.task` | MediaPipe Pose Landmarker full 모델 (Apache-2.0) |
| `leap.js`, `athlete.js`, `jump302.js`, `jump302.webp`, `model.js` | 스크롤로 넘겨 보는 302cm 점프, 결과의 3D 몸, 「내 영상에서 보기」의 302cm 선수. 세 곳이 같은 그림입니다. 어떻게 만들었는지, 어떻게 켜는지는 `tools/README.md` 7 |
| `lib/` | three.js 0.170.0 (MIT, `lib/THREE-LICENSE`): 결과의 3D 자세와 302cm 점프. `clip-worker.js`: 참여자가 보낼 영상을 빠르게 만드는 것 (Mediabunny 1.66.8, MPL-2.0, `lib/MEDIABUNNY-LICENSE`; 고칠 곳은 `tools/clip-worker.src.mjs`) |
| `fonts/pretendard/` | Pretendard Variable 1.3.9 웹 글꼴 (SIL OFL 1.1, `fonts/pretendard/LICENSE.txt`). 외부 CDN 없이 사이트에서 직접 제공 |
| `privacy.html` | 개인정보 처리방침 |
| `tools/`, `tests/fixtures/` | 분석 점검 도구와 회귀 테스트 (`tools/README.md`) |
| `manifest.webmanifest`, `sw.js`, `icon-*.png` | 홈 화면 앱 설치와 엔진 저장(두 번째 접속부터 다운로드 없이 시작). 엔진, 모델, 글꼴 파일을 바꾸면 `sw.js`의 `VERSION`을 올려야 합니다. 앱 이름과 아이콘은 버전을 올리지 않아도 다음 방문에 바뀝니다. |
| `.claude/skills/` | anthropics/skills에서 가져온 관련 스킬 (Apache-2.0) |

## 배포
빌드가 필요 없는 정적 파일입니다. GitHub Pages, Netlify, Vercel, Cloudflare Pages 어디에 올려도 됩니다.

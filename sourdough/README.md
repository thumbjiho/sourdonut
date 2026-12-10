# Sourdough

디자인 시스템을 관리하는 방법이자 그 방법을 돌리는 도구입니다. 시스템의 값과 부품을 한 곳에 두고, 그것을 쓰는 제품의 코드를 읽어 무엇이 어디에 쓰이는지 카탈로그로 보여 줍니다. SourDonut 은 이 방법으로 관리하는 첫 디자인 시스템입니다.

이 폴더(엔진)에는 어떤 디자인 시스템에도 속하지 않는 것만 둡니다. 시스템마다 다른 것은 프로젝트 쪽의 `sourdough.config.json` 과 카탈로그 내용 파일에 둡니다.

지금 이 엔진으로 관리하는 프로젝트는 둘입니다.

- SourDonut: 이 저장소 뿌리. CSS 변수 토큰과 `@component` 주석을 정해진 방식으로 읽습니다
- aprism: `../aprism 디자인시스템`. Tailwind 테마와 TSX 컴포넌트라 플러그인으로 읽습니다(`catalog/sourdough_plugin.py`, `catalog/vite.mjs`)

## 방법

1. **토큰**: 값은 CSS 변수 하나의 파일에 둡니다. 어두운 테마가 기본이고 밝은 테마는 선택자 블록 하나로 덮습니다. 토큰은 이름 규칙으로 묶음(기본 색, 의미, 타이포그래피, 간격 등)에 들어갑니다.
2. **컴포넌트**: 클래스 기반 CSS 에 `/* @component <key> */` 주석으로 경계를 둡니다. 경계 안에서 쓰는 `var(--토큰)` 이 그 컴포넌트가 기대는 토큰입니다.
3. **층**: 컴포넌트가 어느 파일에 있는지가 층입니다. 여러 제품이 쓰는 공통, 한 제품만 쓰는 로컬, 아직 쓰는 곳이 없는 제안처럼 나눕니다. 층을 옮기는 것은 파일을 옮기는 것입니다.
4. **원래 위치**: 시스템으로 합치기 전의 원래 클래스·컴포넌트 이름과 색 값을 `origins.json` 에 적습니다. 스캐너가 제품 코드에서 그 이름이 화면별로 몇 번 나오는지 셉니다.
5. **사용 현황**: 토큰 → 컴포넌트 → 제품 화면을 잇는 그래프로, 무엇을 바꾸면 어디가 바뀌는지 봅니다.

## 두 문서

카탈로그는 두 문서로 이루어집니다. Storybook 의 manager 와 preview 처럼 나뉩니다.

- **화면 문서**: 사이드바, 설명, 표, 그래프 같은 Sourdough 의 화면입니다. Sourdough 는 SourDonut 으로 그리고, 보여 주는 시스템의 CSS 는 읽지 않습니다(엔진 밖에서 가져오는 CSS 는 빌드에서 뺍니다)
- **미리보기 문서**(iframe): 보여 주는 시스템의 CSS 와 컴포넌트만 담습니다. 화면의 CSS·상속 값·CSS 변수는 문서가 달라 닿지 않습니다

Sourdough 의 디자인 시스템이 보여 주는 시스템을 덮어쓰는 일은 없어야 합니다. 그래서 미리보기 문서에는 엔진 CSS 를 넣지 않습니다. 다음 둘만 예외로 둡니다.

- 문서 여백(`margin: 0`): 가장 먼저 선언한 레이어에 두어서, 보여 주는 시스템이 정하면 그것이 이깁니다
- 문서 바탕(`html`, `body`): 캔버스와 카드가 비쳐 보이도록 늘 투명하게 둡니다. 시스템이 페이지에 칠한 바탕은 미리보기에서 쓰지 않습니다
- 카드 테두리, 조합 표 이름표 같은 화면 쪽 요소: 그 요소에만 인라인으로 줍니다

빌드 결과는 미리보기 문서를 안에 묶은 HTML 한 파일입니다. 미리보기 문서는 `<out 이름>.preview.html` 로도 함께 둡니다. blob 문서를 열 수 없는 곳(claude.ai 아티팩트 등)에는 두 파일을 함께 올리고, 화면 페이지에 `<script>window.SOURDOUGH_PREVIEW_URL = "preview.html"</script>` 를 넣습니다. 아티팩트 주소는 해시를 `#이름` 꼴만 넘기므로, 컴포넌트 페이지 링크는 `…#confirmDialog` 처럼 컴포넌트 이름만 붙입니다. 제목 옆 "링크 복사"는 이 꼴의 링크를 복사합니다. 아티팩트 안에서는 바깥 주소를 알 수 없으므로 화면 페이지에 `window.SOURDOUGH_SHARE_URL = "https://claude.ai/artifact/…"` 를 넣습니다.

화면 문서의 색·글꼴·모서리는 `catalog.chrome` 으로 보여 주는 시스템의 토큰에서 가져올 수 있습니다. 스캔한 값을 테마별로 풀어 화면 문서에만 넣으므로 반대 방향으로는 닿지 않습니다.

## 구성

- `scan/scan.py`: 스캐너. 설정을 읽어 토큰, 컴포넌트 → 토큰, 층, 제품별 사용 현황, 원래 색 값을 하나의 JSON(`data`)으로 씁니다
- `app/`: 카탈로그 앱(Vite + React). 설정의 `catalog.entry` 파일과 스캔 결과를 읽어 단일 HTML 을 만듭니다
- `build.sh`: 스캔과 빌드를 한 번에 합니다
- `dev.sh`: 스캔 없이 지금 데이터로 개발 서버를 띄웁니다(화면 서버와 미리보기 서버 5174)

```bash
zsh sourdough/build.sh <프로젝트 폴더> --repo <제품 id>=<클론 경로>
```

## 설정: `sourdough.config.json`

| 키 | 뜻 |
| --- | --- |
| `name` | 디자인 시스템 이름 |
| `plugin` | 프로젝트 플러그인(파이썬). 아래 참고 |
| `system.tokens` | 토큰 CSS 파일 |
| `system.darkSelector` | 어두운 테마 블록의 선택자. 없으면 밝은 테마 블록 앞의 모든 선언을 어두운 테마로 읽습니다 |
| `system.lightSelector` | 밝은 테마 블록의 선택자. 없으면 한 테마만 읽습니다 |
| `system.origins` | 원래 위치 파일 |
| `system.tiers` | 층 목록 `{ id, label, css? }`. 위에서부터 사이드바·개요 순서입니다. `css` 가 없으면 플러그인이 층을 정합니다 |
| `tokenGroups` | 토큰 묶음 `{ id, match }`. 정규식을 위에서부터 맞춰 처음 맞는 묶음에 넣습니다. 마지막은 빈 `match` 로 나머지를 받습니다 |
| `products` | 시스템을 쓰거나 쓸 제품 `{ id, kind, path, repo?, repoId?, scan }`. `repo` 가 있으면 클론 경로를 `--repo <repoId 또는 id>=<경로>` 로 받습니다 |
| `colorSources` | 원래 색 값의 횟수를 셀 제품 id |
| `data` | 스캔 결과를 쓸 경로 |
| `catalog` | 카탈로그: `entry`(내용 파일), `vite`(빌드에 더할 설정), `chrome`(화면 겉모습), `public`(그대로 복사할 폴더), `out`(만든 HTML 을 둘 곳), `favicon`, `lang`, `title`, `description`, `og` |
| `catalog.chrome.tokens` | 화면 토큰 이름(`bg`, `fg`, `line`, `font`, `r-m` 등 SourDonut 의미 토큰) → 보여 주는 시스템의 토큰 이름 또는 CSS 값. 간격·높이·글자 크기 체계는 화면 구조라 바꾸지 않습니다 |
| `catalog.chrome.css` | 화면 문서에 더할 CSS(글꼴 정의 등) |

경로는 프로젝트 폴더 기준입니다. `@<id>/...` 로 시작하면 `--repo` 로 받은 그 클론 안의 경로입니다(예: `@aprism/frontend/packages/design-system/src/styles/global.css`).

토큰 값이 `11 105 255` 처럼 색 채널만 적혀 있어도(Tailwind 의 `rgb(var(--x) / <alpha>)` 방식) 엔진이 알아보고 `rgb()` 로 칠합니다.

### 제품 스캔 방식(`scan.type`)

- `jsx`: React 코드. `root` 아래 파일에서 `className` 의 클래스와 `<Tag>` 를 셉니다. 화면은 `areas` 의 경로 규칙 `{ match, area, capitalize? }` 로 정합니다. origins 의 `classes`·`jsx` 와 잇습니다
- `html`: 단일 HTML 파일(`file`). `<style>` 과 스크립트의 선택자를 셉니다. origins 의 `selectors`(선택자 → 화면)와 잇습니다
- `uses`: 시스템을 이미 쓰는 코드. `files` 에서 `jsx`·`classes` 표에 있는 이름을 세고, 화면은 그 줄을 감싼 함수 이름(`functionAreas`)으로 정합니다
- `plugin`: 플러그인의 `product_<function>(ctx, product, root)` 가 센다

### 플러그인

정해진 방식으로 읽을 수 없는 시스템은 프로젝트가 파이썬 파일 하나로 읽는 법을 줍니다. 있는 함수만 씁니다.

| 함수 | 돌려줄 것 |
| --- | --- |
| `tokens(ctx)` | CSS 밖의 토큰 `{ name: { value, light? } }`. Tailwind 테마의 간격·모서리 등 |
| `components(ctx)` | 컴포넌트 → 토큰과 층 `{ key: { tokens: { name: n }, tier } }` |
| `product_<이름>(ctx, product, root)` | 제품 사용 현황 `{ key: (이름 목록, Counter(화면 → 횟수)) }` |

`ctx` 에는 `project`, `repos`, `config`, `at`(경로 풀기), `read` 가 있습니다.

### 빌드 확장: `catalog.vite`

기본 내보내기 함수 `({ project, repos, at, here }) => Vite 설정 조각` 을 엔진 설정에 합칩니다. Tailwind 플러그인, 패키지 경로 별칭처럼 그 시스템을 그리는 데 필요한 것을 여기서 더합니다.

## 카탈로그 내용: `catalog.entry`

기본 내보내기 하나로 엔진에 넘깁니다. 보여 줄 시스템의 CSS 도 이 파일에서 읽습니다.

| 키 | 뜻 |
| --- | --- |
| `Brand` | 머리줄 왼쪽에 그릴 로고 컴포넌트 |
| `Provider` | 미리보기 문서의 바탕. 시스템의 루트 클래스, 툴팁·토스트 Provider 등 |
| `apiLabel` | 컴포넌트 페이지 API 표의 이름. 기본 "클래스" |
| `importFrom` | React import 경로. 기본 `system/react.jsx`. 컴포넌트마다 `imports` 로 import 문 전체를 줄 수도 있습니다 |
| `credit` | 사이드바 아래 한 줄 |
| `components` | 컴포넌트 key → `{ title, react, imports?, desc, api, controls, render?, code?, showcase?, thumb?, wide?, examples, candidate?, sections? }`. 조절값 `type` 은 `select`·`bool`·`text`·`number`. 개요 타일은 `thumb`, 없으면 `showcase`, 그것도 없으면 `render` 기본값으로 그립니다. `wide: true` 면 개요 탭의 미리보기와 제안 탭이 글 폭 대신 페이지 폭을 다 씁니다. `candidate` 가 있으면 맨 앞 "제안" 탭에 합칠지 정할 점과 `sections` 를 두고 그 탭으로 엽니다 |
| `candidate` | 후보 표시(사이드바·제목·개요 타일에 NEW, `badge` 를 주면 그 글자). `{ from, decide: [...], note?, badge?, title? }`. `title` 은 제안 탭 첫 섹션 제목(기본 "합칠지 정할 점"). `decide` 가 비면 그 섹션 없이 `sections` 만 둡니다 |
| `sections` | 컴포넌트 페이지에 더할 섹션 `[{ id, title, note?, body }]`. 화면 문서에 그립니다. 화면에만 쓰는 무거운 내용은 `import.meta.env.SOURDOUGH_DOCUMENT === "chrome"` 일 때만 넣으면 미리보기 문서에서 빠집니다 |
| `groups` | 사이드바 묶음 `[이름, [key...]]` |
| `controlDesc` | 속성 이름 → 설명 |
| `tokenPages` | 토큰 페이지 `{ id, title, meta, Page, toc }` |
| `tokenPageOf` | 토큰 묶음 → 그 토큰을 설명하는 페이지 id |
| `graphModes` | 그래프의 토큰 종류 `{ value, label, group }` |

내용 파일은 `@sourdough/kit` 에서 `data`, `Section`, `Table`, `Code`, `Ref`, `tokensOf`, `startsWith`, `usersOf`, `resolve`, `deepResolve`, `closure`, `swatchOf`, `paintOf` 를 가져다 씁니다.

## 아직 남은 것

- 미리보기 안의 오버레이(다이얼로그, 팝오버)는 그 iframe 크기 안에서만 열립니다
- 엔진은 아직 SourDonut 저장소 안에 있습니다. 따로 떼면 `ui.js` 의 상대 경로를 패키지 의존으로 바꿉니다

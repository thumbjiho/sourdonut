// Sourdough 카탈로그 앱. 보여 줄 프로젝트는 SOURDOUGH_PROJECT(기본: 이 저장소 뿌리)의 sourdough.config.json 이 정한다.
// 두 문서로 나눠 빌드한다(SOURDOUGH_TARGET).
// - preview: 미리보기 문서. 보여 주는 시스템의 CSS 와 컴포넌트만 담는다. 화면(Sourdough)의 CSS 는 들어가지 않는다
// - chrome(기본): 화면 문서. 보여 주는 시스템의 CSS 는 빼고, 설명·데이터와 함께 미리보기 문서를 묶어 넣는다
import react from "@vitejs/plugin-react";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, mergeConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

const here = path.dirname(fileURLToPath(import.meta.url));
const project = path.resolve(process.env.SOURDOUGH_PROJECT ?? path.join(here, "../.."));
const config = JSON.parse(fs.readFileSync(path.join(project, "sourdough.config.json"), "utf8"));
const catalog = config.catalog;
const modules = path.join(here, "node_modules") + "/";
const target = process.env.SOURDOUGH_TARGET === "preview" ? "preview" : "chrome";
const PREVIEW_OUT = path.join(here, "dist-preview");
// 레포가 있는 제품의 클론 경로: build.sh 가 --repo 로 받은 것을 넘긴다. 설정 경로의 "@<id>/..." 를 이것으로 푼다
const repos = JSON.parse(process.env.SOURDOUGH_REPOS ?? "{}");
const at = (p) => {
  const m = /^@([\w-]+)\/(.*)$/.exec(p);
  return m && repos[m[1]] ? path.join(repos[m[1]], m[2]) : path.join(project, p);
};

const escapeHtml = (s = "") => s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
// index.html 의 머리 정보: 제목, 설명, 공유 카드, 탭 아이콘을 설정에서 채운다
const head = () => {
  const tags = [`<title>${escapeHtml(catalog.title ?? config.name)}</title>`];
  if (catalog.description) tags.push(`<meta name="description" content="${escapeHtml(catalog.description)}" />`);
  const og = catalog.og;
  if (og) {
    tags.push('<meta property="og:type" content="website" />');
    for (const [key, value] of Object.entries({ url: og.url, title: og.title, description: og.description, image: og.image })) if (value) tags.push(`<meta property="og:${key}" content="${escapeHtml(value)}" />`);
    if (og.image) tags.push('<meta property="og:image:width" content="1200" />', '<meta property="og:image:height" content="630" />', '<meta name="twitter:card" content="summary_large_image" />');
  }
  if (catalog.favicon) {
    const svg = fs.readFileSync(at(catalog.favicon), "utf8").replace(/\s+/g, " ").replace(/> </g, "><").trim();
    tags.push(`<link rel="icon" type="image/svg+xml" href="data:image/svg+xml,${encodeURIComponent(svg)}" />`);
  }
  return tags.join("\n    ");
};

// 화면 문서에서는 보여 주는 시스템의 CSS 를 읽지 않는다. 엔진(src/) 밖에서 가져오는 CSS 는 모두 빈 파일로 바꾼다
const EMPTY_CSS = "\0sourdough-empty.css";
const stripContentCss = {
  name: "sourdough-strip-content-css",
  enforce: "pre",
  resolveId(source, importer) {
    if (!importer || !/\.css($|\?)/.test(source)) return null;
    return importer.startsWith(path.join(here, "src") + path.sep) ? null : EMPTY_CSS;
  },
  load: (id) => (id === EMPTY_CSS ? "" : null),
};

// 색 채널 값("11 105 255")도 칠할 수 있게 var() 를 끝까지 풀어 실제 CSS 값을 얻는다(엔진 tokens.js 와 같은 규칙)
const CHANNELS = /^\d+(\.\d+)?\s+\d+(\.\d+)?\s+\d+(\.\d+)?(\s*\/\s*[\d.]+%?)?$/;
const deepValue = (tokens, name, theme, seen = new Set([name])) => {
  const token = tokens[name];
  const decl = (theme === "light" && token.light) || token.value;
  return decl.replace(/var\(--([\w-]+)\)/g, (whole, ref) => (tokens[ref] && !seen.has(ref) ? deepValue(tokens, ref, theme, new Set([...seen, ref])) : whole));
};
// 채널 값은 맨 바깥에서 한 번만 rgb() 로 감싼다
const resolveToken = (tokens, name, theme) => {
  const value = deepValue(tokens, name, theme).trim();
  return CHANNELS.test(value) ? `rgb(${value})` : value;
};
// 화면 문서의 겉모습을 보여 주는 시스템의 값으로: catalog.chrome.tokens 는 화면 토큰 이름 → 그 시스템의 토큰 이름(또는 CSS 값)
// 스캔 결과에서 테마별 실제 값으로 풀어 화면 문서에만 넣는다. 미리보기 문서와는 문서가 달라 닿지 않는다
// catalog.chrome.css 는 화면 문서에 더할 CSS(글꼴 정의 등)
const CHROME_CSS = "\0sourdough-chrome.css";
const chromeCss = () => {
  const chrome = catalog.chrome ?? {};
  const imports = (chrome.css ?? []).map((p) => `@import ${JSON.stringify(at(p))};`);
  const entries = Object.entries(chrome.tokens ?? {});
  if (!entries.length) return imports.join("\n");
  const tokens = JSON.parse(fs.readFileSync(at(config.data), "utf8")).tokens;
  const block = (theme) => entries.map(([name, value]) => `  --${name}: ${tokens[value] ? resolveToken(tokens, value, theme) : value};`).join("\n");
  return [...imports, `.c-app {\n${block("dark")}\n}`, `:root[data-theme="light"] .c-app {\n${block("light")}\n}`].join("\n");
};
let building = false;
const chromePlugin = {
  name: "sourdough-chrome",
  config: (_, { command }) => { building = command === "build"; },
  resolveId: (id) => (id === "virtual:sourdough-chrome.css" ? CHROME_CSS : id === "virtual:sourdough-preview" ? "\0sourdough-preview" : null),
  load(id) {
    if (id === CHROME_CSS) return chromeCss();
    // 빌드에서는 먼저 만든 미리보기 문서를 문자열로 묶는다. 개발 중에는 미리보기 서버 주소를 쓴다
    if (id === "\0sourdough-preview") {
      if (!building) return "export default null;";
      const file = path.join(PREVIEW_OUT, "preview.html");
      if (!fs.existsSync(file)) throw new Error("미리보기 문서가 없습니다. SOURDOUGH_TARGET=preview 로 먼저 빌드하세요");
      return `export default ${JSON.stringify(fs.readFileSync(file, "utf8"))};`;
    }
    return null;
  },
};

const base = defineConfig({
  plugins: [
    ...(target === "chrome" ? [stripContentCss, chromePlugin] : []),
    react(),
    viteSingleFile(),
    { name: "sourdough-head", transformIndexHtml: (html) => html.replace("<!-- sourdough:head -->", head()).replace('lang="ko"', `lang="${catalog.lang ?? "ko"}"`) },
  ],
  publicDir: target === "chrome" && catalog.public ? at(catalog.public) : false,
  // 내용 파일이 어느 문서에 들어가는지 알 수 있게 한다. 화면에만 쓰는 무거운 것(보고서 등)을 미리보기 문서에서 뺄 때 쓴다
  define: { "import.meta.env.SOURDOUGH_DOCUMENT": JSON.stringify(target) },
  resolve: {
    alias: [
      // 프로젝트 폴더의 파일도 이 앱의 react 를 쓰게 한다
      { find: /^react(\/.*)?$/, replacement: modules + "react$1" },
      { find: "@sd-catalog", replacement: at(catalog.entry) },
      { find: "@sd-data", replacement: at(config.data) },
      { find: "@sourdough/kit", replacement: path.join(here, "src/kit.jsx") },
    ],
  },
  server: { fs: { allow: [project, path.join(here, "../.."), ...Object.values(repos)] } },
  build: target === "preview"
    ? { outDir: PREVIEW_OUT, emptyOutDir: true, rollupOptions: { input: path.join(here, "preview.html") } }
    : { outDir: "dist", emptyOutDir: true, rollupOptions: { input: path.join(here, "index.html") } },
});

// 프로젝트가 빌드에 더할 것(Tailwind 같은 CSS 처리, 경로 별칭 등): catalog.vite 파일의 기본 내보내기 함수가 설정 조각을 돌려준다
export default async () => {
  if (!catalog.vite) return base;
  const { default: extend } = await import(at(catalog.vite));
  return mergeConfig(base, await extend({ project, repos, at, here }));
};

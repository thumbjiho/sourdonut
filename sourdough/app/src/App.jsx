import { useEffect, useRef, useState } from "react";
import project from "@sd-catalog";
import { Button, Icon, IconButton, Search, Select, Switch, Tip } from "./ui.js";
import { Code, data, Section, swatchOf, Table } from "./kit.jsx";
import { TokenGraph } from "./graph.jsx";
import { PreviewFrame, setPreviewTheme } from "./frame.jsx";
import { product, valuesOf } from "./matrix.js";

// 디자인 시스템마다 다른 것은 모두 프로젝트의 카탈로그 설정(@sd-catalog)과 스캔 결과(data)에서 온다
const COMPONENTS = project.components;
const CONTROL_DESC = project.controlDesc ?? {};
const GROUPS = project.groups;
const TOKEN_PAGES = project.tokenPages ?? [];
const TOKEN_PAGE_OF = project.tokenPageOf ?? {};
// 컴포넌트 페이지의 API 표 이름(SourDonut 은 클래스, React 컴포넌트 시스템은 속성)과 React import 경로
const API_LABEL = project.apiLabel ?? "클래스";
const importOf = (spec) => spec.imports ?? `import { ${spec.react} } from "${project.importFrom ?? "system/react.jsx"}"`;

// ── 틀 ──
const Toc = ({ items }) => (
  <nav className="c-toc" aria-label="이 페이지에서">
    {items.length > 0 && <span>이 페이지에서</span>}
    {items.map(([key, title]) => (
      <a key={key} href={"#" + key} onClick={(e) => { e.preventDefault(); document.getElementById(key)?.scrollIntoView({ behavior: "smooth" }); }}>{title}</a>
    ))}
  </nav>
);

// 후보 표시: 점 하나. 시스템에 합칠지 정하기 전인 컴포넌트(umjo-ui 에서 옮겨 온 것, 새로 제안한 것)
// 이 컴포넌트 페이지의 공유 링크를 복사한다. 아티팩트 안에서는 바깥 주소를 알 수 없어 SOURDOUGH_SHARE_URL 로 받는다.
// 링크는 "#컴포넌트이름" 꼴(아티팩트가 넘겨 주는 해시)
const shareUrlOf = (id) => (window.SOURDOUGH_SHARE_URL ?? window.location.href.split("#")[0]) + "#" + id;
const copyText = async (text) => {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    // 권한이 막힌 iframe 에서는 예전 방식으로
    const area = Object.assign(document.createElement("textarea"), { value: text });
    area.style.cssText = "position:fixed;opacity:0";
    document.body.append(area);
    area.select();
    document.execCommand("copy");
    area.remove();
  }
};
function CopyLink({ id }) {
  const [copied, setCopied] = useState(false);
  return (
    <button type="button" className={"c-copylink" + (copied ? " is-done" : "")} aria-label={copied ? "복사했습니다" : "링크 복사"} title={copied ? "복사했습니다" : "링크 복사"}
      onClick={() => copyText(shareUrlOf(id)).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1600); })}>
      <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true">
        {copied ? <path d="M5.5 12.5l4.2 4.2L18.5 8" /> : <path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1.2 1.2M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1.2-1.2" />}
      </svg>
    </button>
  );
}

// 후보 표시. 지우자는 제안처럼 새것이 아닌 후보는 candidate.badge 로 글자를 바꾼다
const Badge = ({ candidate }) => <span className="c-badge" title="후보. 정하기 전입니다">{candidate.badge ?? "NEW"}</span>;
// 층: 공통(system/)과 로컬(local/<이름>/). 파일 위치로 정해지고 graph-data.json 의 tier 에 담긴다
const TIERS = data.tiers;
const tierOf = (key) => data.components[key]?.tier ?? "core";
const TIER_LABEL = Object.fromEntries(TIERS);
const groupsIn = (tier, keep = () => true) => GROUPS.map((group) => ({ ...group, keys: group.keys.filter((key) => tierOf(key) === tier && keep(key)) })).filter((group) => group.keys.length > 0);
const CANDIDATES = Object.keys(COMPONENTS).filter((key) => COMPONENTS[key].candidate);

const Crumbs = ({ items }) => <span className="c-crumbs">{items.join(" / ")}</span>;

// ── 컴포넌트 페이지 ──
const typeOf = (control) => (control.type === "select" ? control.options.map((o) => `'${o}'`).join(" | ") : control.type === "bool" ? "boolean" : control.type === "number" ? "number" : "string");

// 모두 보기를 켤 수 있는 조절값의 값 목록

function usePlayground(spec) {
  const initial = () => Object.fromEntries(spec.controls.map((c) => [c.name, c.initial]));
  const [props, setProps] = useState(initial);
  const [expanded, setExpanded] = useState([]);
  return {
    props,
    expanded,
    set: (name, value) => setProps({ ...props, [name]: value }),
    toggle: (name) => setExpanded(expanded.includes(name) ? expanded.filter((n) => n !== name) : [...expanded, name]),
    reset: () => { setProps(initial()); setExpanded([]); },
    // 모두 보기를 켤 수 있는 항목을 한꺼번에 켠다. 이미 다 켜져 있으면 끈다
    toggleAll: () => {
      const names = spec.controls.filter(valuesOf).map((c) => c.name);
      setExpanded(names.every((name) => expanded.includes(name)) ? [] : names);
    },
    allExpanded: spec.controls.filter(valuesOf).every((c) => expanded.includes(c.name)),
  };
}

// 모두 보기를 켠 항목들을 곱으로 늘어놓는다. 값이 가장 많은 것이 열, 그다음이 행, 나머지는 표를 위아래로 반복한다
// 캔버스 보기: 끌어서 옮기고 휠로 확대한다. 확대는 포인터 자리를 기준으로
const ZOOM_MIN = 0.25;
const ZOOM_MAX = 4;
const ZOOM_STEPS = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
const clampZoom = (z) => Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, z));
// 컴포넌트 위에서는 그 컴포넌트의 조작이 먼저다
const INTERACTIVE = "button, a, input, select, textarea, label, [role=slider], [role=switch], [role=checkbox], [contenteditable]";

function useCanvasView() {
  const ref = useRef(null);
  const [view, setView] = useState({ x: 0, y: 0, z: 1 });
  const drag = useRef(null);
  // 화면의 한 점(px, py: 캔버스 가운데 기준)을 고정한 채 배율을 바꾼다
  const zoomAt = (next, px = 0, py = 0) => setView((v) => {
    const z = clampZoom(next(v.z));
    const k = z / v.z;
    return { z, x: px - (px - v.x) * k, y: py - (py - v.y) * k };
  });
  // 휠 한 번: 포인터 자리를 기준으로 확대·축소. 미리보기 문서 위에서 굴린 휠도 여기로 온다
  const wheelAt = (clientX, clientY, deltaY, pinch) => {
    const r = ref.current.getBoundingClientRect();
    // 트랙패드 핀치(ctrlKey)는 작은 값이 자주 오므로 더 민감하게
    const factor = Math.exp(-deltaY * (pinch ? 0.01 : 0.0015));
    zoomAt((z) => z * factor, clientX - r.left - r.width / 2, clientY - r.top - r.height / 2);
  };
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const onWheel = (e) => {
      e.preventDefault();
      wheelAt(e.clientX, e.clientY, e.deltaY, e.ctrlKey);
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, []);
  const onPointerDown = (e) => {
    if (e.button !== 0 || e.target.closest(INTERACTIVE) || e.target.closest(".c-canvas__tools")) return;
    drag.current = { id: e.pointerId, sx: e.clientX, sy: e.clientY, vx: view.x, vy: view.y };
    e.currentTarget.setPointerCapture(e.pointerId);
    e.currentTarget.classList.add("is-dragging");
  };
  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    setView((v) => ({ ...v, x: d.vx + e.clientX - d.sx, y: d.vy + e.clientY - d.sy }));
  };
  const onPointerUp = (e) => {
    if (!drag.current) return;
    drag.current = null;
    e.currentTarget.classList.remove("is-dragging");
  };
  const step = (dir) => zoomAt((z) => (dir > 0 ? ZOOM_STEPS.find((s) => s > z + 0.001) ?? ZOOM_MAX : [...ZOOM_STEPS].reverse().find((s) => s < z - 0.001) ?? ZOOM_MIN));
  const reset = () => setView({ x: 0, y: 0, z: 1 });
  // 전체 보기: 내용이 캔버스 안에 다 들어오게 줄이고 가운데로. 이미 들어오면 100% 보다 키우지 않는다
  const content = useRef(null);
  // 캔버스와 내용의 크기를 지켜보다가, 전체 보기 배율을 다시 계산한다
  const [fitZ, setFitZ] = useState(1);
  useEffect(() => {
    const el = ref.current, inner = content.current;
    if (!el || !inner) return;
    const measure = () => setFitZ(clampZoom(Math.min(1, (el.clientWidth - 48) / inner.offsetWidth, (el.clientHeight - 96) / inner.offsetHeight)));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    observer.observe(inner);
    return () => observer.disconnect();
  }, []);
  const fit = () => setView({ x: 0, y: 0, z: fitZ });
  const near = (a, b) => Math.abs(a - b) < 0.001;
  const centered = near(view.x, 0) && near(view.y, 0);
  const isOrigin = centered && near(view.z, 1);
  const isFit = centered && near(view.z, fitZ);
  const panBy = (dx, dy) => setView((v) => ({ ...v, x: v.x + dx, y: v.y + dy }));
  return { ref, content, view, step, reset, fit, isOrigin, isFit, wheelAt, panBy, handlers: { onPointerDown, onPointerMove, onPointerUp, onPointerCancel: onPointerUp } };
}

function PlayStage({ id, spec, play }) {
  const canvas = useCanvasView();
  const { x, y, z } = canvas.view;
  // 점 간격: 16px 격자를 배율에 맞추되, 화면에서 12px 보다 촘촘해지면 두 배로 벌리고 24px 이상 벌어지면 반으로 좁힌다
  let dot = 16 * z;
  while (dot < 12) dot *= 2;
  while (dot >= 24) dot /= 2;
  // 미리보기 문서가 알려 준 내용 크기. 캔버스 안의 틀을 그 크기로 둔다
  const [size, setSize] = useState({ w: 0, h: 0 });
  const matrix = play.expanded.length > 0;
  return (
    <section id="preview" className="c-section">
      <div
        ref={canvas.ref}
        className="c-stage is-preview"
        style={{ backgroundSize: `${dot}px ${dot}px`, backgroundPosition: `calc(50% + ${x}px) calc(50% + ${y}px)` }}
        {...canvas.handlers}
      >
        <div ref={canvas.content} className={"c-canvas__in" + (matrix ? " is-matrix" : "")} style={{ transform: `translate(-50%, -50%) translate(${x}px, ${y}px) scale(${z})` }}>
          <PreviewFrame
            request={{ kind: "play", key: id, props: play.props, expanded: play.expanded }}
            style={{ width: size.w, height: size.h }}
            onSize={({ w, h }) => setSize({ w, h })}
            onPan={(m) => canvas.panBy(m.dx, m.dy)}
            onWheel={(m, frame) => {
              const r = frame.getBoundingClientRect();
              canvas.wheelAt(r.left + m.x * z, r.top + m.y * z, m.dy, m.zoom);
            }}
          />
        </div>
        <div className="c-canvas__tools">
          <button type="button" className="c-canvas__pill is-icon" aria-label="원점으로" title="원점으로" disabled={canvas.isOrigin} onClick={canvas.reset}>
            <svg className="sd-icon" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="6" /><path d="M12 3v4M12 17v4M3 12h4M17 12h4" /></svg>
          </button>
          <button type="button" className="c-canvas__pill is-icon" aria-label="전체 보기" title="전체 보기" disabled={canvas.isFit} onClick={canvas.fit}>
            <svg className="sd-icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" /></svg>
          </button>
          <div className="c-canvas__pill is-zoom" role="group" aria-label="확대">
            <button type="button" aria-label="축소" disabled={z <= ZOOM_MIN + 0.001} onClick={() => canvas.step(-1)}><Icon name="minus" /></button>
            <span className="c-canvas__pct" aria-live="polite">{Math.round(z * 100)}%</span>
            <button type="button" aria-label="확대" disabled={z >= ZOOM_MAX - 0.001} onClick={() => canvas.step(1)}><Icon name="plus" /></button>
          </div>
        </div>
      </div>
    </section>
  );
}

function PlayControls({ spec, play }) {
  return (
    <aside className="c-props" aria-label="Props">
      <div className="c-props-head">
        <h2>Props</h2>
        <div className="c-props-head__actions">
          <Button variant="ghost" size="s" aria-pressed={play.allExpanded} onClick={play.toggleAll}>모두 보기</Button>
          <Button variant="ghost" size="s" onClick={play.reset}>초기화</Button>
        </div>
      </div>
      {spec.controls.map((control) => {
        const all = play.expanded.includes(control.name);
        const value = play.props[control.name];
        return (
          <div key={control.name} className="c-prop">
            <div className="c-prop__head">
              <span className="c-prop__name">
                {control.name}
                {CONTROL_DESC[control.name] && (
                  <button type="button" className="c-prop__info sd-has-tip" aria-label={control.name + " 설명"}>
                    <Icon name="info" size={14} />
                    <Tip note>{CONTROL_DESC[control.name]}</Tip>
                  </button>
                )}
              </span>
            </div>
            <div className="c-prop__row">
              {valuesOf(control) && <IconButton icon="eye" label="모두 보기" title={undefined} pressed={all} onClick={() => play.toggle(control.name)} />}
              {control.type === "select" && <Select block disabled={all} text={all ? control.options.join(" · ") : undefined} value={value} onChange={(next) => play.set(control.name, next)} label={control.name} options={control.options.map((option) => ({ value: option, label: option }))} />}
              {control.type === "bool" && <Switch disabled={all} label={all ? "false · true" : String(value)} checked={value} onChange={(next) => play.set(control.name, next)} />}
              {control.type === "text" && <input className="c-input" aria-label={control.name} value={value} onChange={(e) => play.set(control.name, e.target.value)} />}
              {control.type === "number" && <input className="c-input" type="number" aria-label={control.name} min={control.min} max={control.max} value={value} onChange={(e) => play.set(control.name, Number(e.target.value))} />}
            </div>
          </div>
        );
      })}
    </aside>
  );
}

// 토큰 종류 → 그 토큰이 있는 페이지
const PRODUCT = Object.fromEntries(data.products.map((p) => [p.id, p]));
const REPO_ORDER = data.products.map((p) => p.id);
const TAB_KEY = "ds-catalog:tab";
const readTab = () => {
  try { return window.localStorage.getItem(TAB_KEY) === "props" ? "props" : "overview"; } catch { return "overview"; }
};

function ComponentPage({ id }) {
  const spec = COMPONENTS[id];
  const info = data.components[id];
  const group = GROUPS.find((g) => g.keys.includes(id));
  // 후보는 제안 탭(합칠지 정할 점과 프로젝트 섹션)을 맨 앞에 두고 그 탭으로 연다
  const [tab, setTabState] = useState(() => (spec.candidate ? "proposal" : readTab()));
  const setTab = (next) => {
    setTabState(next);
    if (next !== "proposal") try { window.localStorage.setItem(TAB_KEY, next); } catch { /* 이번에만 */ }
  };
  const defaults = Object.fromEntries(spec.controls.map((c) => [c.name, c.initial]));
  const play = usePlayground(spec);
  const origins = Object.entries(info.origins).sort(([a], [b]) => REPO_ORDER.indexOf(a) - REPO_ORDER.indexOf(b));
  const tokens = Object.keys(info.tokens).sort();
  // 제목이 위로 지나가면 붙어 있는 탭 줄 오른쪽에 요약을 띄운다
  const headRef = useRef(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    const el = headRef.current;
    if (!el) return;
    const observer = new IntersectionObserver(([entry]) => setCompact(!entry.isIntersecting && entry.boundingClientRect.top < 0), { rootMargin: "-48px 0px 0px 0px" });
    observer.observe(el);
    return () => observer.disconnect();
  }, [id]);
  const meta = (
    <>
      {origins.map(([repo, origin]) => (
        <span key={repo}>{repo} <b>{origin.total}</b></span>
      ))}
      <span>토큰 <b>{tokens.length}</b></span>
    </>
  );
  const examples = spec.examples ?? [];
  const api = spec.api ?? [];
  // 프로젝트가 더하는 섹션(점검 보고서, 옮긴 값 표 등). 화면 문서에 그린다
  const sections = spec.sections ?? [];
  const toc = tab === "proposal" ? [spec.candidate.decide?.length > 0 && ["candidate", spec.candidate.title ?? "합칠지 정할 점"], ...sections.map((x) => [x.id, x.title])].filter(Boolean) : [spec.code && ["usage", "사용법"], api.length > 0 && ["api", API_LABEL], examples.length > 0 && ["examples", "예시"], ...(spec.candidate ? [] : sections.map((x) => [x.id, x.title])), ["tokens", "쓰는 토큰"], origins.length > 0 && ["origin", "사용 현황"]].filter(Boolean);
  return (
    <>
      <article className={"c-page is-component" + (spec.wide && tab === "proposal" ? " is-wide" : "")}>
        <header className="c-head" ref={headRef}>
          <Crumbs items={[TIER_LABEL[tierOf(id)], group.title]} />
          <h1>{spec.title}{spec.candidate && <Badge candidate={spec.candidate} />}<CopyLink id={id} /></h1>
          <p className="c-meta">{meta}</p>
        </header>
        <div className={"c-sticky" + (compact ? " is-compact" : "")}>
          <div className="c-tabs" role="tablist">
            {[spec.candidate && ["proposal", "제안"], ["overview", "개요"], spec.render && ["props", "속성"]].filter(Boolean).map(([value, label]) => (
              <button key={value} type="button" role="tab" aria-selected={tab === value} className={tab === value ? "is-on" : undefined} onClick={() => setTab(value)}>{label}</button>
            ))}
            <div className="c-sticky__sum" aria-hidden={!compact}>
              <b>{spec.title}</b>
              <p className="c-meta">{meta}</p>
            </div>
          </div>
        </div>
        {tab === "props" ? (
          <PlayStage id={id} spec={spec} play={play} />
        ) : tab === "proposal" ? (
          <>
            {spec.candidate.decide?.length > 0 && (
            <Section id="candidate" title={spec.candidate.title ?? "합칠지 정할 점"} note={spec.candidate.note ?? `${spec.candidate.from === "제안" ? "두 제품에는 아직 없지만 필요해질 것으로 보고 제안한 후보입니다." : spec.candidate.from + " 에서 옮겨 온 후보입니다."} 정하면 딱지를 떼거나(합치기) 시스템에서 지웁니다(빼기).`}>
              <ul className="c-decide">
                {spec.candidate.decide.map((line) => <li key={line}>{line}</li>)}
              </ul>
            </Section>
            )}
            {sections.map((x) => (
              <Section key={x.id} id={x.id} title={x.title} note={x.note}>{x.body}</Section>
            ))}
          </>
        ) : (
          <>
            {(spec.showcase || spec.render) && <div className={"c-stage" + (spec.wide ? " is-wide" : "")}><PreviewFrame request={{ kind: "showcase", key: id }} /></div>}
            {spec.code && (
              <Section id="usage" title="사용법" note={spec.desc}>
                <Code code={spec.code(defaults)} />
                <span className="c-small">React: {importOf(spec)}</span>
              </Section>
            )}
            {api.length > 0 && (
            <Section id="api" title={API_LABEL}>
              <Table head={[API_LABEL, "설명"]}>
                {api.map(([name, desc]) => (
                  <tr key={name} data-token={name}>
                    <td>{name}</td>
                    <td>{desc}</td>
                  </tr>
                ))}
              </Table>
            </Section>
            )}
            {examples.length > 0 && (
              <Section id="examples" title="예시">
                <PreviewFrame request={{ kind: "examples", key: id }} />
              </Section>
            )}
            {!spec.candidate && sections.map((x) => (
              <Section key={x.id} id={x.id} title={x.title} note={x.note}>{x.body}</Section>
            ))}
            <Section id="tokens" title="쓰는 토큰">
              <div className="sd-chips c-tokens">
                {tokens.map((name) => (
                  <a key={name} className="sd-chip" href={`#/tokens/${TOKEN_PAGE_OF[data.tokens[name].group]}/${name}`}>
                    {data.tokens[name].group === "semantic" && <i className="sd-chip__dot" style={{ background: swatchOf(name) }} />}
                    {name}
                  </a>
                ))}
              </div>
            </Section>
            {origins.length > 0 && (
              <Section id="origin" title="사용 현황">
                <div className="c-usage">
                  {origins.map(([repo, origin]) => (
                    <div key={repo} className="c-usage__card">
                      <div className="c-usage__head">
                        <div>
                          <strong>{repo}</strong>
                          <span>{[PRODUCT[repo]?.kind, PRODUCT[repo]?.path].filter(Boolean).join(" · ")}</span>
                        </div>
                        <b>{origin.total}</b>
                      </div>
                      <dl className="c-usage__areas">
                        {Object.entries(origin.areas).map(([area, count]) => [<dt key={area}>{area}</dt>, <dd key={area + "n"}>{count}</dd>])}
                      </dl>
                      <p className="c-usage__names">{origin.names.join("  ")}</p>
                    </div>
                  ))}
                </div>
              </Section>
            )}
          </>
        )}
        <Pager current={"components/" + id} />
      </article>
      {tab === "props" ? <PlayControls spec={spec} play={play} /> : <Toc items={toc} />}
    </>
  );
}


// 개요: 모든 컴포넌트를 실제로 그린 미리보기 격자. 미리보기는 그대로 동작하고, 아래 이름을 누르면 그 페이지로 간다
function OverviewPage() {
  return (
    <article className="c-page is-wide">
      <header className="c-head">
        <h1>개요</h1>
        <p className="c-meta">
          {TIERS.map(([tier, label]) => <span key={tier}>{label} <b>{Object.keys(COMPONENTS).filter((key) => tierOf(key) === tier).length}</b></span>)}
        </p>
      </header>
      {TIERS.map(([tier, label]) => (
        <section key={tier} className="c-section">
          <h2>{label}</h2>
          <PreviewFrame request={{ kind: "gallery", keys: groupsIn(tier).flatMap((group) => group.keys) }} />
        </section>
      ))}
    </article>
  );
}

// 사이드바 순서대로 늘어놓은 모든 페이지
const PAGE_ORDER = [
  ...TOKEN_PAGES.map((page) => ({ to: "tokens/" + page.id, title: page.title, section: "토큰" })),
  ...TIERS.flatMap(([tier]) => groupsIn(tier).flatMap((group) => group.keys.map((key) => ({ to: "components/" + key, title: COMPONENTS[key].title, section: group.title })))),
];

function Pager({ current }) {
  const index = PAGE_ORDER.findIndex((entry) => entry.to === current);
  const link = (entry, direction) =>
    entry ? (
      <a href={"#/" + entry.to} className={"c-pager__link is-" + direction} aria-label={(direction === "prev" ? "이전: " : "다음: ") + entry.title}>
        <Icon name="chevron" />
        <b>{entry.title}</b>
      </a>
    ) : (
      <span />
    );
  return (
    <nav className="c-pager" aria-label="이전·다음 페이지">
      {link(PAGE_ORDER[index - 1], "prev")}
      {link(PAGE_ORDER[index + 1], "next")}
    </nav>
  );
}

const useRoute = () => {
  // 아티팩트는 주소의 해시를 "#이름" 꼴만 넘겨 준다. 그래서 "#confirmDialog" 처럼 슬래시 없는 컴포넌트 이름도 그 페이지로 연다(대소문자 무시)
  const read = () => {
    const raw = window.location.hash.replace(/^#\/?/, "");
    if (raw && !raw.includes("/")) {
      const key = Object.keys(COMPONENTS).find((k) => k.toLowerCase() === raw.toLowerCase());
      if (key) return "components/" + key;
    }
    return raw || "overview";
  };
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", on);
    return () => window.removeEventListener("hashchange", on);
  }, []);
  return route.split("/");
};

const NavLink = ({ to, current, children }) => (
  <a href={"#/" + to} aria-current={current === to ? "page" : undefined}>{children}</a>
);

function NavSection({ title, forceOpen, children }) {
  const [opened, setOpen] = useState(true);
  const open = opened || forceOpen;
  return (
    <div className="c-nav__section">
      <button type="button" className="c-nav__head" aria-expanded={open} onClick={() => setOpen(!open)}>
        {title}
        <Icon name="chevron" />
      </button>
      {open && children}
    </div>
  );
}

export function App() {
  const [theme, setTheme] = useState(() => {
    try { return window.localStorage.getItem("ds-catalog:theme") || "dark"; } catch { return "dark"; }
  });
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    setPreviewTheme(theme);
    try { window.localStorage.setItem("ds-catalog:theme", theme); } catch { /* 저장할 수 없으면 이번에만 */ }
  }, [theme]);
  const [section, id, target] = useRoute();
  // 토큰 칩에서 넘어오면 그 토큰의 줄로 가서 잠깐 강조한다
  useEffect(() => {
    if (section !== "tokens" || !target) return;
    let row;
    const find = setTimeout(() => {
      row = document.querySelector(`tr[data-token="${CSS.escape(target)}"]`);
      row?.scrollIntoView({ block: "center" });
      row?.setAttribute("data-highlighted", "");
    }, 60);
    const clear = setTimeout(() => row?.removeAttribute("data-highlighted"), 2400);
    return () => { clearTimeout(find); clearTimeout(clear); row?.removeAttribute("data-highlighted"); };
  }, [section, id, target]);
  const current = section + (id ? "/" + id : "");
  const tokenPage = section === "tokens" && TOKEN_PAGES.find((page) => page.id === id);
  const [query, setQuery] = useState("");
  const keyword = query.trim().toLowerCase();
  const matches = (title) => title.toLowerCase().includes(keyword);
  const tokenLinks = PAGE_ORDER.filter((entry) => entry.section === "토큰" && matches(entry.title));
  const tierSections = TIERS.map(([tier, label]) => ({ tier, label, groups: groupsIn(tier, (key) => matches(COMPONENTS[key].title)) })).filter((section) => section.groups.length > 0);

  return (
    <div className="c-app sd-root">
      <header className="c-top">
        <a className="c-brand" href="#/overview">
          <project.Brand />
        </a>
        <nav>
          <NavLink to="overview" current={current}>개요</NavLink>
          <NavLink to="graph" current={current}>그래프</NavLink>
          <IconButton icon={theme === "dark" ? "sun" : "moon"} label={theme === "dark" ? "밝게 보기" : "어둡게 보기"} onClick={() => setTheme(theme === "dark" ? "light" : "dark")} />
        </nav>
      </header>
      <div className="c-body">
        <aside className="c-side">
          <Search open value={query} onChange={setQuery} placeholder="컴포넌트 검색…" />
          <nav className="c-nav">
            {tokenLinks.length > 0 && (
              <NavSection title="토큰" forceOpen={keyword !== ""}>
                <div className="c-nav__list">
                  {tokenLinks.map((entry) => <NavLink key={entry.to} to={entry.to} current={current}>{entry.title}</NavLink>)}
                </div>
              </NavSection>
            )}
            {tierSections.map((section) => (
              <NavSection key={section.tier} title={section.label} forceOpen={keyword !== ""}>
                {section.groups.map((group) => (
                  <div key={group.title}>
                    <span className="c-nav__sub">{group.title}</span>
                    <div className="c-nav__list">
                      {group.keys.map((key) => <NavLink key={key} to={"components/" + key} current={current}>{COMPONENTS[key].title}{COMPONENTS[key].candidate && <Badge candidate={COMPONENTS[key].candidate} />}</NavLink>)}
                    </div>
                  </div>
                ))}
              </NavSection>
            ))}
            {tokenLinks.length + tierSections.length === 0 && <span className="c-nav__sub">찾는 것이 없습니다</span>}
          </nav>
          {project.credit && <p className="c-credit">{project.credit}</p>}
        </aside>
        <main className="c-main">
          {section === "overview" && <OverviewPage />}
          {tokenPage && (
            <>
              <article className="c-page">
                <header className="c-head">
                  <Crumbs items={["토큰"]} />
                  <h1>{tokenPage.title}</h1>
                  <p className="c-meta">
                    {tokenPage.meta.map(([count, label]) => (
                      <span key={label}>{label} <b>{count}</b></span>
                    ))}
                  </p>
                </header>
                <tokenPage.Page theme={theme} />
                <Pager current={current} />
              </article>
              <Toc items={tokenPage.toc} />
            </>
          )}
          {section === "graph" && (
            <article className="c-page is-wide">
              <header className="c-head">
                <Crumbs items={["토큰"]} />
                <h1>토큰 그래프</h1>
                <p className="c-meta">
                  <span>토큰 <b>{Object.keys(data.tokens).length}</b></span>
                  <span>컴포넌트 <b>{Object.keys(data.components).length}</b></span>
                  <span>프로젝트 <b>{new Set(Object.values(data.components).flatMap((c) => Object.keys(c.origins))).size}</b></span>
                </p>
              </header>
              <TokenGraph theme={theme} />
            </article>
          )}
          {section === "components" && COMPONENTS[id] && <ComponentPage key={id} id={id} />}
        </main>
      </div>
    </div>
  );
}

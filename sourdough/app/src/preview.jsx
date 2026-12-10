// 미리보기 문서(iframe)의 런타임. 이 문서에는 보여 주는 디자인 시스템의 CSS 와 컴포넌트만 있고, Sourdough 화면의 CSS 는 없다.
// 화면 문서가 postMessage 로 무엇을 그릴지 알려 주면 그리고, 내용 크기를 돌려준다.
// 화면 쪽 모양(카드 테두리, 이름표)은 화면이 보낸 값으로 그 요소에만 인라인으로 준다. 보여 주는 시스템의 규칙을 덮는 CSS 는 두지 않는다.
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import project from "@sd-catalog";
import { product, valuesOf } from "./matrix.js";

const COMPONENTS = project.components;
const Provider = project.Provider ?? (({ children }) => children);
const post = (message) => window.parent.postMessage({ sd: true, ...message }, "*");
const defaultsOf = (spec) => Object.fromEntries(spec.controls.map((c) => [c.name, c.initial]));

// 화면 쪽 글자(이름표)의 인라인 스타일
const label = (c, strong) => ({ fontFamily: c.font, fontSize: c.text2, lineHeight: c.leading, fontWeight: strong ? c.medium : undefined, color: strong ? c.fg : c.fgDim, whiteSpace: "nowrap" });
const row = { display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "center", gap: 12 };

function Gallery({ keys, c }) {
  const [hover, setHover] = useState(null);
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: 12 }}>
      {keys.map((key) => {
        const spec = COMPONENTS[key];
        const on = hover === key;
        return (
          // 카드 어디를 눌러도 그 컴포넌트 페이지로 간다. 이름 줄의 링크는 키보드로 옮겨 다니는 자리
          <div key={key} onMouseEnter={() => setHover(key)} onMouseLeave={() => setHover(null)} onClick={(e) => { e.preventDefault(); post({ type: "go", href: "#/components/" + key }); }}
            style={{ display: "flex", flexDirection: "column", minWidth: 0, cursor: "pointer", border: `1px solid ${on ? c.line : c.lineFaint}`, borderRadius: c.rL, background: on ? c.fill : c.fillFaint, transition: "border-color .15s, background .15s" }}>
            <div inert style={{ ...row, flex: 1, minHeight: 220, padding: "24px 16px", overflow: "hidden", pointerEvents: "none" }}>{spec.thumb ?? spec.showcase ?? spec.render?.(defaultsOf(spec))}</div>
            <a href={"#/components/" + key}
              style={{ display: "flex", alignItems: "center", justifyContent: "space-between", padding: "12px 16px 16px", textDecoration: "none", fontFamily: c.font, fontSize: c.text4, lineHeight: c.leadingTight, fontWeight: c.medium, color: c.fg }}>
              <span>{spec.title}{spec.candidate && <span title="후보. 정하기 전입니다" style={{ marginLeft: 8, fontSize: c.text1, lineHeight: c.leadingFlat, fontWeight: c.medium, color: c.accent }}>{spec.candidate.badge ?? "NEW"}</span>}</span>
              <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true" style={{ fill: "none", stroke: on ? c.fg : c.fgFaint, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round", transform: "rotate(-90deg)" }}><path d="m6 9 6 6 6-6" /></svg>
            </a>
          </div>
        );
      })}
    </div>
  );
}

function Examples({ spec, c }) {
  return (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "32px 24px" }}>
      {spec.examples.map(([text, node]) => {
        const [title, ...rest] = text.split(" — ");
        return (
          <div key={text} style={{ display: "flex", flexDirection: "column", gap: 12, minWidth: 0 }}>
            <div style={{ ...row, minHeight: 112, padding: "24px 16px", borderRadius: c.rM, background: c.fillFaint }}>{node}</div>
            <span style={{ ...label(c), whiteSpace: "normal" }}><b style={{ fontWeight: c.medium, color: c.fg }}>{title}</b>{rest.length > 0 && " — " + rest.join(" — ")}</span>
          </div>
        );
      })}
    </div>
  );
}

// 속성 탭: 지금 값 하나, 또는 "모두 보기"로 켠 속성들의 조합 표
function Play({ spec, props, expanded, c }) {
  const axes = spec.controls.filter((x) => expanded.includes(x.name)).sort((a, b) => valuesOf(b).length - valuesOf(a).length);
  const [columns, rows, ...rest] = axes;
  if (!columns) return <div style={{ ...row, gap: 24 }}>{spec.render(props)}</div>;
  const cell = (extra) => {
    const p = { ...props, ...extra };
    return <div key={JSON.stringify(p)} style={{ display: "flex", alignItems: "center", justifyContent: "center" }}>{spec.render(p)}</div>;
  };
  const table = (fixed) => {
    if (!rows) {
      return (
        <div style={{ ...row, gap: "32px 24px" }}>
          {valuesOf(columns).map((value) => (
            <div key={String(value)} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 12 }}>
              {cell({ ...fixed, [columns.name]: value })}
              <span style={label(c)}>{String(value)}</span>
            </div>
          ))}
        </div>
      );
    }
    return (
      <div style={{ display: "grid", gap: 24, alignItems: "center", justifyItems: "center", gridTemplateColumns: `max-content repeat(${valuesOf(columns).length}, minmax(max-content, 1fr))` }}>
        <span style={{ ...label(c), justifySelf: "start", color: c.fgFaint }}>{rows.name} \ {columns.name}</span>
        {valuesOf(columns).map((value) => <span key={String(value)} style={label(c)}>{String(value)}</span>)}
        {valuesOf(rows).map((r) => [
          <span key={"h" + r} style={{ ...label(c), justifySelf: "start" }}>{String(r)}</span>,
          ...valuesOf(columns).map((value) => cell({ ...fixed, [rows.name]: r, [columns.name]: value })),
        ])}
      </div>
    );
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 48 }}>
      {product(rest).map((fixed) => (
        <div key={JSON.stringify(fixed)} style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {rest.length > 0 && <span style={{ ...label(c, true), paddingBottom: 8, borderBottom: `1px solid ${c.line}` }}>{Object.entries(fixed).map(([n, v]) => `${n} = ${v}`).join(" · ")}</span>}
          {table(fixed)}
        </div>
      ))}
    </div>
  );
}

const INTERACTIVE = "button, a, input, select, textarea, label, [role=slider], [role=switch], [role=checkbox], [contenteditable]";
function startPan(e) {
  if (e.button !== 0 || e.target.closest(INTERACTIVE)) return;
  e.preventDefault();
  const el = e.currentTarget;
  el.setPointerCapture(e.pointerId);
  el.style.cursor = "grabbing";
  let last = { x: e.screenX, y: e.screenY };
  const move = (m) => {
    // screen 좌표는 미리보기의 확대와 상관없는 실제 화면 거리라 화면 쪽에서 그대로 옮긴다
    post({ type: "pan", dx: m.screenX - last.x, dy: m.screenY - last.y });
    last = { x: m.screenX, y: m.screenY };
  };
  const end = () => { el.style.cursor = "grab"; el.removeEventListener("pointermove", move); el.removeEventListener("pointerup", end); el.removeEventListener("pointercancel", end); };
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
}

function View({ request }) {
  const ref = useRef(null);
  const { kind, key, c } = request;
  const spec = COMPONENTS[key];
  // 내용 크기를 화면에 알린다. 속성 탭은 내용 자체의 크기(캔버스에 띄운다), 나머지는 문서 높이
  useLayoutEffect(() => {
    const el = ref.current;
    const send = () => post({ type: "size", w: Math.ceil(el.scrollWidth), h: Math.ceil(kind === "play" ? el.scrollHeight : document.documentElement.scrollHeight) });
    send();
    const observer = new ResizeObserver(send);
    observer.observe(el);
    return () => observer.disconnect();
  }, [kind]);
  const body =
    kind === "gallery" ? <Gallery keys={request.keys} c={c} />
    : kind === "examples" ? <Examples spec={spec} c={c} />
    : kind === "play" ? <Play spec={spec} props={request.props} expanded={request.expanded} c={c} />
    : <div style={{ ...row, gap: 24 }}>{spec.showcase ?? spec.render?.(defaultsOf(spec))}</div>;
  // 속성 탭은 캔버스: 끌면 글자를 고르지 않고 캔버스를 옮긴다(컴포넌트 위에서는 그 조작이 먼저)
  const style = kind === "play" ? { width: "max-content", padding: "48px 32px", userSelect: "none", WebkitUserSelect: "none", cursor: "grab" } : {};
  const pan = kind === "play" ? { onPointerDown: startPan } : {};
  return <div ref={ref} style={style} {...pan}>{body}</div>;
}

function Root() {
  const [request, setRequest] = useState(null);
  const kind = useRef(null);
  kind.current = request?.kind;
  useEffect(() => {
    const onMessage = (e) => {
      const m = e.data;
      if (!m || !m.sd || e.source !== window.parent) return;
      if (m.theme) document.documentElement.dataset.theme = m.theme;
      if (m.type === "render") setRequest(m.request);
    };
    window.addEventListener("message", onMessage);
    post({ type: "ready" });
    // 휠은 모두 화면 문서로 넘긴다. 속성 탭 캔버스는 확대·이동, 나머지(개요, 예시, 쇼케이스)는 화면 문서 스크롤.
    // iframe 이 다른 iframe(아티팩트 등) 안에 있으면 브라우저가 스크롤을 바깥으로 잇지 않을 때가 있어 직접 넘긴다
    const onWheel = (e) => {
      if (e.ctrlKey && kind.current !== "play") return;
      e.preventDefault();
      const unit = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? window.innerHeight : 1;
      if (kind.current !== "play") return post({ type: "scroll", dx: e.deltaX * unit, dy: e.deltaY * unit });
      post({ type: "wheel", dx: e.deltaX, dy: e.deltaY, zoom: e.ctrlKey || e.metaKey, x: e.clientX, y: e.clientY });
    };
    window.addEventListener("wheel", onWheel, { passive: false });
    return () => { window.removeEventListener("message", onMessage); window.removeEventListener("wheel", onWheel); };
  }, []);
  if (!request) return null;
  return <Provider><View key={request.kind + ":" + request.key} request={request} /></Provider>;
}

// 문서 바탕은 캔버스·카드가 비쳐 보이도록 투명하게 둔다. 시스템이 body 에 칠한 바탕은 페이지용이라 미리보기에서는 쓰지 않는다
// (컴포넌트에는 손대지 않고 html, body 두 요소의 바탕만)
for (const el of [document.documentElement, document.body]) el.style.setProperty("background", "transparent", "important");
createRoot(document.getElementById("root")).render(<Root />);

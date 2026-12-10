// 화면 문서 쪽의 미리보기 틀. 미리보기는 따로 된 문서(iframe)에서 그려서, 화면의 CSS·상속 값·CSS 변수가 보여 주는 시스템에 닿지 않는다.
import { useEffect, useRef, useState } from "react";
import previewHtml from "virtual:sourdough-preview";

// 개발 중에는 미리보기 서버의 주소, 빌드 결과에서는 함께 묶은 미리보기 HTML 의 blob 주소.
// blob 문서를 열 수 없는 곳(claude.ai 아티팩트 등)에 올릴 때는 페이지가 window.SOURDOUGH_PREVIEW_URL 로 미리보기 파일 주소를 준다
const PREVIEW_URL = window.SOURDOUGH_PREVIEW_URL ?? (import.meta.env.DEV ? import.meta.env.VITE_SOURDOUGH_PREVIEW_URL : URL.createObjectURL(new Blob([previewHtml], { type: "text/html" })));

// 지금 화면 테마. 바뀌면 열린 미리보기에 모두 알린다
let theme = document.documentElement.dataset.theme || "dark";
const frames = new Set();
export const setPreviewTheme = (next) => {
  theme = next;
  for (const f of frames) f.send();
};

// 미리보기에서 넘어온 휠로 스크롤할 곳: 가장 가까운, 실제로 스크롤되는 조상. 없으면 문서
const scrollParentOf = (el) => {
  for (let node = el?.parentElement; node; node = node.parentElement) {
    const { overflowY } = getComputedStyle(node);
    if ((overflowY === "auto" || overflowY === "scroll") && node.scrollHeight > node.clientHeight) return node;
  }
  return document.scrollingElement;
};

// 미리보기 안에 그리는 화면 쪽 이름표·카드의 값. 화면 토큰의 지금 값을 읽어 넘긴다
const chromeValues = () => {
  const style = getComputedStyle(document.querySelector(".c-app") ?? document.documentElement);
  const v = (name) => style.getPropertyValue("--" + name).trim();
  return {
    font: v("font"), fg: v("fg"), fgDim: v("fg-dim"), fgFaint: v("fg-faint"), line: v("line"), lineFaint: v("line-faint"),
    fill: v("fill"), fillFaint: v("fill-faint"), warn: v("warn"), accent: v("accent"), rL: v("r-l"), rM: v("r-m"),
    text1: v("text-1"), text2: v("text-2"), text4: v("text-4"), leading: v("leading-body"), leadingTight: v("leading-tight"), leadingFlat: v("leading-flat"), medium: v("weight-medium"),
  };
};

// request: { kind: "showcase" | "examples" | "play" | "gallery", key?, ... }
export function PreviewFrame({ request, className, style, onSize, onWheel, onPan, title = "미리보기" }) {
  const ref = useRef(null);
  const ready = useRef(false);
  const [height, setHeight] = useState(0);
  const latest = useRef({ request, onSize, onWheel, onPan });
  latest.current = { request, onSize, onWheel, onPan };

  useEffect(() => {
    const frame = {
      send: () => {
        if (!ready.current) return;
        ref.current?.contentWindow?.postMessage({ sd: true, type: "render", theme, request: { ...latest.current.request, c: chromeValues() } }, "*");
      },
    };
    frames.add(frame);
    const onMessage = (e) => {
      const m = e.data;
      if (!m || !m.sd || e.source !== ref.current?.contentWindow) return;
      if (m.type === "ready") { ready.current = true; frame.send(); }
      if (m.type === "size") { setHeight(m.h); latest.current.onSize?.(m); }
      if (m.type === "wheel") latest.current.onWheel?.(m, ref.current);
      if (m.type === "pan") latest.current.onPan?.(m);
      if (m.type === "scroll") scrollParentOf(ref.current).scrollBy(m.dx, m.dy);
      if (m.type === "go") window.location.hash = m.href;
    };
    window.addEventListener("message", onMessage);
    ref.current.__send = frame.send;
    return () => { frames.delete(frame); window.removeEventListener("message", onMessage); };
  }, []);
  // 그릴 것이 바뀌면 다시 보낸다
  const key = JSON.stringify(request);
  useEffect(() => { ref.current?.__send?.(); }, [key]);

  return (
    <iframe
      ref={ref}
      src={PREVIEW_URL}
      title={title}
      className={"c-frame" + (className ? " " + className : "")}
      style={{ height: onSize ? undefined : height, ...style }}
    />
  );
}

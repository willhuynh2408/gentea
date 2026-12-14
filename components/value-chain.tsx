'use client';

import { ArrowRight, Pause, Play } from 'lucide-react';
import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import './value-chain.css';

export type Value = { audience: string; question: string; answer: string };

/* Tranh nét cho từng mắt xích, theo đúng thứ tự: người trồng, QC, kho, xưởng, thương hiệu, người uống. */
const art: ReactNode[] = [
  <>
    <path pathLength={1} d="M52 86L120 36L188 86Q120 102 52 86Z" />
    <path pathLength={1} d="M96 94Q94 128 120 128Q146 128 144 94M62 214Q66 150 120 142Q174 150 178 214" />
    <path pathLength={1} d="M160 150L214 150L206 208L168 208ZM162 170H212M165 190H209M187 150V208" />
    <path pathLength={1} d="M176 148Q168 126 188 116Q196 138 176 148ZM192 148Q196 124 218 124Q214 146 192 148Z" />
  </>,
  <>
    <path pathLength={1} d="M104 172a68 68 0 1 1 .1 0M153 152L208 208M142 164L198 220L220 198L164 142" />
    <path pathLength={1} d="M64 132Q62 74 138 68Q146 132 64 132ZM64 132Q92 108 118 90" />
    <path pathLength={1} d="M170 56L184 70L212 38" />
  </>,
  <>
    <path pathLength={1} d="M30 210Q22 160 46 132L66 132Q96 160 90 210ZM46 132Q40 116 50 112M66 132Q74 118 62 112" />
    <path pathLength={1} d="M150 210Q144 160 170 132L190 132Q218 160 210 210ZM170 132Q164 116 174 112M190 132Q198 118 186 112" />
    <path pathLength={1} d="M90 126Q84 82 110 54L130 54Q156 82 150 126ZM110 54Q104 38 114 34M130 54Q138 40 126 34M84 210H156V134H84Z" />
    <path pathLength={1} d="M106 172Q108 152 134 152Q134 172 106 172ZM20 212H220" />
  </>,
  <>
    <path pathLength={1} d="M36 120H204Q198 178 120 178Q42 178 36 120ZM204 126H228M36 126H12" />
    <path pathLength={1} d="M70 178L56 218M170 178L184 218M96 218Q92 196 112 188Q110 204 124 200Q122 186 136 182Q152 202 144 218" />
    <path pathLength={1} d="M76 112Q74 92 96 90Q96 110 76 112ZM118 108Q128 90 148 96Q138 114 118 108ZM150 116Q162 102 180 110Q168 124 150 116Z" />
    <path pathLength={1} d="M80 74C66 56 94 46 80 24M120 70C106 50 134 40 120 16M160 74C146 56 174 46 160 24" />
  </>,
  <>
    <path pathLength={1} d="M68 62H172L184 212H56ZM68 62L76 34H164L172 62M92 34V62M148 34V62" />
    <path pathLength={1} d="M120 100a36 36 0 1 1-.1 0M102 148Q100 116 140 114Q142 148 102 148ZM102 148Q114 134 128 126" />
    <path pathLength={1} d="M88 188H152M100 200H140M186 76L222 90L212 116L184 104Z" />
  </>,
  <>
    <path pathLength={1} d="M54 120H170Q166 196 112 196Q58 196 54 120ZM170 132Q208 128 202 154Q196 172 162 170" />
    <path pathLength={1} d="M34 208Q112 232 190 208M68 132Q112 144 156 132" />
    <path pathLength={1} d="M86 100C70 80 104 68 88 44M114 98C98 74 134 60 116 30M142 100C128 82 158 68 144 48" />
  </>,
];

export function ValueChain({ values }: { values: Value[] }) {
  const [active, setActive] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [seen, setSeen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const tabs = useRef<(HTMLButtonElement | null)[]>([]);

  useEffect(() => {
    const watcher = new IntersectionObserver(([entry]) => setSeen(entry.isIntersecting), { threshold: .35 });
    if (root.current) watcher.observe(root.current);
    return () => watcher.disconnect();
  }, []);

  const choose = (index: number) => { setActive(index); setPlaying(false); };
  function keys(event: KeyboardEvent) {
    const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
    if (!step) return;
    event.preventDefault();
    const next = (active + step + values.length) % values.length;
    choose(next);
    tabs.current[next]?.focus();
  }

  return <div className="vc" ref={root}>
    <div className="vc-chain" role="tablist" aria-label="Chọn mắt xích" onKeyDown={keys}>
      {values.map(({ audience }, index) => <button key={audience} ref={node => { tabs.current[index] = node; }} type="button" role="tab"
        id={'vc-tab-' + index} aria-controls={'vc-panel-' + index} aria-selected={index === active} tabIndex={index === active ? 0 : -1} onClick={() => choose(index)}>
        <i><svg viewBox="0 0 240 240" aria-hidden="true">{art[index]}</svg></i>
        <span>{audience}</span>
      </button>)}
    </div>
    <div className="vc-stage">
      {values.map(({ audience, question, answer }, index) => <div key={audience} className="vc-panel" role="tabpanel" id={'vc-panel-' + index} aria-labelledby={'vc-tab-' + index} hidden={index !== active}>
        <svg className="vc-art" viewBox="0 0 240 240" aria-hidden="true">{art[index]}</svg>
        <div>
          <p className="vc-who">{audience} hỏi</p>
          <p className="vc-question">“{question}”</p>
          <p className="vc-answer">{answer}</p>
        </div>
      </div>)}
    </div>
    <div className="vc-controls">
      <button type="button" onClick={() => setPlaying(!playing)}>
        {playing ? <Pause size={16} aria-hidden="true" /> : <Play size={16} aria-hidden="true" />}{playing ? 'Tạm dừng' : 'Tự chuyển'}
      </button>
      <span className="vc-progress" aria-hidden="true">
        {playing && seen && <i key={active} onAnimationEnd={() => setActive((active + 1) % values.length)} />}
      </span>
      <button type="button" onClick={() => choose((active + 1) % values.length)}>Mắt xích tiếp theo<ArrowRight size={16} aria-hidden="true" /></button>
    </div>
  </div>;
}

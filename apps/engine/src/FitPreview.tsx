import { type ReactNode, useLayoutEffect, useRef, useState } from "react";

/**
 * Encaixa a prévia na área dela: um painel grande (o mercado tem 680 px de altura) é reduzido por inteiro até caber, em
 * vez de vazar e ser cortado. Nunca aumenta. Mostra quanto reduziu, para ninguém achar que o card é daquele tamanho.
 */
export function FitPreview({ maxHeight, children }: { maxHeight: number; children: ReactNode }) {
  const box = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const [fit, setFit] = useState({ scale: 1, width: 0, height: 0 });

  useLayoutEffect(() => {
    const outer = box.current?.parentElement;
    const inner = content.current;
    if (!outer || !inner) return;
    const measure = () => {
      // O tamanho de verdade, sem a redução (offsetWidth ignora o transform).
      const width = inner.offsetWidth;
      const height = inner.offsetHeight;
      if (width === 0 || height === 0) return;
      const style = getComputedStyle(outer);
      const room = outer.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      const scale = Math.min(1, room / width, maxHeight / height);
      setFit((current) => (current.scale === scale && current.width === width && current.height === height ? current : { scale, width, height }));
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(inner);
    observer.observe(outer);
    return () => observer.disconnect();
  }, [maxHeight]);

  const reduced = fit.scale < 0.995;
  return (
    <>
      <div ref={box} className="encaixe" style={fit.width ? { width: fit.width * fit.scale, height: fit.height * fit.scale } : undefined}>
        <div ref={content} className="encaixe-conteudo" style={{ transform: `scale(${fit.scale})` }}>
          {children}
        </div>
      </div>
      {reduced ? <span className="reducao">{`Reduzida a ${Math.round(fit.scale * 100)}% para caber`}</span> : null}
    </>
  );
}

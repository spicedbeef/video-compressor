import { Frame, Section } from './Parts';
import type { NativeRouteProps } from './registry';
import Compressor from './Compressor';

export default function Home({ content: p }: NativeRouteProps) {
  const closing = p.sections.find(s => s.id === 'back-to-tool');
  return (
    <Frame p={p} afterFaq={closing && (
      <section id={closing.id} className="ss-repel">
        <div><h2>{closing.title}</h2><p>{closing.body}</p></div>
        <a className="ss-primary" href="#compressor">Compress video</a>
      </section>
    )}>
      <Compressor />
      <div className="guide">
        <div className="ss-repel">
          <h2>Compression guide</h2>
          <small>Updated <time dateTime="2026-12-14">December 14, 2026</time></small>
        </div>
        {p.sections.filter(s => s !== closing).map(s =>
          s.id === 'screen-recording-budget' ? <Section key={s.id} s={s} /> : (
            <details key={s.id}>
              <summary>{s.title}</summary>
              <Section s={s} />
            </details>
          )
        )}
      </div>
    </Frame>
  );
}

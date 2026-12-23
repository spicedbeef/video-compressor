import { Points } from '../Layout';
import { Frame, Inline, Section } from './Parts';
import type { NativeRouteProps } from './registry';
import Compressor from './Compressor';

const media: Record<string, [string, string]> = {
  'format-compatibility': ['record', 'Recording video on a phone'],
  'quality-tradeoffs': ['detail', 'Fine markings on a measuring tape'],
  'preview-review': ['motion', 'A cyclist riding a bicycle'],
  'repeat-work': ['inspection', 'Inspection at a construction site'],
};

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
      <div className="guide ss-lines">
        <div className="ss-repel">
          <h2>Compression guide</h2>
          <small>Updated <time dateTime="2026-12-14">December 14, 2026</time></small>
        </div>
        {p.sections.filter(s => s !== closing).map(s => {
          const photo = media[s.id];
          if (['original-fit', 'compare-bytes', 'set-limit'].includes(s.id)) {
            return (
              <section key={s.id} id={s.id} className="ss-feature ss-switcher">
                <h2>{s.title}</h2>
                <p><Inline text={s.body}/></p>
              </section>
            );
          }
          if (photo && ['format-compatibility', 'preview-review'].includes(s.id)) {
            const entries = (s.steps ?? s.items ?? []).map(i => ({ title: i.title, text: <Inline text={i.body} /> }));
            const review = s.id === 'preview-review';
            const intro = (
              <div className="ss-flow">
                <h2>{s.title}</h2>
                <p><Inline text={s.body}/></p>
              </div>
            );
            const image = <img className="guide-photo" src={`/images/${photo[0]}.webp`} alt={photo[1]} loading="lazy" />;
            return (
              <section key={s.id} id={s.id} className="ss-feature ss-stack">
                {review ? (
                  <div className="ss-sidebar" data-direction="rtl">
                    <div>{image}</div>
                    {intro}
                  </div>
                ) : (
                  <div className="ss-switcher">{intro}{image}</div>
                )}
                <Points ordered={!!s.steps} items={entries} />
              </section>
            );
          }
          const section = <Section key={s.id} s={s} />;
          const content = photo ? (
            <div key={s.id} className="ss-feature ss-switcher">
              {section}
              <img className="guide-photo" src={`/images/${photo[0]}.webp`} alt={photo[1]} loading="lazy" />
            </div>
          ) : (
            <section id={s.id}>
              <div className="ss-switcher">
                <h2>{s.title}</h2>
                <p><Inline text={s.body}/></p>
              </div>
              {s.items?.map(item => (
                <article className="ss-switcher" key={item.title}>
                  <h3>{item.title}</h3>
                  <p><Inline text={item.body}/></p>
                </article>
              ))}
              {s.steps && <ol>{s.steps.map(step => (
                <li key={step.title}><strong>{step.title}</strong> <Inline text={step.body}/></li>
              ))}</ol>}
            </section>
          );
          if (s.id === 'repeat-work') return content;
          return (
            <details className="ss-feature" key={s.id}>
              <summary>{s.title}</summary>
              {content}
            </details>
          );
        })}
      </div>
      <p><a href="/ai-anime-video-generator-free/" style={{textDecoration:"underline"}}>Free AI anime video guide: from prompt to shareable MP4</a></p>
    </Frame>
  );
}

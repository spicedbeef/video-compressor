import { Section as GuideSection } from '../Layout';
import { Frame, Section } from './Parts';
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
          const section = <Section key={s.id} s={s} />;
          const content = photo ? (
            <GuideSection key={s.id} className="ss-feature" aside={<img className="guide-photo" src={`/images/${photo[0]}.webp`} alt={photo[1]} loading="lazy" />}>
              {section}
            </GuideSection>
          ) : section;
          if (['original-fit', 'compare-bytes', 'set-limit', 'format-compatibility', 'preview-review', 'repeat-work'].includes(s.id)) return content;
          return (
            <details key={s.id}>
              <summary>{s.title}</summary>
              {content}
            </details>
          );
        })}
      </div>
    </Frame>
  );
}

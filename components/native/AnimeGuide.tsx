import { Frame, Section } from './Parts';
import type { NativeRouteProps } from './registry';

export default function AnimeGuide({ content }: NativeRouteProps) {
  return <Frame p={content}>
    <article className="ss-flow">
      {content.sections.map(section => <Section key={section.id} s={section} />)}
    </article>
  </Frame>;
}

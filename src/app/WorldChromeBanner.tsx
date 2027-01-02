import type { NarrativePack } from '../narrative/packLoader';
import { worldChromeLine } from './worldChrome';

export function WorldChrome({
  pack,
}: {
  readonly pack: NarrativePack;
}): JSX.Element {
  return (
    <p className="world-chrome" data-world={pack.worldId}>
      {worldChromeLine(pack)}
    </p>
  );
}

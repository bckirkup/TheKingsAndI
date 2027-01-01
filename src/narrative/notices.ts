import {
  DEFAULT_WORLD_ID,
  loadNarrativePack,
  type NoticesPackFile,
  type NounMapPackFile,
} from './packLoader';

/**
 * Fixed communications — the pre-authored system notices the game shows when
 * no piece is speaking (ADR 0023: pack data, role-abstract, placeholder
 * interpolation at render time).
 */
export type NoticeId = keyof NoticesPackFile['notices'];

export interface FixedNotice {
  readonly title: string;
  readonly body: string;
}

export function noticeFor(
  id: NoticeId,
  worldId: string = DEFAULT_WORLD_ID,
): FixedNotice {
  return loadNarrativePack(worldId).notices.notices[id];
}

export function renderNotice(
  id: NoticeId,
  params: Readonly<Record<string, string>> = {},
  worldId: string = DEFAULT_WORLD_ID,
): FixedNotice {
  const entry = noticeFor(id, worldId);
  const render = (template: string): string =>
    template.replace(
      /\{(\w+)\}/g,
      (match, key: string) => params[key] ?? match,
    );
  return { title: render(entry.title), body: render(entry.body) };
}

export function nounMapFor(
  worldId: string = DEFAULT_WORLD_ID,
): NounMapPackFile {
  return loadNarrativePack(worldId).nounMap;
}

/** The default pack's noun map — themes re-skin these nouns, never the keys. */
export const NOUN_MAP = nounMapFor();

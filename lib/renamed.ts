/**
 * What a move changes in dashboards: the paths its cards are set to, which are text and so do not
 * follow a node as a link does. A home moves when its account or group gets a new name.
 */

import { type Command, followMoves, type PathMove } from '@ein/client';
import { groupHomePath, homePath } from '@ein/paths';
import { parse, stringify } from '@std/yaml';
import type { CardOffer, DashboardsRenamed } from './api.ts';
import { readCatalog } from './catalog.ts';
import { offersById } from './show.ts';
import { DashboardError, LAYOUT_YAML, listDashboards } from './store.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** Where the paths a file's cards have are now: the new path of each that has one. */
type Follow = (paths: string[]) => Map<string, string> | Promise<Map<string, string>>;

const strings = (value: unknown): string[] => [value].flat().filter((each) => typeof each === 'string');

/**
 * A dashboard's YAML with what its cards take as a path (`format: path`), alone or in a list, put
 * where `follow` says it is, all else in it kept, what could not be read as a card too; undefined
 * when no card has a path that moved.
 */
const movePaths = async (text: string, offers: Map<string, CardOffer>, follow: Follow): Promise<string | undefined> => {
  let file: unknown;
  try {
    file = parse(text);
  } catch {
    return undefined; // no YAML, so no cards: dashboard-show says so
  }
  const set: { values: Record<string, unknown>; key: string }[] = [];
  for (const card of isRecord(file) && Array.isArray(file.cards) ? file.cards : []) {
    if (!isRecord(card) || !isRecord(card.with)) continue;
    const params = offers.get(String(card.card))?.params.properties ?? {};
    for (const key of Object.keys(card.with)) if (params[key]?.format === 'path') set.push({ values: card.with, key });
  }
  const now = await follow(set.flatMap(({ values, key }) => strings(values[key])));
  if (now.size === 0) return undefined;
  const moved = (value: unknown): unknown => typeof value === 'string' ? now.get(value) ?? value : value;
  for (const { values, key } of set) {
    const value = values[key];
    values[key] = Array.isArray(value) ? value.map(moved) : moved(value);
  }
  return stringify(file, LAYOUT_YAML);
};

/**
 * Have every dashboard's cards say where `follow` finds what they show. A dashboard that cannot be
 * written stops none of the others: they are done, and then a `DashboardError` says which was not.
 */
const followInDashboards = async (cmd: Command, follow: Follow): Promise<DashboardsRenamed> => {
  const offers = offersById((await readCatalog(cmd)).offers);
  const dashboards: string[] = [];
  const failed: string[] = [];
  for (const path of await listDashboards(cmd)) {
    try {
      if (await cmd.sys.vfs.rewrite(cmd.access, path, (text) => movePaths(text, offers, follow))) dashboards.push(path);
    } catch (error) {
      failed.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failed.length > 0) throw new DashboardError(failed.join('; '));
  return { dashboards };
};

/** Have every dashboard's cards say where the home of an account or a group is, now that it is called `to`. */
export const renameInDashboards = (cmd: Command, kind: 'user' | 'group', from: string, to: string): Promise<DashboardsRenamed> => {
  const home = kind === 'user' ? homePath : groupHomePath;
  const [old, now] = [home(from), home(to)];
  return followInDashboards(
    cmd,
    (paths) => new Map(paths.filter((path) => path === old || path.startsWith(`${old}/`)).map((path) => [path, `${now}${path.slice(old.length)}`])),
  );
};

/** Have every dashboard's cards say where what they show is, now that `moves` were made. */
export const moveInDashboards = (cmd: Command, moves: PathMove[]): Promise<DashboardsRenamed> => followInDashboards(cmd, (paths) => followMoves(cmd.sys.vfs, paths, moves));

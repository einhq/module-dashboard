/**
 * What an account's or a group's new name changes in dashboards: the paths its cards are set to, for
 * its home is named after it.
 */

import type { Command } from '@ein/client';
import { groupHomePath, homePath } from '@ein/paths';
import { parse, stringify } from '@std/yaml';
import type { CardOffer, DashboardsRenamed } from './api.ts';
import { readCatalog } from './catalog.ts';
import { offersById } from './show.ts';
import { DashboardError, LAYOUT_YAML, listDashboards } from './store.ts';

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);

/** `value` with a path that is `from` or under it, alone or in a list, put under `to`. */
const moved = (value: unknown, from: string, to: string): unknown => {
  if (Array.isArray(value)) return value.map((each) => moved(each, from, to));
  return typeof value === 'string' && (value === from || value.startsWith(`${from}/`)) ? `${to}${value.slice(from.length)}` : value;
};

/**
 * A dashboard's YAML with what its cards take as a path (`format: path`) moved from under `from` to
 * under `to`, all else in it kept, what could not be read as a card too; undefined when no card has such a path.
 */
const movePaths = (text: string, offers: Map<string, CardOffer>, from: string, to: string): string | undefined => {
  let file: unknown;
  try {
    file = parse(text);
  } catch {
    return undefined; // no YAML, so no cards: dashboard-show says so
  }
  let changed = false;
  for (const card of isRecord(file) && Array.isArray(file.cards) ? file.cards : []) {
    if (!isRecord(card) || !isRecord(card.with)) continue;
    const params = offers.get(String(card.card))?.params.properties ?? {};
    for (const [key, value] of Object.entries(card.with)) {
      if (params[key]?.format !== 'path') continue;
      const now = moved(value, from, to);
      if (JSON.stringify(now) === JSON.stringify(value)) continue;
      card.with[key] = now;
      changed = true;
    }
  }
  return changed ? stringify(file, LAYOUT_YAML) : undefined;
};

/**
 * Have every dashboard's cards say where the home of an account or a group is, now that it is called
 * `to`. A dashboard that cannot be written stops none of the others: they are done, and then a
 * `DashboardError` says which was not.
 */
export const renameInDashboards = async (cmd: Command, kind: 'user' | 'group', from: string, to: string): Promise<DashboardsRenamed> => {
  const home = kind === 'user' ? homePath : groupHomePath;
  const offers = offersById((await readCatalog(cmd)).offers);
  const dashboards: string[] = [];
  const failed: string[] = [];
  for (const path of await listDashboards(cmd)) {
    try {
      if (await cmd.sys.vfs.rewrite(cmd.access, path, (text) => movePaths(text, offers, home(from), home(to)))) dashboards.push(path);
    } catch (error) {
      failed.push(`${path}: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
  if (failed.length > 0) throw new DashboardError(failed.join('; '));
  return { dashboards };
};

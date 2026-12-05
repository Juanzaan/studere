/**
 * Topic (and week) placement of a class, done by the generate call itself:
 * no extra model call. The client sends some of the materia's topics with
 * the transcript (`topicPlacementRequest`), the route asks the model for the
 * ids of the topics the class covered, and the client merges the reply
 * (`applyTopicPlacement`). A placement made by hand (`"user"`) is never
 * changed. Shared by the route (caps, `keepSentIds`, `placementWeek`) and the
 * composers: it imports only types, so neither side pulls the other's code.
 */

import type { Materia } from "@/lib/materia-types";
import type { StudySession } from "@/lib/types";

/** At most this many topics go with one generation. */
export const MAX_PLACEMENT_TOPICS = 80;
/** Longest topic title sent to the model. */
export const MAX_PLACEMENT_TITLE = 200;
/** Longest topic id accepted (ids are `t_<uuid>`). */
export const MAX_PLACEMENT_ID = 64;
/** A class is tagged with at most this many topics. */
export const MAX_CLASS_TOPICS = 2;
/** Highest week number accepted. */
export const MAX_PLACEMENT_WEEK = 999;

/** A topic as sent to the model; `week` (the week's number) only when the model picks the week. */
export type PlacementTopic = { id: string; title: string; week?: number };

/** What goes in the generate request for placement; `{}` when nothing is to be placed. */
export type PlacementRequest = { topics?: PlacementTopic[]; pickWeek?: boolean };

/** The placement fields of the generate reply, untrusted. */
export type PlacementReply = { topicIds?: unknown; weekIndex?: unknown };

type PlacementFields = Pick<StudySession, "weekId" | "weekPlacement" | "topicsPlacement" | "topicIds">;

/** The string ids of `ids` that are in `sent`, each once, in order, at most `max`. */
export function keepSentIds(ids: unknown, sent: ReadonlySet<string>, max: number): string[] {
  const list: unknown[] = Array.isArray(ids) ? ids : [];
  return [...new Set(list.filter((id): id is string => typeof id === "string" && sent.has(id)))].slice(0, max);
}

/**
 * The week number to keep from the model's `weekIndex`, made to agree with
 * the class's topics (`kept`). A `weekIndex` that is not the week of a topic
 * sent is ignored. With kept topics, the week must hold one of them; if it
 * does not, the one week they share is used, and with no single shared week
 * the week stays unset. Without kept topics the (valid) `weekIndex` decides.
 */
export function placementWeek(kept: readonly string[], topics: readonly PlacementTopic[], weekIndex: unknown): number | undefined {
  const sentWeeks = new Set(topics.map((topic) => topic.week).filter((week): week is number => week !== undefined));
  const candidate = typeof weekIndex === "number" && sentWeeks.has(weekIndex) ? weekIndex : undefined;
  if (kept.length === 0) return candidate;
  const keptSet = new Set(kept);
  const keptWeeks = new Set(
    topics.filter((topic) => keptSet.has(topic.id) && topic.week !== undefined).map((topic) => topic.week as number),
  );
  if (candidate !== undefined && keptWeeks.has(candidate)) return candidate;
  return keptWeeks.size === 1 ? [...keptWeeks][0] : undefined;
}

/**
 * Topics to send with a class's transcript: the class's week's topics when it
 * has a week, else every topic. When the weeks are undated and the week was
 * not placed by hand, the model also picks the week (`pickWeek`), so each
 * topic carries its week's number. Nothing when there is nothing for the AI
 * to place (both placements by hand) or no programme.
 */
export function topicPlacementRequest(materia: Materia | null, session: PlacementFields): PlacementRequest {
  if (!materia || materia.topics.length === 0) return {};
  const pickWeek =
    materia.weeks.length > 0 && !materia.weeks.some((week) => week.startDate) && session.weekPlacement !== "user";
  if (!pickWeek && session.topicsPlacement === "user") return {};

  const week = session.weekId ? materia.weeks.find((w) => w.id === session.weekId) : undefined;
  const ordered = [...materia.topics].sort((a, b) => a.order - b.order);
  const chosen = week ? ordered.filter((topic) => week.topicIds.includes(topic.id)) : ordered;

  const weekOf = new Map<string, number>();
  if (pickWeek) {
    for (const w of [...materia.weeks].sort((a, b) => a.index - b.index)) {
      for (const id of w.topicIds) if (!weekOf.has(id)) weekOf.set(id, w.index);
    }
  }

  const topics: PlacementTopic[] = chosen
    .filter((topic) => topic.id && topic.id.length <= MAX_PLACEMENT_ID && topic.title.trim())
    .slice(0, MAX_PLACEMENT_TOPICS)
    .map((topic) => {
      const number = weekOf.get(topic.id);
      return {
        id: topic.id,
        title: topic.title.trim().slice(0, MAX_PLACEMENT_TITLE),
        ...(number !== undefined && Number.isInteger(number) && number >= 1 && number <= MAX_PLACEMENT_WEEK ? { week: number } : {}),
      };
    });
  if (topics.length === 0) return {};
  return pickWeek ? { topics, pickWeek: true } : { topics };
}

/**
 * The fields to write on the class from the generate reply. Topic ids are
 * kept only when they were sent, at most 2; a `weekIndex` only when the week
 * was asked for, names a week of the materia and agrees with the class's
 * topics (`placementWeek`). Placements by hand are never touched.
 */
export function applyTopicPlacement(
  session: PlacementFields,
  materia: Materia | null,
  request: PlacementRequest,
  reply: PlacementReply,
): Partial<StudySession> {
  const patch: Partial<StudySession> = {};
  if (!materia || !request.topics?.length) return patch;

  const sent = new Set(request.topics.map((topic) => topic.id));
  if (session.topicsPlacement !== "user") {
    patch.topicIds = keepSentIds(reply.topicIds, sent, MAX_CLASS_TOPICS);
    patch.topicsPlacement = "ai";
  }

  const dated = materia.weeks.some((week) => week.startDate);
  if (request.pickWeek && !dated && session.weekPlacement !== "user") {
    // The class's topics after the merge decide which week agrees with them.
    const topics = patch.topicIds ?? keepSentIds(session.topicIds, sent, MAX_CLASS_TOPICS);
    const number = placementWeek(topics, request.topics, reply.weekIndex);
    const week = number === undefined ? undefined : materia.weeks.find((w) => w.index === number);
    if (week) {
      patch.weekId = week.id;
      patch.weekPlacement = "ai";
    }
  }
  return patch;
}

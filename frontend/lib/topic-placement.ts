/**
 * Topic (and week) placement of a class, done by the generate call itself:
 * no extra model call. The client sends some of the materia's topics with
 * the transcript (`topicPlacementRequest`), the route asks the model for the
 * ids of the topics the class covered, and the client merges the reply
 * (`applyTopicPlacement`). A placement made by hand (`"user"`) is never
 * changed. Shared by the route (caps) and the composers.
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

type PlacementFields = Pick<StudySession, "weekId" | "weekPlacement" | "topicsPlacement">;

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
 * was asked for and names a week of the materia. Placements by hand are
 * never touched.
 */
export function applyTopicPlacement(
  session: PlacementFields,
  materia: Materia | null,
  request: PlacementRequest,
  reply: PlacementReply,
): Partial<StudySession> {
  const patch: Partial<StudySession> = {};
  if (!materia || !request.topics?.length) return patch;

  if (session.topicsPlacement !== "user") {
    const sent = new Set(request.topics.map((topic) => topic.id));
    const ids = Array.isArray(reply.topicIds) ? reply.topicIds : [];
    const kept = [...new Set(ids.filter((id): id is string => typeof id === "string" && sent.has(id)))];
    patch.topicIds = kept.slice(0, MAX_CLASS_TOPICS);
    patch.topicsPlacement = "ai";
  }

  const dated = materia.weeks.some((week) => week.startDate);
  if (request.pickWeek && !dated && session.weekPlacement !== "user" && typeof reply.weekIndex === "number") {
    const week = materia.weeks.find((w) => w.index === reply.weekIndex);
    if (week) {
      patch.weekId = week.id;
      patch.weekPlacement = "ai";
    }
  }
  return patch;
}

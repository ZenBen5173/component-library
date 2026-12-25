"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  VALUELESS_OPERATORS,
  type FilterRule,
  type RowTotal,
  type TableQuestion,
  type TableSource,
} from "./types";
import type { Row } from "./rows";

/** Long enough that a word being typed is asked about once, short enough to feel immediate. */
const TYPING_PAUSE = 250;
/** Two moves in time closer together than this are one going on. */
const HURRY = 600;
const FAILED = "The list could not be loaded. Check your connection and try again.";

/** The question without lines still being filled in, so opening an empty filter asks nothing. */
export function askedOf(q: TableQuestion): TableQuestion {
  const rules = q.rules.filter(
    (r) => VALUELESS_OPERATORS.includes(r.op) || String([r.value].flat()[0] ?? "").trim(),
  );
  // Whose days are meant matters only to a line that names one.
  const days = new Set(
    [...rules, ...(q.also ?? [])].flatMap((r) => (VALUELESS_OPERATORS.includes(r.op) ? [] : r.key)),
  );
  const moments = q.clock?.keys.filter((key) => days.has(key)).sort() ?? [];
  return {
    search: q.search,
    sort: q.sort,
    rules,
    conjunction: q.conjunction,
    groupBy: q.groupBy,
    ...(q.as && { as: q.as }),
    // Groups inside groups need groups.
    ...(q.groupBy && q.subGroup && { subGroup: q.subGroup }),
    ...(q.also?.length && { also: q.also }),
    ...(q.only && { only: q.only }),
    ...(q.many && { many: true }),
    ...(moments.length && { clock: { zone: q.clock!.zone, keys: moments } }),
  };
}

/** Two questions with the same answer have the same key: which line was written first says nothing. */
export const keyOf = (q: TableQuestion): string => {
  const {
    search,
    sort,
    rules,
    conjunction,
    groupBy,
    as = {},
    subGroup,
    also,
    only,
    clock,
  } = askedOf(q);
  const types = Object.entries(as).sort(([a], [b]) => (a < b ? -1 : 1));
  return JSON.stringify([
    search,
    sort.map((s) => [s.key, s.dir]),
    rules.map((r) => [r.key, r.op, r.value, r.group?.id, r.group?.op]),
    rules.length > 1 ? conjunction : "",
    groupBy,
    ...(types.length ? [types] : []),
    ...(subGroup || also || only
      ? [{ subGroup, also: also?.map((r) => [r.key, r.op, r.value, r.group?.id]), only }]
      : []),
    ...(clock ? [clock] : []),
  ]);
};

type Answer = {
  /** The source and question it belongs to. */
  source: TableSource;
  key: string;
  rows: Row[];
  /** How many rows the server has sent, which is where the next page starts. */
  sent: number;
  total: RowTotal;
  more: boolean;
};

/** Adds a page. A row that moved to a later page meanwhile is not shown twice. */
export function addPage(rows: Row[], page: Row[], rowId: (row: Row) => string): Row[] {
  const seen = new Set(rows.map(rowId));
  return [...rows, ...page.filter((r) => !seen.has(rowId(r)))];
}

/** A total that is still being counted is null until it is there. */
function useTotal(total: RowTotal): { total: number | null; counting: boolean } {
  const [counted, setCounted] = useState<{ of: RowTotal; n: number | null } | null>(null);
  useEffect(() => {
    if (total === null || typeof total === "number") return;
    let dropped = false;
    const done = (n: number | null) => {
      if (!dropped) setCounted({ of: total, n });
    };
    // A connection lost halfway: the rows stay, without their number.
    total.then(done, () => done(null));
    return () => {
      dropped = true;
    };
  }, [total]);
  if (total === null || typeof total === "number") return { total, counting: false };
  return counted?.of === total
    ? { total: counted.n, counting: false }
    : { total: null, counting: true };
}

/**
 * The rows of a list that lives on the server . The last answer stays on screen while the
 * next one is on its way, and an answer to a question nobody asks any more is dropped.
 */
export function useSource(
  source: TableSource | undefined,
  data: Row[],
  question: TableQuestion,
  rowId: (row: Row) => string,
) {
  const key = keyOf(question);
  const first = useMemo<Answer | null>(
    () =>
      source
        ? {
            source,
            key: keyOf(source.asked),
            rows: data,
            sent: data.length,
            total: source.total,
            more: source.more,
          }
        : null,
    [source, data],
  );
  const [got, setGot] = useState<Answer | null>(null);
  const [failed, setFailed] = useState<{ key: string; message: string } | null>(null);
  const [tries, setTries] = useState(0);
  const fits = (a: Answer | null) => !!a && a.source === source && a.key === key;
  // The page was read again while many rows were loaded: read as many again, so the place is kept.
  const again = got && got.source !== source && got.key === key ? got.sent : 0;
  const current = fits(got) ? got : fits(first) && again <= first!.sent ? first : null;
  const waiting = !!source && !current;
  const latest = useRef({ key, source });
  const loading = useRef<Promise<Answer | string> | null>(null);
  useEffect(() => {
    latest.current = { key, source };
    loading.current = null;
  }, [key, source]);

  const read = async (offset: number): ReturnType<TableSource["read"]> => {
    try {
      return await source!.read({ ...askedOf(question), offset });
    } catch {
      return { ok: false, message: FAILED };
    }
  };

  const { search } = question;
  const lastSearch = useRef(search);
  // Somebody who clicks on through the months asks only for the one they stop at: each question counts
  // against their read limit (ADR 0072). A single click is answered at once.
  const time = question.also?.map((r) => r.value).join(" ");
  const moved = useRef({ time, at: 0 });
  useEffect(() => {
    if (!waiting || !source) return;
    let dropped = false;
    const typing = lastSearch.current !== search;
    lastSearch.current = search;
    const moving = moved.current.time !== undefined && moved.current.time !== time;
    const hurried = moving && Date.now() - moved.current.at < HURRY;
    moved.current = { time, at: moving ? Date.now() : moved.current.at };
    const ask = async () => {
      let rows: Row[] = [];
      let sent = 0;
      let total: RowTotal = null;
      let more = true;
      while (more && (sent === 0 || sent < again)) {
        const page = await read(sent);
        if (dropped) return;
        if (!page.ok) return setFailed({ key, message: page.message });
        rows = addPage(rows, page.rows, rowId);
        sent += page.rows.length;
        total ??= page.total;
        more = page.more && page.rows.length > 0;
      }
      setFailed(null);
      setGot({ source, key, rows, sent, total, more });
    };
    const timer = setTimeout(() => void ask(), typing || hurried ? TYPING_PAUSE : 0);
    return () => {
      dropped = true;
      clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- `key` says all that the question does
  }, [waiting, source, key, tries]);

  /** Reads the next page onto `from`. Asked twice at once, it reads once. */
  const next = (from: Answer): Promise<Answer | string> =>
    (loading.current ??= (async () => {
      const page = await read(from.sent);
      if (latest.current.key !== from.key || latest.current.source !== from.source)
        return "The list changed meanwhile. Please try again.";
      loading.current = null;
      if (!page.ok) {
        setFailed({ key: from.key, message: page.message });
        return page.message;
      }
      const answer: Answer = {
        ...from,
        rows: addPage(from.rows, page.rows, rowId),
        sent: from.sent + page.rows.length,
        more: page.more && page.rows.length > 0,
      };
      setFailed(null);
      setGot(answer);
      return answer;
    })());

  /** The rows behind one mark of a chart, whole. A string says why there are none. */
  const readAlso = async (also: FilterRule[]): Promise<{ rows: Row[]; more: boolean } | string> => {
    try {
      const page = await source!.read({
        ...askedOf({
          ...question,
          only: undefined,
          also: [...(question.also ?? []), ...also],
        }),
        offset: 0,
      });
      return page.ok ? page : page.message;
    } catch {
      return FAILED;
    }
  };

  const shown = current ?? got ?? first;
  const { total, counting } = useTotal(shown?.total ?? null);
  return {
    rows: shown?.rows ?? data,
    /** Which question the rows on screen answer. */
    shownKey: shown?.key ?? "",
    /** Null while it is being counted, and when it could not be. */
    total,
    counting,
    more: !!shown?.more,
    waiting,
    readAlso,
    problem: failed?.key === key ? failed.message : null,
    retry: () => {
      setFailed(null);
      setTries(tries + 1);
    },
    loadMore: () => {
      if (current?.more) void next(current);
    },
    /**
     * Every row there is to load, for a download, with how many the server sent and how many there are
     * in all. A string says why it stopped.
     */
    loadAll: async (): Promise<{ rows: Row[]; sent: number; total: number | null } | string> => {
      let all = current;
      if (!all) return "The list is still loading. Please try again.";
      while (all.more) {
        const step: Answer | string = await next(all);
        if (typeof step === "string") return step;
        all = step;
      }
      const total = await Promise.resolve(all.total).catch(() => null);
      return { rows: all.rows, sent: all.sent, total };
    },
  };
}

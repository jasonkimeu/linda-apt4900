import { v } from "convex/values";
import { internal } from "./_generated/api";
import { action, internalQuery } from "./_generated/server";
import { START, verifyPage, type ChainCursor } from "./lib/audit";
import { keyResolver } from "./lib/auditLog";
import { requireMember } from "./lib/auth";

const PAGE = 500;

/** One page of a school's chain, plus its stored head. Owners only. */
export const page = internalQuery({
  args: { schoolId: v.id("schools"), afterSeq: v.number() },
  handler: async (ctx, { schoolId, afterSeq }) => {
    await requireMember(ctx, schoolId, "owner");
    const events = await ctx.db
      .query("auditEvents")
      .withIndex("by_school_seq", (q) =>
        q.eq("schoolId", schoolId).gt("seq", afterSeq),
      )
      .order("asc")
      .take(PAGE);
    const head = await ctx.db
      .query("auditState")
      .withIndex("by_school", (q) => q.eq("schoolId", schoolId))
      .unique();
    return { events, head: head ? { seq: head.seq, mac: head.mac } : null };
  },
});

type Verdict = {
  intact: boolean;
  /** First sequence number that failed (edited, missing, unknown key or cut off). */
  brokenAt: number | null;
  checked: number;
  head: { seq: number; mac: string } | null;
};

/**
 * Re-computes the school's whole audit chain page by page and checks that it
 * ends exactly at the stored head, so edits, gaps, deletions anywhere and
 * removal of the newest events are all detected. An action (not a reactive
 * query), so it runs once per request rather than on every new event.
 */
export const verify = action({
  args: { schoolId: v.id("schools") },
  handler: async (ctx, { schoolId }): Promise<Verdict> => {
    const keyFor = keyResolver(schoolId);
    let cursor: ChainCursor = START;
    let head: Verdict["head"] | undefined;
    for (;;) {
      const p = await ctx.runQuery(internal.audit.page, {
        schoolId,
        afterSeq: cursor.nextSeq - 1,
      });
      head = p.head;
      const r = await verifyPage(keyFor, p.events, cursor);
      if ("brokenAt" in r)
        return {
          intact: false,
          brokenAt: r.brokenAt,
          checked: r.brokenAt - 1,
          head,
        };
      cursor = r.cursor;
      if (p.events.length < PAGE) break;
    }
    const checked = cursor.nextSeq - 1;
    head ??= null;
    const endsAtHead = head
      ? head.seq === checked && head.mac === cursor.prevMac
      : checked === 0;
    return endsAtHead
      ? { intact: true, brokenAt: null, checked, head }
      : { intact: false, brokenAt: checked + 1, checked, head };
  },
});

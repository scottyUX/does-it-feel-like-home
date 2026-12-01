import { cookies } from "next/headers";
import { assignFromPairs, assignVisit } from "@/lib/assign";
import { getSql } from "@/lib/db";
import { loadManifest } from "@/lib/manifest";
import type { BackgroundAnswers } from "@/lib/background";
import type {
  CurrentPair,
  Locale,
  ReasonTags,
  ReasonOther,
  PairMetrics,
  WebsiteMark,
  Sides,
  SiteType,
} from "@/lib/types";
import { SITE_TYPES } from "@/lib/types";

const SESSION_COOKIE = "diflh_session";

type SessionRow = {
  id: string;
  locale: Locale;
  combination: string;
  pair_order: SiteType[];
  sides: Sides;
  study_data: { tourDone?: boolean };
};

const isLocale = (value: string): value is Locale =>
  value === "en" || value === "zh";

const isSiteType = (value: string): value is SiteType =>
  SITE_TYPES.includes(value as SiteType);

export const readSessionId = async () => {
  const store = await cookies();
  return store.get(SESSION_COOKIE)?.value ?? null;
};

// Drops this browser's link to its session; the saved answers stay in the database.
export const forgetSession = async () => {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
};

export const createParticipantSession = async (
  locale: Locale,
  metadata: { screen: { width: number; height: number }; browser: string },
) => {
  const manifest = await loadManifest();
  // One category with a US-side and a China-side site is enough to build a pair.
  if (!manifest || manifest.sites.length < 2)
    return { error: "not_ready" as const };
  const sql = getSql();
  if (!sql) return { error: "store" as const };

  const sequence =
    await sql`select nextval('participant_assignment_seq') as rotation`;
  const rotation = Number(sequence[0].rotation);
  const availableTypes = [...new Set(manifest.sites.map((site) => site.type))];
  const assigned = manifest.pairs?.length
    ? assignFromPairs(manifest.pairs, rotation)
    : assignVisit(manifest.sites, rotation, availableTypes);
  const id = crypto.randomUUID();
  await sql`
    insert into sessions (id, locale, combination, pair_order, sides, study_data)
    values (
      ${id},
      ${locale},
      ${assigned.combination},
      ${JSON.stringify(assigned.pairOrder)}::jsonb,
      ${JSON.stringify(assigned.sides)}::jsonb,
      ${JSON.stringify({ ...metadata, status: "in_progress" })}::jsonb
    )
  `;

  const store = await cookies();
  store.set(SESSION_COOKIE, id, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 90,
  });
  return { error: null };
};

const loadSession = async (id: string) => {
  const sql = getSql();
  if (!sql) return null;
  const rows = await sql`
    select id, locale, combination, pair_order, sides, study_data
    from sessions
    where id = ${id}
  `;
  const row = rows[0] as SessionRow | undefined;
  if (!row || !isLocale(row.locale)) return null;
  return {
    ...row,
    pair_order:
      typeof row.pair_order === "string"
        ? JSON.parse(row.pair_order)
        : row.pair_order,
    sides: typeof row.sides === "string" ? JSON.parse(row.sides) : row.sides,
  };
};

export const updateStudyLanguage = async (locale: Locale) => {
  const id = await readSessionId();
  if (!id) return false;
  const sql = getSql();
  if (!sql) throw new Error("Study storage is unavailable");
  const rows = await sql`
    update sessions
    set locale = ${locale}
    where id = ${id}
      and coalesce(study_data->>'tourDone', 'false') = 'false'
      and not exists (
        select 1 from pair_responses where session_id = sessions.id
      )
    returning id
  `;
  return rows.length > 0;
};

export const readVisit = async (): Promise<
  | { phase: "pair"; pair: CurrentPair }
  | { phase: "background"; locale: Locale; sessionId: string }
  | { phase: "done"; locale: Locale }
  | null
> => {
  const id = await readSessionId();
  if (!id) return null;
  const sql = getSql();
  if (!sql) return null;
  const session = await loadSession(id);
  if (!session) return null;

  const background =
    await sql`select session_id from background where session_id = ${id}`;
  if (background.length > 0) return { phase: "done", locale: session.locale };

  const responses = await sql`
    select site_type
    from pair_responses
    where session_id = ${id}
    order by pair_index asc
  `;
  if (responses.length >= session.pair_order.length) {
    return { phase: "background", locale: session.locale, sessionId: id };
  }

  const siteType = session.pair_order[responses.length];
  if (!siteType || !isSiteType(siteType)) return null;
  const side = session.sides[siteType];
  return {
    phase: "pair",
    pair: {
      sessionId: id,
      tourDone: Boolean(session.study_data?.tourDone),
      locale: session.locale,
      pairIndex: responses.length,
      pairCount: session.pair_order.length,
      siteType,
      leftId: side.left,
      rightId: side.right,
    },
  };
};

export const savePair = async (input: {
  siteType: SiteType;
  enjoyment: string;
  familiarityLeft: number;
  familiarityRight: number;
  chineseModelSide: string;
  reason: string;
  reasonTags: ReasonTags;
  reasonOther: ReasonOther;
  metrics: PairMetrics;
  marks: WebsiteMark[];
}) => {
  const id = await readSessionId();
  if (!id) return { error: "missing" as const };
  const sql = getSql();
  if (!sql) return { error: "store" as const };
  const session = await loadSession(id);
  if (!session) return { error: "missing" as const };

  const existing = await sql`
    select pair_index from pair_responses where session_id = ${id} order by pair_index asc
  `;
  const pairIndex = existing.length;
  const expected = session.pair_order[pairIndex];
  if (!expected || expected !== input.siteType)
    return { error: "stale" as const };
  const side = session.sides[input.siteType];

  try {
    await sql`
      insert into pair_responses (
        id, session_id, site_type, pair_index, left_site_id, right_site_id,
        enjoyment, familiarity_left, familiarity_right, chinese_model_side, reason, reason_tags, study_data
      )
      values (
        ${crypto.randomUUID()},
        ${id},
        ${input.siteType},
        ${pairIndex},
        ${side.left},
        ${side.right},
        ${input.enjoyment},
        ${input.familiarityLeft},
        ${input.familiarityRight},
        ${input.chineseModelSide},
        ${input.reason || null},
        ${JSON.stringify(input.reasonTags)}::jsonb,
        ${JSON.stringify({ other: input.reasonOther, metrics: input.metrics, marks: input.marks.map((mark) => ({ ...mark, screenshot: undefined })) })}::jsonb
      )
    `;
  } catch (error) {
    const message = error instanceof Error ? error.message : "";
    if (!message.includes("duplicate") && !message.includes("unique")) {
      return { error: "store" as const };
    }
  }
  await sql`update sessions set current_pair = ${pairIndex + 1}, last_active_at = now() where id = ${id}`;
  await sql`delete from study_drafts where session_id = ${id} and site_type = ${input.siteType}`;
  return {
    error: null,
    finishedPairs: pairIndex + 1 >= session.pair_order.length,
  };
};

export const saveBackground = async (input: BackgroundAnswers) => {
  const id = await readSessionId();
  if (!id) return { error: "missing" as const };
  const sql = getSql();
  if (!sql) return { error: "store" as const };
  const visit = await readVisit();
  if (visit?.phase !== "background") return { error: "stale" as const };
  const livesNow =
    input.livesNow === "other" ? input.livesSpecify : input.livesNow;
  await sql`
    insert into background (
      session_id, lives_now, years_abroad, design_experience,
      age, gender_identities, gender_self_describe, born, born_specify, grew_up, grew_up_specify, lives_specify,
      years_outside, first_language, language_specify, chinese_web_use
    )
    values (
      ${id},
      ${livesNow},
      ${input.yearsOutside},
      ${input.designExperience},
      ${input.age},
      ${JSON.stringify(input.gender)}::jsonb,
      ${input.genderDescribe || null},
      ${input.born},
      ${input.born === "other" ? input.bornSpecify : null},
      ${input.grewUp},
      ${input.grewUp === "other" ? input.grewUpSpecify : null},
      ${input.livesNow === "other" ? input.livesSpecify : null},
      ${input.yearsOutside},
      ${input.firstLanguage},
      ${input.firstLanguage === "other" ? input.languageSpecify : null},
      ${input.chineseWebUse}
    )
    on conflict (session_id) do nothing
  `;
  await sql`update sessions set completed_at = now(), last_active_at = now(), study_data = study_data || '{"status":"completed"}'::jsonb where id = ${id}`;
  return { error: null };
};

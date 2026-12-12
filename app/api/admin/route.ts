import { NextRequest, NextResponse } from "next/server";
import { getDb, ADMIN_ID } from "../../../lib/server";
import { verifyTelegram } from "../../../lib/telegram";

export const runtime = "nodejs";

export async function POST(req: NextRequest) {
try {
const { initData, days } = await req.json();
const period = [1, 7, 30].includes(days) ? days : 7;
const until = new Date();
const since = new Date(until.getTime() - period * 86400000).toISOString();
const end = until.toISOString();
const user = verifyTelegram(initData);


if (String(user.id) !== ADMIN_ID) {
  return NextResponse.json(
    { error: "Admin access denied" },
    { status: 403 }
  );
}

const db = getDb();
const { data: offers, error } = await db
  .from("offers")
  .select("id,name,active");

if (error) throw error;

const stats = [];

for (const offer of offers ?? []) {
  const { count, error: countError } = await db
    .from("clicks")
    .select("*", { count: "exact", head: true })
    .eq("offer_id", offer.id);
  if (countError) throw countError;

  stats.push({
    id: offer.id,
    name: offer.name,
    active: offer.active,
    clicks: count ?? 0
  });
}

const { count: partners, error: partnerError } = await db
  .from("profiles")
  .select("*", { count: "exact", head: true });

if (partnerError) throw partnerError;
const campaigns = await db.rpc("nicewins_campaign_stats");
if (campaigns.error) {
  return NextResponse.json({ error: "Campaign stats unavailable" }, { status: 500 });
}

const points = await db.rpc("nicewins_admin_points");

const [newProfiles, totalClicks, totalOpens] = await Promise.all([
  db.from("profiles").select("*", { count: "exact", head: true }).gte("created_at", since).lt("created_at", end),
  db.from("clicks").select("*", { count: "exact", head: true }).gte("clicked_at", since).lt("clicked_at", end),
  db.from("campaign_opens").select("*", { count: "exact", head: true }).gte("opened_at", since).lt("opened_at", end),
]);
if (newProfiles.error || totalClicks.error || totalOpens.error) throw new Error("Period statistics unavailable");
const sources = Array.from(new Set<string>([
  ...(campaigns.data?.opens ?? []).map((r: {campaign: string}) => r.campaign),
  ...(campaigns.data?.clicks ?? []).map((r: {campaign: string}) => r.campaign),
].filter((v: unknown): v is string => typeof v === "string")));
const breakdown = await Promise.all(sources.map(async campaign => {
  const [o, c] = await Promise.all([
    db.from("campaign_opens").select("*", { count: "exact", head: true }).eq("campaign", campaign).gte("opened_at", since).lt("opened_at", end),
    db.from("clicks").select("*", { count: "exact", head: true }).eq("campaign", campaign).gte("clicked_at", since).lt("clicked_at", end),
  ]);
  if (o.error || c.error) throw new Error("Source statistics unavailable");
  return { campaign, opens: o.count ?? 0, clicks: c.count ?? 0 };
}));
const unattributed = await db.from("clicks").select("*", { count: "exact", head: true }).is("campaign", null).gte("clicked_at", since).lt("clicked_at", end);
if (unattributed.error) throw unattributed.error;
return NextResponse.json({
  period: { days: period, since, end, newProfiles: newProfiles.count ?? 0, clicks: totalClicks.count ?? 0, opens: totalOpens.count ?? 0, unattributed: unattributed.count ?? 0, breakdown },
  points: points.error ? null : points.data,
  campaigns: campaigns.data,
  partners: partners ?? 0,
  offers: stats
}, { headers: { "Cache-Control": "no-store" } });
} catch {
return NextResponse.json(
{ error: "Unauthorized" },
{ status: 401 }
);
}
}

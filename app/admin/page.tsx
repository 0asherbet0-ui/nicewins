"use client";

import { useEffect, useState } from "react";


type CampaignStats = {
  opens: { campaign: string; count: number }[];
  clicks: { campaign: string; offer_id: string; name: string; count: number }[];
};

type PointBalance = { telegramId: string; name: string | null; username: string | null; points: number };

type AdminStats = {
  period: { days: number; since: string; end: string; newProfiles: number; clicks: number; opens: number; unattributed: number; breakdown: { campaign: string; opens: number; clicks: number }[] };
  points: PointBalance[] | null;
  partners: number;
  offers: { id: string; name: string; active: boolean; clicks: number }[];
  campaigns: CampaignStats;
};

export default function AdminPage() {
const [search, setSearch] = useState("");
const [days, setDays] = useState(7);
const [refresh, setRefresh] = useState(0);
const [data, setData] = useState<AdminStats | null>(null);
const [error, setError] = useState("Loading…");

useEffect(() => {
let cancelled = false;
async function load() {
setError("Loading…");
const initData = window.Telegram?.WebApp?.initData;


  if (!initData) {
    setError("Open NiceWins in Telegram.");
    return;
  }

  try {
    const response = await fetch("/api/admin", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ initData, days })
    });

    const result = await response.json();

    if (!response.ok) throw new Error(result.error);

    if (cancelled) return;
    setData(result);
    setError("");
  } catch {
    setError("Couldn't load the admin statistics.");
  }
}

load();
return () => { cancelled = true; };
}, [days, refresh]);

if (error) {
return <main style={{ padding: 25 }}><p role="status">{error}</p>{error !== "Loading…" && <button onClick={() => setRefresh(v => v + 1)}>Retry</button>}</main>;
}

if (!data) return <main style={{ padding: 25 }}>Loading…</main>;

const query = search.trim().toLowerCase().replace(/^@/, "");
const matchingBalances = data.points?.filter(user =>
  [user.name, user.username, user.telegramId].some(value => value?.toLowerCase().includes(query)),
);

const { opens, clicks } = data.campaigns;
const campaigns = Array.from(new Set([...opens, ...clicks].map(row => row.campaign))).sort();

const period = data.period;
function exportCsv() {
  const safe = (value: string | number) => {
    let v = String(value);
    if (/^[=+\-@\t\r\n]/.test(v)) v = "'" + v;
    return '"' + v.replace(/"/g, '""') + '"';
  };
  const rows = [
    ["From UTC", period.since], ["To UTC (exclusive)", period.end],
    ["New profiles", period.newProfiles], ["Recorded offer clicks", period.clicks],
    ["Recorded campaign opens", period.opens], ["Clicks without campaign", period.unattributed],
    ["Campaign", "Recorded opens", "Recorded clicks"],
    ...period.breakdown.map(r => [r.campaign, r.opens, r.clicks]),
  ];
  const blob = new Blob(["\uFEFF" + rows.map(row => row.map(safe).join(",")).join("\r\n")], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = "nicewins-" + period.days + "d.csv";
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
return (
<main style={{ maxWidth: 520, margin: "auto", padding: 22 }}>
<h1>NiceWins Admin</h1>
<section style={card}>
  <h2>Traffic overview</h2>
  <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
    {[1, 7, 30].map(d => <button key={d} aria-pressed={days === d} onClick={() => setDays(d)} style={{ ...control, background: days === d ? "#17634f" : "#334557" }}>{d === 1 ? "24 hours" : d + " days"}</button>)}
    <button style={control} onClick={() => setRefresh(v => v + 1)}>Refresh</button>
  </div>
  <p style={{ fontSize: 12, color: "#b9c9d6" }}>{period.since.slice(0, 16).replace("T", " ")} – {period.end.slice(0, 16).replace("T", " ")} UTC</p>
  <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 10 }}>
    {([["Campaign opens", period.opens], ["Offer clicks", period.clicks], ["New profiles", period.newProfiles], ["Unattributed clicks", period.unattributed]] as const).map(([label, count]) => <div key={label} style={{ background: "#101923", borderRadius: 10, padding: 12 }}><small>{label}</small><div style={{ fontSize: 28, fontWeight: 700 }}>{count.toLocaleString()}</div></div>)}
  </div>
  <p style={{ fontSize: 12 }}>Recorded events only. Opens and clicks are not unique visitors, registrations or deposits. New profiles are Telegram app profiles.</p>
  <h3>Campaign breakdown</h3>
  {period.breakdown.filter(r => r.opens || r.clicks).length === 0 && <p>No campaign activity in this period.</p>}
  {period.breakdown.filter(r => r.opens || r.clicks).map(r => <div key={r.campaign} style={{ borderTop: "1px solid #425566", padding: "10px 0", overflowWrap: "anywhere" }}><strong>{r.campaign}</strong><p style={{ margin: "6px 0" }}>{r.opens} opens · {r.clicks} clicks</p><div style={{ height: 6, background: "#344859", borderRadius: 4 }}><div style={{ height: 6, background: "#40b79b", borderRadius: 4, width: (100 * r.clicks / Math.max(1, period.clicks)) + "%" }} /></div><small>Share of all recorded clicks</small></div>)}
  <button style={control} onClick={exportCsv}>Export CSV</button>
  <p style={{ fontSize: 12 }}>Aggregate report only; no Telegram names or IDs included. Downloads depend on the Telegram client.</p>
</section>
<h2>All-time statistics</h2>


  <section style={card}>
    <p>Total partners</p>
    <h1>{data.partners}</h1>
  </section>

  <section style={card}>
    <h2>NiceWins points</h2>
    {matchingBalances ? (
      <>
        <label htmlFor="points-search">Search by name, username or Telegram ID</label>
        <input id="points-search" type="search" value={search}
          onChange={event => setSearch(event.target.value)}
          style={{ display: "block", width: "100%", boxSizing: "border-box", margin: "8px 0 14px", padding: 8 }} />
        {matchingBalances.length === 0 ? <p>No users found.</p> : (
          <table style={{ width: "100%", textAlign: "left", overflowWrap: "anywhere" }}>
            <thead><tr><th scope="col">Telegram user</th><th scope="col">Points</th></tr></thead>
            <tbody>
              {matchingBalances.map(user => (
                <tr key={user.telegramId}>
                  <td style={{ padding: "8px 8px 8px 0" }}>
                    {[user.name, user.username && "@" + user.username].filter(Boolean).join(" · ") || "Unknown name"}
                    <br /><small>{user.telegramId}</small>
                  </td>
                  <td>{user.points.toLocaleString()}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </>
    ) : <p>Couldn't load points. Reopen the admin dashboard to retry.</p>}
  </section>

  <h2>Affiliate statistics</h2>

  {data.offers.map((offer) => (
    <section key={offer.id} style={card}>
      <h3>{offer.name}</h3>
      <p>Clicks: {offer.clicks}</p>
      <p>Status: {offer.active ? "Active" : "Inactive"}</p>
    </section>
  ))}

  <h2>Telegram post statistics</h2>
  {campaigns.length === 0 && <p>No campaign traffic has been recorded yet.</p>}
  {campaigns.map(campaign => (
    <section key={campaign} style={card}>
      <h3>{campaign}</h3>
      <p>App opens: {opens.find(row => row.campaign === campaign)?.count ?? 0}</p>
      <p>Offer clicks:</p>
      <ul>
        {data.offers.map(offer => (
          <li key={offer.id}>
            {offer.name} — {clicks.find(row => row.campaign === campaign && row.offer_id === offer.id)?.count ?? 0}
          </li>
        ))}
      </ul>
    </section>
  ))}
</main>
);
}

const card: React.CSSProperties = {
background: "#1C2937",
padding: 20,
borderRadius: 14,
marginBottom: 15
};

const control: React.CSSProperties = { border: 0, borderRadius: 8, padding: "10px 12px", color: "white", background: "#334557", cursor: "pointer" };

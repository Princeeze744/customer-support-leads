"use client";

import { useState, useMemo, useEffect, useCallback } from "react";
import { Plus, Phone, Search, LayoutDashboard, Users, LogOut, TrendingUp, Clock, Trash2, History, AlertTriangle, RefreshCw } from "lucide-react";
import { supabase } from "@/lib/supabase";

const ACCOUNTS: Record<string, string> = {
  "prince01": "Prince",
  "favour02": "Favour",
  "somto03": "Somto",
  "daniel04": "Daniel",
  "cshead05": "CS Head",
  "ceo06": "CEO",
};
const TEAM = ["Prince", "Favour", "Somto", "Daniel", "CS Head", "CEO"];
const LEADERS = ["Prince", "CS Head", "CEO"];
const SOURCES = ["Radio", "Princessa (FB)", "Kush (Digital)", "Lowkeys (Digital)"];
const SESSIONS = ["Morning", "Afternoon", "Evening"];
const STATUSES = ["New", "Contacted", "Responding", "Enrolled", "Not interested"] as const;
type Status = (typeof STATUSES)[number];
const PIPELINE = ["New", "Contacted", "Responding", "Enrolled"]; // funnel stages (excludes drop-off)
const STALE_DAYS = 2;

type Lead = {
  id: string; name: string; phone: string; source: string;
  status: string; session: string; availability: string;
  handler: string; notes: string; created_at: string; updated_at: string;
};
type Activity = { id: string; lead_name: string; action: string; detail: string; done_by: string; created_at: string };

const STATUS_STYLE: Record<string, string> = {
  "New": "bg-lt-mist text-lt-gray",
  "Contacted": "bg-lt-amber-soft text-lt-amber",
  "Responding": "bg-blue-100 text-lt-blue",
  "Enrolled": "bg-lt-green-soft text-lt-green",
  "Not interested": "bg-lt-red-soft text-lt-red",
};

function normPhone(p: string) { return (p || "").replace(/[^0-9]/g, "").slice(-10); }
function daysSince(iso: string) { return (Date.now() - new Date(iso).getTime()) / 86400000; }
function fmt(iso: string) { return new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short" }); }

const INPUT_CSS = `.lt-input{width:100%;border-radius:0.7rem;background:#fff;padding:0.6rem 0.8rem;font-size:0.9rem;color:#0f172a;outline:none;box-shadow:0 0 0 1px #e2e8f0 inset;}.lt-input:focus{box-shadow:0 0 0 2px #2563eb inset;}`;

export default function LeadDesk() {
  const [authed, setAuthed] = useState(false);
  const [pass, setPass] = useState("");
  const [me, setMe] = useState("");
  const [tab, setTab] = useState<"leads" | "board" | "log">("leads");
  const [leads, setLeads] = useState<Lead[]>([]);
  const [activity, setActivity] = useState<Activity[]>([]);
  const [loading, setLoading] = useState(false);
  const [search, setSearch] = useState("");
  const [filterSource, setFilterSource] = useState("All");
  const [showAdd, setShowAdd] = useState(false);
  const [delTarget, setDelTarget] = useState<Lead | null>(null);

  const isLeader = LEADERS.includes(me);

  const loadLeads = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.from("leads").select("*").order("updated_at", { ascending: false });
    setLeads((data as Lead[]) || []);
    setLoading(false);
  }, []);

  const loadActivity = useCallback(async () => {
    const { data } = await supabase.from("activity_log").select("*").order("created_at", { ascending: false }).limit(100);
    setActivity((data as Activity[]) || []);
  }, []);

  useEffect(() => {
    if (authed && me) { loadLeads(); loadActivity(); }
  }, [authed, me, loadLeads, loadActivity]);

  async function logAction(lead_name: string, lead_phone: string, action: string, detail: string) {
    await supabase.from("activity_log").insert({ lead_name, lead_phone, action, detail, done_by: me });
  }

  function findDuplicate(phone: string) {
    const key = normPhone(phone);
    if (!key) return null;
    return leads.find((l) => normPhone(l.phone) === key) || null;
  }

  async function addLead(l: { name: string; phone: string; source: string; session: string; availability: string; handler: string; notes: string }) {
    if (findDuplicate(l.phone)) return;
    const { data } = await supabase.from("leads").insert({ ...l, status: "New" }).select().single();
    if (data) {
      setLeads([data as Lead, ...leads]);
      await logAction(l.name, l.phone, "Added", `Source: ${l.source}, assigned to ${l.handler}`);
      loadActivity();
    }
    setShowAdd(false);
  }

  async function updateStatus(lead: Lead, status: Status) {
    const ts = new Date().toISOString();
    await supabase.from("leads").update({ status, updated_at: ts }).eq("id", lead.id);
    setLeads(leads.map((l) => (l.id === lead.id ? { ...l, status, updated_at: ts } : l)));
    await logAction(lead.name, lead.phone, "Status changed", `\u2192 ${status}`);
    loadActivity();
  }

  async function confirmDelete(reason: string) {
    if (!delTarget) return;
    const l = delTarget;
    await supabase.from("deleted_leads").insert({ original_id: l.id, name: l.name, phone: l.phone, source: l.source, status: l.status, handler: l.handler, reason, deleted_by: me });
    await supabase.from("leads").delete().eq("id", l.id);
    setLeads(leads.filter((x) => x.id !== l.id));
    await logAction(l.name, l.phone, "Deleted", `Reason: ${reason}`);
    loadActivity();
    setDelTarget(null);
  }

  function tryLogin() {
    const person = ACCOUNTS[pass.trim().toLowerCase()];
    if (person) { setMe(person); setAuthed(true); setPass(""); }
  }
  if (!authed || !me) {
    const bad = pass.length >= 4 && !ACCOUNTS[pass.trim().toLowerCase()];
    return (
      <div className="flex min-h-screen items-center justify-center bg-lt-ink px-5">
        <div className="w-full max-w-sm rounded-2xl bg-white p-8 shadow-2xl">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-lt-blue text-white"><LayoutDashboard size={22} /></div>
            <div><div className="font-display text-xl font-extrabold text-lt-ink leading-none">T2R Lead Desk</div><div className="text-xs text-lt-gray">Enter your personal code</div></div>
          </div>
          <p className="mt-6 text-sm font-semibold text-lt-ink/70">Your access code</p>
          <input value={pass} onChange={(e) => setPass(e.target.value)} type="password" placeholder="e.g. yourname01" className="lt-input mt-2" onKeyDown={(e) => { if (e.key === "Enter") tryLogin(); }} />
          {bad ? <p className="mt-2 text-xs text-lt-red">Code not recognised</p> : null}
          <button onClick={tryLogin} className="mt-4 w-full rounded-xl bg-lt-blue px-5 py-3 text-sm font-semibold text-white hover:bg-lt-blue-dark">Sign in</button>
          <p className="mt-4 text-center text-xs text-lt-gray">Each person has their own code. Don&rsquo;t share it.</p>
        </div>
        <style>{INPUT_CSS}</style>
      </div>
    );
  }

  const filtered = leads.filter((l) =>
    (filterSource === "All" || l.source === filterSource) &&
    (l.name.toLowerCase().includes(search.toLowerCase()) || l.phone.includes(search))
  );

  return (
    <div className="min-h-screen bg-lt-mist pb-20">
      <header className="sticky top-0 z-40 border-b border-lt-line bg-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-lt-blue text-white"><LayoutDashboard size={18} /></div>
            <span className="font-display text-lg font-extrabold text-lt-ink">Lead Desk</span>
          </div>
          <div className="flex items-center gap-3">
            <button onClick={loadLeads} className="rounded-lg p-1.5 text-lt-gray hover:text-lt-ink" title="Refresh"><RefreshCw size={17} /></button>
            <span className="text-sm font-medium text-lt-gray">Hi, {me}{isLeader ? " \u2605" : ""}</span>
            <button onClick={() => { setMe(""); setAuthed(false); }} className="rounded-lg p-1.5 text-lt-gray hover:text-lt-ink"><LogOut size={18} /></button>
          </div>
        </div>
        <div className="mx-auto flex max-w-5xl gap-1 px-4">
          <TabBtn active={tab === "leads"} onClick={() => setTab("leads")} icon={<Users size={16} />} label="Leads" />
          <TabBtn active={tab === "board"} onClick={() => setTab("board")} icon={<TrendingUp size={16} />} label="Scoreboard" />
          {isLeader ? <TabBtn active={tab === "log"} onClick={() => setTab("log")} icon={<History size={16} />} label="Activity Log" /> : null}
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-5">
        {loading ? <p className="text-center text-sm text-lt-gray">Loading...</p> : null}

        {tab === "leads" ? (
          <>
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
              <div className="relative flex-1">
                <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-lt-gray" />
                <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name or phone" className="lt-input pl-9" />
              </div>
              <select value={filterSource} onChange={(e) => setFilterSource(e.target.value)} className="lt-input sm:w-48">
                <option>All</option>{SOURCES.map((s) => <option key={s}>{s}</option>)}
              </select>
              <button onClick={() => setShowAdd(true)} className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-lt-blue px-4 py-2.5 text-sm font-semibold text-white hover:bg-lt-blue-dark"><Plus size={16} /> Add lead</button>
            </div>
            <p className="mt-3 text-xs text-lt-gray">{filtered.length} lead{filtered.length !== 1 ? "s" : ""} shown</p>

            <div className="mt-3 space-y-3">
              {filtered.map((l) => {
                const stale = l.status !== "Enrolled" && l.status !== "Not interested" && daysSince(l.updated_at) >= STALE_DAYS;
                const canDelete = isLeader || l.handler === me;
                return (
                  <div key={l.id} className={"rounded-2xl bg-white p-4 ring-1 " + (stale ? "ring-lt-red/40" : "ring-lt-line")}>
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="font-display font-bold text-lt-ink">{l.name}</div>
                        <a href={`https://wa.me/${l.phone.replace(/[^0-9]/g, "")}`} target="_blank" rel="noopener noreferrer" className="mt-0.5 inline-flex items-center gap-1 text-sm text-lt-blue"><Phone size={13} /> {l.phone}</a>
                      </div>
                      <span className={"shrink-0 rounded-full px-2.5 py-1 text-xs font-semibold " + (STATUS_STYLE[l.status] || "bg-lt-mist text-lt-gray")}>{l.status}</span>
                    </div>
                    {stale ? <div className="mt-2 inline-flex items-center gap-1 rounded-md bg-lt-red-soft px-2 py-1 text-xs font-semibold text-lt-red"><AlertTriangle size={12} /> No contact in {Math.floor(daysSince(l.updated_at))} days</div> : null}
                    <div className="mt-3 flex flex-wrap gap-2 text-xs">
                      <span className="rounded-md bg-lt-mist px-2 py-1 font-medium text-lt-gray">{l.source}</span>
                      <span className="rounded-md bg-lt-mist px-2 py-1 font-medium text-lt-gray"><Clock size={11} className="mr-1 inline" />{l.session}</span>
                      <span className="rounded-md bg-lt-mist px-2 py-1 font-medium text-lt-gray">{l.availability}</span>
                      <span className="rounded-md bg-lt-mist px-2 py-1 font-medium text-lt-gray">@ {l.handler}</span>
                      <span className="rounded-md bg-lt-mist px-2 py-1 font-medium text-lt-gray">upd {fmt(l.updated_at)}</span>
                    </div>
                    {l.notes ? <p className="mt-2 text-sm text-lt-gray">{l.notes}</p> : null}
                    <div className="mt-3 flex flex-wrap items-center gap-1.5">
                      {STATUSES.map((s) => (
                        <button key={s} onClick={() => updateStatus(l, s)} className={"rounded-lg px-2.5 py-1 text-xs font-semibold transition-all " + (l.status === s ? "bg-lt-ink text-white" : "bg-lt-mist text-lt-gray hover:bg-lt-line")}>{s}</button>
                      ))}
                      {canDelete ? <button onClick={() => setDelTarget(l)} className="ml-auto rounded-lg p-1.5 text-lt-gray hover:bg-lt-red-soft hover:text-lt-red"><Trash2 size={15} /></button> : null}
                    </div>
                  </div>
                );
              })}
              {!loading && filtered.length === 0 ? <div className="rounded-2xl bg-white p-8 text-center text-sm text-lt-gray ring-1 ring-lt-line">No leads yet. Tap &ldquo;Add lead&rdquo; to start.</div> : null}
            </div>
          </>
        ) : tab === "board" ? (
          <Scoreboard leads={leads} isLeader={isLeader} me={me} />
        ) : (
          <ActivityLog activity={activity} />
        )}
      </main>

      {showAdd ? <AddLeadModal me={me} onAdd={addLead} findDuplicate={findDuplicate} onClose={() => setShowAdd(false)} /> : null}
      {delTarget ? <DeleteModal lead={delTarget} onConfirm={confirmDelete} onClose={() => setDelTarget(null)} /> : null}

      <style>{INPUT_CSS}</style>
    </div>
  );
}

function TabBtn({ active, onClick, icon, label }: { active: boolean; onClick: () => void; icon: React.ReactNode; label: string }) {
  return <button onClick={onClick} className={"flex items-center gap-1.5 border-b-2 px-3 py-2.5 text-sm font-semibold transition-all " + (active ? "border-lt-blue text-lt-blue" : "border-transparent text-lt-gray")}>{icon} {label}</button>;
}

function Scoreboard({ leads, isLeader, me }: { leads: Lead[]; isLeader: boolean; me: string }) {
  const total = leads.length;
  const enrolled = leads.filter((l) => l.status === "Enrolled").length;
  const contacted = leads.filter((l) => l.status !== "New").length;

  // Pipeline counts
  const pipeline = useMemo(() => PIPELINE.map((stage) => ({ stage, count: leads.filter((l) => l.status === stage).length })), [leads]);
  const pipelineMax = Math.max(1, ...pipeline.map((p) => p.count));

  // Source ROI
  const sourceROI = useMemo(() => SOURCES.map((s) => {
    const ls = leads.filter((l) => l.source === s);
    const enr = ls.filter((l) => l.status === "Enrolled").length;
    return { source: s, total: ls.length, enrolled: enr, conv: ls.length ? Math.round((enr / ls.length) * 100) : 0 };
  }).sort((a, b) => b.conv - a.conv), [leads]);

  // Team performance
  const perf = useMemo(() => {
    const m: Record<string, { total: number; contacted: number; enrolled: number; stale: number }> = {};
    leads.forEach((l) => {
      if (!m[l.handler]) m[l.handler] = { total: 0, contacted: 0, enrolled: 0, stale: 0 };
      m[l.handler].total++;
      if (l.status !== "New") m[l.handler].contacted++;
      if (l.status === "Enrolled") m[l.handler].enrolled++;
      if (l.status !== "Enrolled" && l.status !== "Not interested" && daysSince(l.updated_at) >= STALE_DAYS) m[l.handler].stale++;
    });
    return Object.entries(m).map(([name, d]) => ({ name, ...d, conv: d.total ? Math.round((d.enrolled / d.total) * 100) : 0 })).sort((a, b) => b.enrolled - a.enrolled);
  }, [leads]);

  const rows = isLeader ? perf : perf.filter((r) => r.name === me);
  const STAGE_COLOR: Record<string, string> = { "New": "#64748b", "Contacted": "#d97706", "Responding": "#2563eb", "Enrolled": "#16a34a" };

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-3">
        <Stat label="Total leads" value={total} color="text-lt-ink" />
        <Stat label="Contacted" value={`${contacted} (${total ? Math.round((contacted / total) * 100) : 0}%)`} color="text-lt-amber" />
        <Stat label="Enrolled" value={`${enrolled} (${total ? Math.round((enrolled / total) * 100) : 0}%)`} color="text-lt-green" />
      </div>

      {/* VISUAL PIPELINE */}
      <div className="rounded-2xl bg-white p-5 ring-1 ring-lt-line">
        <h3 className="mb-4 text-xs font-bold uppercase tracking-widest text-lt-gray">Pipeline &mdash; where leads stand</h3>
        <div className="grid grid-cols-4 gap-3">
          {pipeline.map((p) => (
            <div key={p.stage} className="flex flex-col items-center">
              <div className="flex h-28 w-full items-end justify-center rounded-xl bg-lt-mist p-2">
                <div className="w-full rounded-lg transition-all" style={{ height: `${Math.max(8, (p.count / pipelineMax) * 100)}%`, background: STAGE_COLOR[p.stage], minHeight: 8 }} />
              </div>
              <div className="mt-2 font-display text-xl font-extrabold text-lt-ink">{p.count}</div>
              <div className="text-center text-[0.7rem] font-medium text-lt-gray">{p.stage}</div>
            </div>
          ))}
        </div>
      </div>

      {/* SOURCE ROI */}
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-lt-line">
        <div className="flex items-center justify-between border-b border-lt-line px-5 py-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-lt-gray">Source ROI &mdash; which channel enrolls</h3>
          <span className="text-xs text-lt-gray">ranked by conversion</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-lt-mist text-left text-xs font-semibold uppercase tracking-wider text-lt-gray">
                <th className="px-4 py-3">Source</th>
                <th className="px-3 py-3 text-center">Leads</th>
                <th className="px-3 py-3 text-center">Enrolled</th>
                <th className="px-3 py-3 text-center">Conv. %</th>
              </tr>
            </thead>
            <tbody>
              {sourceROI.map((s, i) => (
                <tr key={s.source} className="border-t border-lt-line">
                  <td className="px-4 py-3 font-semibold text-lt-ink">{i === 0 && s.enrolled > 0 ? "\ud83d\udd25 " : ""}{s.source}</td>
                  <td className="px-3 py-3 text-center text-lt-ink">{s.total}</td>
                  <td className="px-3 py-3 text-center font-bold text-lt-green">{s.enrolled}</td>
                  <td className="px-3 py-3 text-center"><span className={"rounded-md px-2 py-0.5 text-xs font-bold " + (s.conv >= 20 ? "bg-lt-green-soft text-lt-green" : s.conv >= 10 ? "bg-lt-amber-soft text-lt-amber" : "bg-lt-mist text-lt-gray")}>{s.conv}%</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* TEAM PERFORMANCE */}
      <div className="overflow-hidden rounded-2xl bg-white ring-1 ring-lt-line">
        <div className="flex items-center justify-between border-b border-lt-line px-5 py-4">
          <h3 className="text-xs font-bold uppercase tracking-widest text-lt-gray">{isLeader ? "Team Performance" : "My Performance"}</h3>
          <span className="text-xs text-lt-gray">ranked by enrolled</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-lt-mist text-left text-xs font-semibold uppercase tracking-wider text-lt-gray">
                <th className="px-4 py-3">{isLeader ? "Member" : "You"}</th>
                <th className="px-3 py-3 text-center">Leads</th>
                <th className="px-3 py-3 text-center">Contacted</th>
                <th className="px-3 py-3 text-center">Enrolled</th>
                <th className="px-3 py-3 text-center">Conv. %</th>
                <th className="px-3 py-3 text-center">Neglected</th>
              </tr>
            </thead>
            <tbody>
              {rows.length ? rows.map((r, i) => (
                <tr key={r.name} className="border-t border-lt-line">
                  <td className="px-4 py-3 font-semibold text-lt-ink">{isLeader && i === 0 ? "\ud83c\udfc6 " : ""}{r.name}</td>
                  <td className="px-3 py-3 text-center text-lt-ink">{r.total}</td>
                  <td className="px-3 py-3 text-center text-lt-amber">{r.contacted}</td>
                  <td className="px-3 py-3 text-center font-bold text-lt-green">{r.enrolled}</td>
                  <td className="px-3 py-3 text-center"><span className={"rounded-md px-2 py-0.5 text-xs font-bold " + (r.conv >= 20 ? "bg-lt-green-soft text-lt-green" : r.conv >= 10 ? "bg-lt-amber-soft text-lt-amber" : "bg-lt-mist text-lt-gray")}>{r.conv}%</span></td>
                  <td className="px-3 py-3 text-center">{r.stale > 0 ? <span className="rounded-md bg-lt-red-soft px-2 py-0.5 text-xs font-bold text-lt-red">{r.stale}</span> : <span className="text-lt-gray">0</span>}</td>
                </tr>
              )) : <tr><td colSpan={6} className="px-4 py-6 text-center text-lt-gray">No data yet.</td></tr>}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

function Stat({ label, value, color }: { label: string; value: string | number; color: string }) {
  return <div className="rounded-2xl bg-white p-4 ring-1 ring-lt-line"><div className={"font-display text-2xl font-extrabold " + color}>{value}</div><div className="mt-1 text-xs font-medium text-lt-gray">{label}</div></div>;
}

function ActivityLog({ activity }: { activity: Activity[] }) {
  return (
    <div className="rounded-2xl bg-white p-5 ring-1 ring-lt-line">
      <h3 className="mb-4 text-xs font-bold uppercase tracking-widest text-lt-gray">Activity Log &mdash; who did what</h3>
      <div className="space-y-3">
        {activity.length ? activity.map((a) => (
          <div key={a.id} className="flex items-start justify-between gap-3 border-b border-lt-line pb-3 text-sm last:border-0">
            <div><span className="font-semibold text-lt-ink">{a.done_by}</span> <span className="text-lt-gray">{a.action.toLowerCase()}</span> <span className="font-medium text-lt-ink">{a.lead_name}</span><div className="text-xs text-lt-gray">{a.detail}</div></div>
            <span className="shrink-0 text-xs text-lt-gray">{new Date(a.created_at).toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}</span>
          </div>
        )) : <p className="text-sm text-lt-gray">No activity yet.</p>}
      </div>
    </div>
  );
}

function AddLeadModal({ me, onAdd, findDuplicate, onClose }: { me: string; onAdd: (l: { name: string; phone: string; source: string; session: string; availability: string; handler: string; notes: string }) => void; findDuplicate: (phone: string) => Lead | null; onClose: () => void }) {
  const [name, setName] = useState(""); const [phone, setPhone] = useState("");
  const [source, setSource] = useState(SOURCES[0]); const [session, setSession] = useState(SESSIONS[0]);
  const [availability, setAvailability] = useState("Online"); const [handler, setHandler] = useState(me); const [notes, setNotes] = useState("");
  const dupe = phone ? findDuplicate(phone) : null;
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-5" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-display text-lg font-bold text-lt-ink">Add a lead</h3>
        <div className="mt-4 space-y-3">
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Full name" className="lt-input" />
          <input value={phone} onChange={(e) => setPhone(e.target.value)} placeholder="WhatsApp number" className="lt-input" />
          {dupe ? <div className="rounded-xl bg-lt-red-soft p-3 text-sm"><p className="font-semibold text-lt-red">&#9888;&#65039; Already in the system</p><p className="mt-1 text-lt-ink/70"><b>{dupe.name}</b> &middot; with <b>{dupe.handler}</b> &middot; <b>{dupe.status}</b></p><p className="mt-1 text-xs text-lt-gray">It&rsquo;s already being handled.</p></div> : null}
          <div className="grid grid-cols-2 gap-3">
            <select value={source} onChange={(e) => setSource(e.target.value)} className="lt-input">{SOURCES.map((s) => <option key={s}>{s}</option>)}</select>
            <select value={session} onChange={(e) => setSession(e.target.value)} className="lt-input">{SESSIONS.map((s) => <option key={s}>{s}</option>)}</select>
            <select value={availability} onChange={(e) => setAvailability(e.target.value)} className="lt-input"><option>Online</option><option>Offline</option><option>Physical</option></select>
            <select value={handler} onChange={(e) => setHandler(e.target.value)} className="lt-input">{TEAM.map((t) => <option key={t}>{t}</option>)}</select>
          </div>
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Notes (optional)" rows={2} className="lt-input" />
        </div>
        <div className="mt-5 flex gap-3">
          <button onClick={onClose} className="flex-1 rounded-xl bg-lt-mist px-5 py-3 text-sm font-semibold text-lt-gray">Cancel</button>
          <button disabled={!!dupe || !name || !phone} onClick={() => name && phone && !dupe && onAdd({ name, phone, source, session, availability, handler, notes })} className={"flex-1 rounded-xl px-5 py-3 text-sm font-semibold text-white " + (dupe || !name || !phone ? "bg-lt-gray/40 cursor-not-allowed" : "bg-lt-blue hover:bg-lt-blue-dark")}>{dupe ? "Already exists" : "Add lead"}</button>
        </div>
        <style>{INPUT_CSS}</style>
      </div>
    </div>
  );
}

function DeleteModal({ lead, onConfirm, onClose }: { lead: Lead; onConfirm: (reason: string) => void; onClose: () => void }) {
  const [reason, setReason] = useState("");
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center sm:p-5" onClick={onClose}>
      <div className="w-full max-w-md rounded-t-3xl bg-white p-6 sm:rounded-3xl" onClick={(e) => e.stopPropagation()}>
        <h3 className="font-display text-lg font-bold text-lt-ink">Delete {lead.name}?</h3>
        <p className="mt-1 text-sm text-lt-gray">This is logged and archived &mdash; the head can always see it. A reason is required.</p>
        <textarea value={reason} onChange={(e) => setReason(e.target.value)} placeholder="Why are you deleting this lead? (e.g. wrong number, duplicate entry)" rows={3} className="lt-input mt-4" />
        <div className="mt-5 flex gap-3">
          <button onClick={onClose} className="flex-1 rounded-xl bg-lt-mist px-5 py-3 text-sm font-semibold text-lt-gray">Cancel</button>
          <button disabled={reason.trim().length < 3} onClick={() => onConfirm(reason.trim())} className={"flex-1 rounded-xl px-5 py-3 text-sm font-semibold text-white " + (reason.trim().length < 3 ? "bg-lt-gray/40 cursor-not-allowed" : "bg-lt-red hover:opacity-90")}>Delete</button>
        </div>
        <style>{INPUT_CSS}</style>
      </div>
    </div>
  );
}
"use client";
import { FormEvent, useEffect, useState } from "react";
import { Search, Check, Trash2, AlertTriangle, Database, ArrowRight } from "lucide-react";
import { rpc, formatDateTime, copyText, SUPABASE_URL, SUPABASE_KEY, Candidato, listCandidatos } from "./shared";
import { Users } from "./Users";
import { Candidatos } from "./Candidatos";
import { Bloques } from "./Bloques";
import { BulkRoles } from "./BulkRoles";
import { BulkUbicaciones } from "./BulkUbicaciones";
import { Apariencia } from "./Apariencia";
import { ScrollTopButton } from "./ScrollTopButton";
import { useRealtime } from "./realtime";

type WhatsappRecipient = { id: number; name: string; phone: string; notify_reminder: boolean; notify_digest: boolean };

type LogRow = {
  id: number;
  occurred_at: string;
  source: "internal" | "external";
  module: string;
  action: string;
  actor_label: string | null;
  details: Record<string, unknown> | null;
};

type Claim = {
  id: string;
  status: string;
  voter_dni: string;
  voter_nombre: string;
  actor_dni: string;
  actor_nombre: string;
  owner_nombre: string | null;
  owner_internal_email: string | null;
};

const EXTERNAL_LINKS = [
  { path: "/comicios", label: "Comicios", desc: "Portal único externo: dirigentes, movilizadores, choferes, fiscales y candidatos. Cada persona entra con su DNI y su código único, y ve solo lo que su rol habilita." },
];

function LinksSection() {
  const [origin, setOrigin] = useState("");
  const [copied, setCopied] = useState<string | null>(null);

  useEffect(() => {
    setOrigin(window.location.origin);
  }, []);

  async function copy(url: string) {
    const ok = await copyText(url);
    setCopied(ok ? url : null);
    if (!ok) window.prompt("Copiá el enlace manualmente:", url);
    else setTimeout(() => setCopied(null), 2000);
  }

  return (
    <div className="results">
      {EXTERNAL_LINKS.map((link) => {
        const url = origin ? `${origin}${link.path}` : link.path;
        return (
          <div key={link.path} className="link-row">
            <div>
              <b>{link.label}</b>
              <p>{link.desc}</p>
              <code>{url}</code>
            </div>
            <button className="ext-btn secondary" onClick={() => copy(url)} disabled={!origin}>
              {copied === url ? (
                <span style={{ display: "inline-flex", alignItems: "center", gap: 5 }}>
                  <Check size={13} strokeWidth={3} /> COPIADO
                </span>
              ) : (
                "COPIAR"
              )}
            </button>
          </div>
        );
      })}
      <p className="ext-note">Compartí cada enlace con el grupo correspondiente. El acceso lo da igual el DNI + código único que se genera desde la ficha del votante en Padrón.</p>
    </div>
  );
}

type SupabaseHealthState = "pending" | "checking" | "ok" | "warning" | "error";
const SUPABASE_HEALTH_KEY = "et_supabase_last_check";

function SupabaseConnectionSection({ token }: { token: string }) {
  const [state, setState] = useState<SupabaseHealthState>("pending");
  const [lastCheck, setLastCheck] = useState<string | null>(null);
  const [message, setMessage] = useState("Todavía no se realizó una verificación desde este dispositivo.");

  useEffect(() => {
    const saved = localStorage.getItem(SUPABASE_HEALTH_KEY);
    if (!saved) return;
    const savedAt = new Date(saved);
    if (Number.isNaN(savedAt.getTime())) return;
    setLastCheck(saved);
    const ageDays = (Date.now() - savedAt.getTime()) / 86_400_000;
    if (ageDays >= 4) {
      setState("warning");
      setMessage("Hace más de 4 días que no verificás la conexión. Presioná el botón para mantener actividad.");
    } else {
      setState("ok");
      setMessage("La última verificación fue correcta.");
    }
  }, []);

  async function verifyConnection() {
    setState("checking");
    setMessage("Consultando Supabase…");
    try {
      // Es una lectura mínima autenticada. No modifica datos y confirma que la
      // app puede alcanzar la API y ejecutar una consulta real a la base.
      const response = await fetch(`${SUPABASE_URL}/rest/v1/app_settings?select=key&limit=1`, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      });
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      const now = new Date().toISOString();
      localStorage.setItem(SUPABASE_HEALTH_KEY, now);
      setLastCheck(now);
      setState("ok");
      setMessage("Conexión confirmada. Supabase respondió correctamente.");
    } catch {
      setState("error");
      setMessage("No se pudo confirmar la conexión. Si persiste, revisá el proyecto de Supabase.");
    }
  }

  const statusLabel: Record<SupabaseHealthState, string> = {
    pending: "PENDIENTE DE VERIFICACIÓN",
    checking: "VERIFICANDO CONEXIÓN",
    ok: "SUPABASE ACTIVO",
    warning: "VERIFICACIÓN RECOMENDADA",
    error: "NO SE PUDO CONECTAR",
  };

  return (
    <section className="supabase-health-card" aria-labelledby="supabase-health-title">
      <div className="supabase-health-head">
        <div className={`supabase-health-icon ${state}`} aria-hidden>
          <Database size={22} strokeWidth={2.4} />
        </div>
        <div>
          <p className="eyebrow">MANTENIMIENTO PREVENTIVO</p>
          <h2 id="supabase-health-title">Conexión con Supabase</h2>
        </div>
        <span className={`supabase-health-badge ${state}`} role="status" aria-live="polite" aria-atomic="true">
          <i />{statusLabel[state]}
        </span>
      </div>

      <p className="supabase-health-copy">Presioná este botón una o dos veces por semana mientras usás el plan gratuito. Hace una consulta mínima y segura a la base, sin cambiar ningún dato.</p>
      <button className="ext-btn supabase-health-button" onClick={verifyConnection} disabled={state === "checking"}>
        {state === "checking" ? "VERIFICANDO…" : "VERIFICAR CONEXIÓN"}
      </button>
      <div className={`supabase-health-detail ${state}`} aria-live="polite">
        {state === "ok" ? <Check size={16} strokeWidth={3} aria-hidden /> : <AlertTriangle size={16} strokeWidth={2.5} aria-hidden />}
        <span>{message}</span>
      </div>
      <p className="supabase-health-time">{lastCheck ? `Última verificación: ${formatDateTime(lastCheck)}` : "Todavía no hay una verificación registrada en este dispositivo."}</p>
    </section>
  );
}

function AlertsSection({ token }: { token: string }) {
  const [claims, setClaims] = useState<Claim[]>([]);
  const [loading, setLoading] = useState(true);
  const [showResolved, setShowResolved] = useState(false);
  const [resolvingId, setResolvingId] = useState<string | null>(null);

  async function load(includeResolved: boolean) {
    setLoading(true);
    try {
      setClaims(await rpc(token, "list_voter_claims", { p_include_resolved: includeResolved }));
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load(showResolved);
  }, [token, showResolved]);

  useRealtime(["internal_notifications"], token, () => load(showResolved));

  async function resolveAssign(id: string, assignTo: "owner" | "actor") {
    setResolvingId(id);
    await rpc(token, "resolve_voter_claim_assign", { p_id: id, p_assign_to: assignTo }).catch(() => {});
    setResolvingId(null);
    load(showResolved);
  }

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14, flexWrap: "wrap", gap: 10 }}>
        <label className="module-checks" style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <input type="checkbox" checked={showResolved} onChange={(e) => setShowResolved(e.target.checked)} style={{ width: "auto" }} />
          <span>Mostrar también resueltos</span>
        </label>
        <button className="ext-btn secondary" onClick={() => load(showResolved)} disabled={loading}>
          {loading ? "…" : "ACTUALIZAR"}
        </button>
      </div>
      {loading && <p className="empty">Cargando…</p>}
      {!loading && !claims.length && <p className="empty">No hay reclamos {showResolved ? "" : "pendientes"}.</p>}
      <div className="log-list">
        {claims.map((c) => (
          <div key={c.id} className="log-row" style={{ alignItems: "flex-start" }}>
            <span className={`badge ${c.status === "unread" ? "danger" : "ok"}`}>{c.status === "unread" ? "Pendiente" : "Resuelto"}</span>
            <div>
              <b>
                {c.actor_nombre} (DNI {c.actor_dni}) reclama a {c.voter_nombre} (DNI {c.voter_dni})
              </b>
              <p>Cargado por {c.owner_nombre || c.owner_internal_email || "un interno"}</p>
              {c.status === "unread" && (
                <div style={{ display: "flex", gap: 8, marginTop: 8, flexWrap: "wrap" }}>
                  <button
                    className="ext-btn secondary"
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                    disabled={resolvingId === c.id}
                    onClick={() => resolveAssign(c.id, "owner")}
                  >
                    <ArrowRight size={13} strokeWidth={2.5} />
                    QUEDA PARA {c.owner_nombre || c.owner_internal_email || "QUIEN LO CARGÓ"}
                  </button>
                  <button
                    className="ext-btn secondary"
                    style={{ display: "inline-flex", alignItems: "center", gap: 6 }}
                    disabled={resolvingId === c.id}
                    onClick={() => resolveAssign(c.id, "actor")}
                  >
                    <ArrowRight size={13} strokeWidth={2.5} />
                    QUEDA PARA {c.actor_nombre}
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function LogsSection({ token }: { token: string }) {
  const [rows, setRows] = useState<LogRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState("");

  function load() {
    setLoading(true);
    rpc(token, "list_activity_log", { p_limit: 200 })
      .then(setRows)
      .finally(() => setLoading(false));
  }

  useEffect(() => {
    load();
  }, [token]);

  useRealtime(["activity_log"], token, load);

  const filtered = rows.filter((r) => {
    const q = filter.trim().toLowerCase();
    if (!q) return true;
    return r.module.includes(q) || r.action.includes(q) || (r.actor_label ?? "").toLowerCase().includes(q);
  });

  return (
    <>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <label className="users-search" style={{ flex: 1, marginBottom: 0 }}>
          <Search size={16} strokeWidth={2} />
          <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="Filtrar por módulo, acción o usuario" />
        </label>
        <button className="ext-btn secondary" onClick={load} disabled={loading}>
          {loading ? "…" : "ACTUALIZAR"}
        </button>
      </div>
      {loading && <p className="empty">Cargando…</p>}
      {!loading && !filtered.length && <p className="empty">Sin registros.</p>}
      <div className="log-list">
        {filtered.map((r) => (
          <div key={r.id} className="log-row">
            <span className={`badge ${r.source === "internal" ? "ok" : "neutral"}`}>{r.source === "internal" ? "Interno" : "Externo"}</span>
            <div>
              <b>
                {r.module} · {r.action}
              </b>
              <p>
                {r.actor_label || "—"} · {formatDateTime(r.occurred_at)}
              </p>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

type WhatsappStats = { today: number; this_month: number; total: number };

function RemindersSection({ token }: { token: string }) {
  const [rows, setRows] = useState<WhatsappRecipient[]>([]);
  const [loading, setLoading] = useState(true);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notifyReminder, setNotifyReminder] = useState(true);
  const [notifyDigest, setNotifyDigest] = useState(true);
  const [testPhone, setTestPhone] = useState("");
  const [testMsg, setTestMsg] = useState("");
  const [testing, setTesting] = useState(false);
  const [stats, setStats] = useState<WhatsappStats | null>(null);

  async function load() {
    setLoading(true);
    try {
      const res = await fetch(`${SUPABASE_URL}/rest/v1/whatsapp_recipients?select=*&order=created_at.desc`, {
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
      });
      setRows(await res.json());
    } finally {
      setLoading(false);
    }
  }

  async function loadStats() {
    try {
      setStats(await rpc(token, "whatsapp_send_stats"));
    } catch {
      setStats(null);
    }
  }

  useEffect(() => {
    load();
    loadStats();
  }, [token]);

  useRealtime(["whatsapp_recipients"], token, load);

  async function addRecipient(e: FormEvent) {
    e.preventDefault();
    const cleanPhone = phone.replace(/[^0-9]/g, "");
    if (!name.trim() || cleanPhone.length < 8) return;
    await fetch(`${SUPABASE_URL}/rest/v1/whatsapp_recipients`, {
      method: "POST",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ name: name.trim(), phone: cleanPhone, notify_reminder: notifyReminder, notify_digest: notifyDigest }),
    });
    setName(""); setPhone(""); setNotifyReminder(true); setNotifyDigest(true);
    load();
  }

  async function togglePref(r: WhatsappRecipient, field: "notify_reminder" | "notify_digest") {
    await fetch(`${SUPABASE_URL}/rest/v1/whatsapp_recipients?id=eq.${r.id}`, {
      method: "PATCH",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ [field]: !r[field] }),
    });
    load();
  }

  async function remove(r: WhatsappRecipient) {
    if (!window.confirm(`¿Quitar a ${r.name} de los recordatorios?`)) return;
    await fetch(`${SUPABASE_URL}/rest/v1/whatsapp_recipients?id=eq.${r.id}`, {
      method: "DELETE",
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` },
    });
    load();
  }

  async function sendTest() {
    const cleanPhone = testPhone.replace(/[^0-9]/g, "");
    if (cleanPhone.length < 8) return;
    setTesting(true);
    setTestMsg("");
    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/agenda-whatsapp`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ action: "test", phone: cleanPhone }),
      });
      const data = await res.json();
      setTestMsg(res.ok && data.ok ? "Mensaje de prueba enviado correctamente." : `Error: ${JSON.stringify(data.json || data.error || data)}`);
      loadStats();
    } catch (err) {
      setTestMsg(err instanceof Error ? err.message : "No se pudo enviar la prueba.");
    } finally {
      setTesting(false);
    }
  }

  return (
    <div>
      {stats && (
        <div className="stats-grid" style={{ marginBottom: 14 }}>
          <div className="stat-card">
            <span className="stat-seal"><b>{stats.today}</b></span>
            <p>ENVIADOS HOY</p>
          </div>
          <div className="stat-card">
            <span className="stat-seal"><b>{stats.this_month}</b></span>
            <p>ESTE MES</p>
          </div>
          <div className="stat-card">
            <span className="stat-seal"><b>{stats.total}</b></span>
            <p>TOTAL HISTÓRICO</p>
          </div>
        </div>
      )}
      <p className="ext-note" style={{ marginTop: 0 }}>
        Estos números reciben por WhatsApp el recordatorio de cada evento (2hs antes) y el resumen de la agenda del día (7am), si hay eventos cargados. Usá el formato con código de país, sin espacios ni "+" (ej: 5493811234567). Cada mensaje de WhatsApp fuera del free tier de Meta tiene un costo — el contador de arriba te sirve para estimarlo.
      </p>
      <form className="search-card" onSubmit={addRecipient} style={{ display: "flex", flexDirection: "column", gap: 10, marginBottom: 16 }}>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input placeholder="Nombre" value={name} onChange={(e) => setName(e.target.value)} style={{ flex: 1, minWidth: 140 }} />
          <input placeholder="Teléfono (ej: 5493811234567)" value={phone} onChange={(e) => setPhone(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
        </div>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 16 }}>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={notifyReminder && notifyDigest} onChange={(e) => { setNotifyReminder(e.target.checked); setNotifyDigest(e.target.checked); }} />
            <span>Todo</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={notifyDigest} onChange={(e) => setNotifyDigest(e.target.checked)} />
            <span>Resumen 7am</span>
          </label>
          <label style={{ display: "flex", alignItems: "center", gap: 6 }}>
            <input type="checkbox" style={{ width: "auto" }} checked={notifyReminder} onChange={(e) => setNotifyReminder(e.target.checked)} />
            <span>Recordatorio 2hs antes</span>
          </label>
        </div>
        <button className="ext-btn full">AGREGAR</button>
      </form>
      {loading && <p className="empty">Cargando…</p>}
      {!loading && !rows.length && <p className="empty">No hay números cargados todavía.</p>}
      {!loading && rows.length > 0 && (
        <p className="ext-hint" style={{ margin: "0 0 10px" }}>
          <b>{rows.length}</b> número{rows.length === 1 ? "" : "s"} cargado{rows.length === 1 ? "" : "s"} ·{" "}
          {rows.filter((r) => r.notify_reminder).length} recibe{rows.filter((r) => r.notify_reminder).length === 1 ? "" : "n"} recordatorio 2hs antes ·{" "}
          {rows.filter((r) => r.notify_digest).length} recibe{rows.filter((r) => r.notify_digest).length === 1 ? "" : "n"} resumen 7am
        </p>
      )}
      <div className="results" style={{ marginBottom: 20 }}>
        {rows.map((r) => (
          <div key={r.id} className="voter-row" style={{ cursor: "default", flexWrap: "wrap" }}>
            <span className="avatar">{r.name.slice(0, 1).toUpperCase()}</span>
            <div style={{ flex: 1, minWidth: 140 }}>
              <b>{r.name}</b>
              <p>{r.phone}</p>
            </div>
            <div style={{ display: "flex", flexWrap: "wrap", gap: 12, marginRight: 8 }} onClick={(e) => e.stopPropagation()}>
              <label style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <input type="checkbox" style={{ width: "auto" }} checked={r.notify_digest} onChange={() => togglePref(r, "notify_digest")} />
                <span style={{ fontSize: 11, color: "var(--muted)" }}>7am</span>
              </label>
              <label style={{ display: "flex", alignItems: "center", gap: 5 }}>
                <input type="checkbox" style={{ width: "auto" }} checked={r.notify_reminder} onChange={() => togglePref(r, "notify_reminder")} />
                <span style={{ fontSize: 11, color: "var(--muted)" }}>2hs antes</span>
              </label>
            </div>
            <button className="ext-btn secondary" onClick={() => remove(r)} style={{ padding: "8px 10px" }}>
              <Trash2 size={14} strokeWidth={2} />
            </button>
          </div>
        ))}
      </div>
      <div className="search-card">
        <b style={{ display: "block", marginBottom: 8 }}>Probar el envío</b>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input placeholder="Tu número de WhatsApp" value={testPhone} onChange={(e) => setTestPhone(e.target.value)} style={{ flex: 1, minWidth: 160 }} />
          <button className="ext-btn secondary" onClick={sendTest} disabled={testing}>
            {testing ? "ENVIANDO…" : "ENVIAR PRUEBA"}
          </button>
        </div>
        {testMsg && <p className="ext-note">{testMsg}</p>}
      </div>
    </div>
  );
}

const TEST_DATA_TABLES = [
  "external_sessions",
  "external_credentials",
  "mobilizer_voter_links",
  "internal_notifications",
  "audit_log",
  "fiscal_attendance",
  "fiscal_turnout_reports",
  "fiscal_closures",
  "voter_transport_status",
  "map_points",
  "person_roles",
  "voter_profiles",
  "activity_log",
];

type UsageStats = {
  db_size_bytes: number;
  padron_rows: number;
  voter_profiles_rows: number;
  person_roles_rows: number;
  external_sessions_active: number;
  activity_last_24h: number;
  activity_last_7d: number;
  top_tables: { table_name: string; size_bytes: number }[];
};

function humanBytes(n: number) {
  if (n < 1024) return `${n} B`;
  const units = ["KB", "MB", "GB", "TB"];
  let v = n / 1024;
  let i = 0;
  while (v >= 1024 && i < units.length - 1) { v /= 1024; i++; }
  return `${v.toFixed(1)} ${units[i]}`;
}

function SeguridadSection({ token }: { token: string }) {
  const [confirmText, setConfirmText] = useState("");
  const [resetting, setResetting] = useState(false);
  const [resetMsg, setResetMsg] = useState("");
  const [stats, setStats] = useState<UsageStats | null>(null);
  const [statsLoading, setStatsLoading] = useState(true);

  const [candidatos, setCandidatos] = useState<Candidato[]>([]);
  const [candidateId, setCandidateId] = useState("");
  const [candidateConfirmText, setCandidateConfirmText] = useState("");
  const [resettingCandidate, setResettingCandidate] = useState(false);
  const [candidateResetMsg, setCandidateResetMsg] = useState("");

  async function loadStats() {
    setStatsLoading(true);
    try {
      setStats(await rpc(token, "system_usage_stats"));
    } finally {
      setStatsLoading(false);
    }
  }

  useEffect(() => {
    loadStats();
    listCandidatos(token, true).then(setCandidatos);
  }, [token]);

  async function resetCandidateData() {
    if (!candidateId || candidateConfirmText.trim().toUpperCase() !== "BORRAR") return;
    const candidato = candidatos.find((c) => String(c.id) === candidateId);
    if (!window.confirm(`Esto borra los roles, códigos, sesiones y reclamos cargados para "${candidato?.nombre ?? "este candidato"}" (movilizador/chofer/fiscal/votante/dirigente). No se tocan fiscalización, traslados, agenda ni mapa del resto del bloque, ni otros candidatos. ¿Confirmás?`)) return;
    setResettingCandidate(true);
    setCandidateResetMsg("");
    try {
      const result = await rpc(token, "reset_candidate_data", { p_candidate_id: Number(candidateId) });
      await fetch(`${SUPABASE_URL}/rest/v1/activity_log`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ source: "internal", module: "seguridad", action: "reset_candidate_data", details: { candidate_id: Number(candidateId), ...result } }),
      });
      setCandidateResetMsg("Datos del candidato borrados correctamente.");
      setCandidateConfirmText("");
      loadStats();
    } catch (err) {
      setCandidateResetMsg(err instanceof Error ? err.message : "No se pudo completar el borrado.");
    } finally {
      setResettingCandidate(false);
    }
  }

  async function resetTestData() {
    if (confirmText.trim().toUpperCase() !== "BORRAR") return;
    if (!window.confirm("Esto borra definitivamente todos los datos de prueba (roles asignados, sesiones, reclamos, asistencia de fiscales, traslados, logs, etc.). El padrón, la agenda y los usuarios NO se tocan. ¿Confirmás?")) return;
    setResetting(true);
    setResetMsg("");
    const results: Record<string, string> = {};
    try {
      for (const table of TEST_DATA_TABLES) {
        const res = await fetch(`${SUPABASE_URL}/rest/v1/${table}`, {
          method: "DELETE",
          headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, Prefer: "count=exact" },
        });
        const range = res.headers.get("content-range");
        const count = range ? range.split("/")[1] : (res.ok ? "ok" : "error");
        results[table] = res.ok ? count : `error ${res.status}`;
      }
      await fetch(`${SUPABASE_URL}/rest/v1/activity_log`, {
        method: "POST",
        headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({ source: "internal", module: "seguridad", action: "reset_test_data", details: results }),
      });
      setResetMsg("Datos de prueba borrados correctamente.");
      setConfirmText("");
      loadStats();
    } catch (err) {
      setResetMsg(err instanceof Error ? err.message : "No se pudo completar el borrado.");
    } finally {
      setResetting(false);
    }
  }

  return (
    <div>
      <div className="search-card" style={{ marginBottom: 20, borderLeft: "4px solid #e04b3f" }}>
        <b style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <AlertTriangle size={16} strokeWidth={2.5} color="#e04b3f" />
          Borrar datos de prueba
        </b>
        <p className="ext-note" style={{ margin: "0 0 12px" }}>
          Borra todo lo cargado durante pruebas o entrenamientos de comicios: roles asignados (movilizador/chofer/fiscal/votante), códigos y sesiones externas, reclamos, perfiles de votantes, asistencia/reportes/cierres de fiscales, traslados y el historial de acciones.
          <br />
          <b>No se toca</b>: el padrón, la agenda y los usuarios internos.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <input placeholder='Escribí BORRAR para confirmar' value={confirmText} onChange={(e) => setConfirmText(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          <button className="ext-btn warn" onClick={resetTestData} disabled={resetting || confirmText.trim().toUpperCase() !== "BORRAR"}>
            {resetting ? "BORRANDO…" : "BORRAR DATOS DE PRUEBA"}
          </button>
        </div>
        {resetMsg && <p className="ext-note">{resetMsg}</p>}
      </div>

      <div className="search-card" style={{ marginBottom: 20, borderLeft: "4px solid #e04b3f" }}>
        <b style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 8 }}>
          <AlertTriangle size={16} strokeWidth={2.5} color="#e04b3f" />
          Borrar datos de un candidato (reset parcial)
        </b>
        <p className="ext-note" style={{ margin: "0 0 12px" }}>
          Borra solo lo cargado para un candidato puntual: sus roles asignados (movilizador/chofer/fiscal/votante/dirigente), códigos, sesiones externas y reclamos.
          <br />
          <b>No se toca</b>: asistencia/reportes/cierres de fiscales, traslados, agenda ni mapa (son por bloque, no por candidato) — tampoco otros candidatos del mismo bloque.
        </p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          <select value={candidateId} onChange={(e) => setCandidateId(e.target.value)} style={{ flex: "1 1 200px" }}>
            <option value="">Elegí un candidato…</option>
            {candidatos.map((c) => (
              <option key={c.id} value={c.id}>{c.nombre}</option>
            ))}
          </select>
          <input placeholder='Escribí BORRAR para confirmar' value={candidateConfirmText} onChange={(e) => setCandidateConfirmText(e.target.value)} style={{ flex: 1, minWidth: 180 }} />
          <button
            className="ext-btn warn"
            onClick={resetCandidateData}
            disabled={resettingCandidate || !candidateId || candidateConfirmText.trim().toUpperCase() !== "BORRAR"}
          >
            {resettingCandidate ? "BORRANDO…" : "BORRAR DATOS DE ESTE CANDIDATO"}
          </button>
        </div>
        {candidateResetMsg && <p className="ext-note">{candidateResetMsg}</p>}
      </div>

      <div className="search-card">
        <b style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
          <Database size={16} strokeWidth={2.5} />
          Uso de la base de datos
        </b>
        {statsLoading && <p className="empty">Cargando…</p>}
        {stats && (
          <>
            <div className="stats-grid">
              <div className="stat-card">
                <span className="stat-seal"><b>{humanBytes(stats.db_size_bytes)}</b></span>
                <p>TAMAÑO DE LA BASE</p>
              </div>
              <div className="stat-card">
                <span className="stat-seal"><b>{stats.padron_rows.toLocaleString("es-AR")}</b></span>
                <p>FILAS EN PADRÓN</p>
              </div>
              <div className="stat-card">
                <span className="stat-seal"><b>{stats.external_sessions_active.toLocaleString("es-AR")}</b></span>
                <p>SESIONES EXTERNAS ACTIVAS</p>
              </div>
              <div className="stat-card">
                <span className="stat-seal"><b>{stats.activity_last_24h.toLocaleString("es-AR")}</b></span>
                <p>ACCIONES ÚLTIMAS 24HS</p>
              </div>
            </div>
            <p className="eyebrow" style={{ margin: "6px 2px 8px" }}>TABLAS MÁS PESADAS</p>
            <div className="log-list" style={{ marginBottom: 14 }}>
              {stats.top_tables?.map((t) => (
                <div key={t.table_name} className="log-row">
                  <div>
                    <b>{t.table_name}</b>
                    <p>{humanBytes(t.size_bytes)}</p>
                  </div>
                </div>
              ))}
            </div>
            <p className="ext-note">
              Esto mide lo que podemos leer directamente de la base (tamaño y actividad). El ancho de banda mensual y los usuarios activos (MAU) — que son los que definen cuándo pasar del plan gratuito al pago — sólo Supabase los mide de forma exacta: revisalos en{" "}
              <a href="https://supabase.com/dashboard/project/_/settings/billing/usage" target="_blank" rel="noreferrer">
                el panel de uso de Supabase
              </a>
              . Como referencia, el free tier permite 5GB de bandwidth y 50.000 MAU por mes.
            </p>
          </>
        )}
        <button className="ext-btn secondary" onClick={loadStats} disabled={statsLoading} style={{ marginTop: 8 }}>
          {statsLoading ? "…" : "ACTUALIZAR"}
        </button>
      </div>
    </div>
  );
}

const TABS = [
  { key: "usuarios", label: "USUARIOS", superadminOnly: false },
  { key: "bloques", label: "BLOQUES", superadminOnly: true },
  { key: "candidatos", label: "CANDIDATOS", superadminOnly: true },
  { key: "roles", label: "ROLES", superadminOnly: false },
  { key: "ubicaciones", label: "UBICACIONES", superadminOnly: false },
  { key: "alertas", label: "ALERTAS", superadminOnly: false },
  { key: "conexion", label: "CONEXIÓN", superadminOnly: false },
  { key: "links", label: "ENLACES", superadminOnly: false },
  { key: "recordatorios", label: "RECORDATORIOS", superadminOnly: true },
  { key: "seguridad", label: "SEGURIDAD", superadminOnly: true },
  { key: "logs", label: "LOGS", superadminOnly: true },
  { key: "apariencia", label: "APARIENCIA", superadminOnly: true },
] as const;
export type ConfigTabKey = (typeof TABS)[number]["key"];

export function Configuracion({ token, close, initialTab, isSuperadmin }: { token: string; close: () => void; initialTab?: ConfigTabKey; isSuperadmin: boolean }) {
  const visibleTabs = TABS.filter((t) => isSuperadmin || !t.superadminOnly);
  const [tab, setTab] = useState<ConfigTabKey>(initialTab && visibleTabs.some((t) => t.key === initialTab) ? initialTab : visibleTabs[0].key);

  return (
    <main className="padron-page">
      <header className="padron-header">
        <button onClick={close}>←</button>
        <div>
          <small>MÓDULO</small>
          <h1>CONFIGURACIÓN</h1>
        </div>
        <img src="/icon.svg" alt="Logo" />
      </header>
      <section className="padron-content">
        <div className="config-tabs">
          {visibleTabs.map((t) => (
            <button key={t.key} className={tab === t.key ? "active" : ""} onClick={() => setTab(t.key)}>
              {t.label}
            </button>
          ))}
        </div>
        {tab === "usuarios" && <Users token={token} />}
        {tab === "bloques" && <Bloques token={token} />}
        {tab === "candidatos" && <Candidatos token={token} />}
        {tab === "roles" && <BulkRoles token={token} />}
        {tab === "ubicaciones" && <BulkUbicaciones token={token} />}
        {tab === "alertas" && <AlertsSection token={token} />}
        {tab === "conexion" && <SupabaseConnectionSection token={token} />}
        {tab === "links" && <LinksSection />}
        {tab === "recordatorios" && <RemindersSection token={token} />}
        {tab === "seguridad" && <SeguridadSection token={token} />}
        {tab === "apariencia" && <Apariencia token={token} />}
        {tab === "logs" && <LogsSection token={token} />}
      </section>
      <ScrollTopButton />
    </main>
  );
}

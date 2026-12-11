const crypto = require("crypto");
const { clone } = require("../store");

const PERSIST = [
  "meta", "system", "console", "stack", "ports", "lags", "poe", "green", "vlans", "voice",
  "gvrp", "stp", "mac", "multicast", "ipv4", "security", "acl", "qos", "snmp", "cdp", "lldp",
  "smartport", "loopback", "errRecovery", "span", "sflow", "udld", "flashLogs", "auth",
];

const LEVELS = ["Emergency", "Alert", "Critical", "Error", "Warning", "Notice", "Informational", "Debug"];

function clip(value, max) {
  return String(value ?? "").slice(0, max);
}

function isMac(value) {
  return /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/.test(String(value || ""));
}

function isIp(value) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(value || ""));
  return !!m && m.slice(1).every((n) => Number(n) <= 255);
}

function normMac(value) {
  return String(value || "").trim().toUpperCase();
}

function vlanIds(state) {
  return state.vlans.map((v) => v.id);
}

function untagged(port) {
  const hit = Object.entries(port.membership || {}).find(([, tag]) => tag === "U");
  return hit ? Number(hit[0]) : port.pvid || 1;
}

function membership(port, vlanId, voice) {
  const id = String(vlanId);
  if (port.vlanMode === "access") {
    const pvid = String(port.pvid || untagged(port) || 1);
    if (port.voice && voice?.enabled && String(voice.vlan) === id && id !== pvid) return "T";
    return id === pvid ? "U" : "E";
  }
  if (port.vlanMode === "trunk" && port.trunkAll && id !== String(port.pvid || 1)) return "T";
  if ((port.vlanMode === "trunk" || port.vlanMode === "general" || port.vlanMode === "customer") && id === String(port.pvid || 1)) {
    return "U";
  }
  return (port.membership && port.membership[id]) || "E";
}

function normalizeVlan(port) {
  const pvid = Number(port.pvid) || 1;
  port.pvid = pvid;
  if (port.vlanMode === "access") {
    port.trunkAll = false;
    port.membership = { [String(pvid)]: "U" };
    port.allowed = [];
    return;
  }
  if (port.vlanMode === "trunk") {
    const m = { [String(pvid)]: "U" };
    if (!port.trunkAll) {
      for (const id of port.allowed || []) {
        if (Number(id) !== pvid) m[String(id)] = "T";
      }
    }
    port.membership = m;
    return;
  }
  const m = { ...(port.membership || {}) };
  for (const key of Object.keys(m)) {
    if (m[key] === "E" || key === "undefined") delete m[key];
    else if (m[key] === "U" && key !== String(pvid)) m[key] = "T";
  }
  m[String(pvid)] = "U";
  port.membership = m;
}

function operational(state) {
  const out = {};
  for (const key of PERSIST) out[key] = clone(state[key]);
  return out;
}

function restoreOperational(state, snap) {
  if (!snap) return;
  for (const key of PERSIST) {
    if (snap[key] !== undefined) state[key] = clone(snap[key]);
  }
}

function addLog(state, severity, text) {
  const row = {
    id: crypto.randomBytes(4).toString("hex"),
    time: new Date().toISOString(),
    severity,
    text,
  };
  state.logs.unshift(row);
  state.logs = state.logs.slice(0, 400);
  const limit = LEVELS.indexOf(state.system?.log?.flashLevel || "Notice");
  const rank = LEVELS.indexOf(severity);
  if (rank >= 0 && limit >= 0 && rank <= limit) {
    state.flashLogs.unshift(row);
    state.flashLogs = state.flashLogs.slice(0, 250);
  }
  return row;
}

function autoCost(port) {
  if (port.pathCost > 0) return port.pathCost;
  const speed = port.oper?.speed || port.speedCap;
  if (speed >= 10000) return 2000;
  if (speed >= 2500) return 5000;
  if (speed >= 1000) return 20000;
  if (speed >= 100) return 200000;
  return 2000000;
}

function recompute(state) {
  const voice = state.voice;
  const stackPorts = state.stack?.mode === "stack" ? new Set(["TE3", "TE4"]) : new Set();
  const lagById = Object.fromEntries((state.lags || []).map((l) => [l.id, { ...l, active: [] }]));

  for (const port of state.ports) {
    normalizeVlan(port);
    const stack = stackPorts.has(port.id);
    const err = port.errDisable || "";
    const cable = !!port.cable && !stack;
    const admin = port.admin !== false && !stack;
    let speed = port.speed === "auto" ? port.speedCap : Number(port.speed) || port.speedCap;
    if (speed > port.speedCap) speed = port.speedCap;
    const duplex = port.duplex === "half" && speed <= 100 ? "half" : "full";
    const dot1xBlock = !!(state.security.dot1x && port.dot1x === "force-unauth");
    const up = admin && cable && !err && !dot1xBlock;
    port.oper = {
      admin,
      cable,
      stack,
      err,
      up,
      speed: up ? speed : 0,
      duplex: up ? duplex : "",
      dot1x: !state.security.dot1x ? "Disabled" : dot1xBlock ? "Unauthorized" : port.dot1x === "auto" ? (cable ? "Authorized" : "Down") : "Authorized",
    };
    if (port.lag && lagById[port.lag] && up) lagById[port.lag].active.push(port.id);
  }

  state.lags = (state.lags || []).map((lag) => {
    const info = lagById[lag.id] || { active: [] };
    const up = lag.admin !== false && info.active.length > 0;
    return { ...lag, active: info.active, up, operSpeed: up ? Math.max(...info.active.map((id) => state.ports.find((p) => p.id === id)?.oper.speed || 0)) : 0 };
  });

  const localId = String(state.stp.priority).padStart(5, "0") + state.meta.mac;
  const remoteId = String(32768).padStart(5, "0") + "00:0A:F4:11:00:01";
  const isRoot = !state.stp.enabled || localId <= remoteId;
  const redundant = state.ports.find((p) => p.id === "GE24" && p.oper.up);
  let rootPort = "";
  if (state.stp.enabled && !isRoot) {
    const te = state.ports.find((p) => p.id === "TE1" && p.oper.up && p.stp);
    rootPort = te ? "TE1" : redundant ? "GE24" : "";
  }
  state.stp.oper = {
    root: !state.stp.enabled || isRoot,
    rootId: !state.stp.enabled || isRoot ? localId : remoteId,
    bridgeId: localId,
    rootPort: rootPort || "—",
    rootCost: rootPort ? 2000 : 0,
  };

  for (const port of state.ports) {
    let role = "Disabled";
    let st = "Discarding";
    if (!state.stp.enabled || !port.stp) {
      role = port.oper.up ? "Forwarding" : "Disabled";
      st = port.oper.up ? "Forwarding" : "Discarding";
    } else if (!port.oper.up) {
      role = "Disabled";
      st = "Discarding";
    } else if (port.guard === "root" && !isRoot && port.id === rootPort) {
      role = "Root-Inc";
      st = "Discarding";
      port.oper.err = port.oper.err || "root-inconsistent";
    } else if (isRoot || !rootPort) {
      role = "Designated";
      st = "Forwarding";
    } else if (port.id === rootPort) {
      role = "Root";
      st = "Forwarding";
    } else if (port.id === "GE24" && rootPort === "TE1") {
      role = "Alternate";
      st = "Discarding";
    } else {
      role = "Designated";
      st = "Forwarding";
    }
    if (port.bpduGuard && port.oper.up && port.id === "GE24" && !isRoot) {
      /* uplink is not an edge accident; leave it */
    }
    port.oper.stpRole = role;
    port.oper.stpState = st;
    port.oper.cost = autoCost(port);
    port.oper.forwarding = st === "Forwarding" && port.oper.up;
  }

  const budget = 195000;
  const want = state.ports
    .filter((p) => p.media === "copper" && p.poeAdmin && p.oper.cable && p.pd && !p.oper.err)
    .map((p) => ({
      port: p,
      need: state.poe.mode === "class" ? classMw(p.pd.class) : Math.min(p.poeLimit || 30000, p.pd.draw || classMw(p.pd.class)),
    }));
  const rank = { critical: 0, high: 1, low: 2 };
  want.sort((a, b) => (rank[a.port.poePriority] ?? 2) - (rank[b.port.poePriority] ?? 2) || a.port.id.localeCompare(b.port.id, undefined, { numeric: true }));
  let used = 0;
  const granted = new Set();
  for (const item of want) {
    const cap = state.poe.mode === "port" ? Math.min(item.need, item.port.poeLimit || 30000) : item.need;
    if (used + cap <= budget) {
      used += cap;
      granted.add(item.port.id);
      item.grant = cap;
    } else item.grant = 0;
  }
  for (const port of state.ports) {
    if (port.media !== "copper") {
      port.oper.poe = "N/A";
      port.oper.poeMw = 0;
      continue;
    }
    if (!port.poeAdmin) {
      port.oper.poe = "Disabled";
      port.oper.poeMw = 0;
    } else if (!port.oper.cable || !port.pd) {
      port.oper.poe = "Off";
      port.oper.poeMw = 0;
    } else if (granted.has(port.id)) {
      port.oper.poe = "On";
      const item = want.find((w) => w.port.id === port.id);
      port.oper.poeMw = item ? item.grant : 0;
      port.oper.poeClass = port.pd.class;
    } else {
      port.oper.poe = "Denied";
      port.oper.poeMw = 0;
      port.oper.poeClass = port.pd.class;
    }
  }
  state.poe.oper = { budget, used, portsOn: granted.size };

  const macs = [];
  for (const row of state.mac.dynamic || []) {
    const port = state.ports.find((p) => p.id === row.port);
    if (!port || !port.oper.forwarding) continue;
    if (membership(port, row.vlan, voice) === "E") continue;
    macs.push({ ...row, type: "dynamic" });
  }
  for (const row of state.mac.static || []) {
    macs.push({ ...row, type: "static" });
  }
  for (const port of state.ports) {
    if (!port.psec) {
      port.oper.psec = "Disabled";
      port.oper.psecCount = 0;
      continue;
    }
    const learned = macs.filter((m) => m.port === port.id).length + (port.psecMacs || []).length;
    port.oper.psecCount = learned;
    if (port.errDisable === "psecure-violation") port.oper.psec = "Err-Disable";
    else if (learned > (port.psecMax || 1)) port.oper.psec = "Violation";
    else port.oper.psec = "Active";
  }
  state.operMacs = macs;

  const seenVlans = new Set(vlanIds(state));
  state.multicast.vlans = (state.multicast.vlans || []).filter((v) => seenVlans.has(v.id));
  for (const vlan of state.vlans) {
    if (!state.multicast.vlans.some((v) => v.id === vlan.id)) {
      state.multicast.vlans.push({ id: vlan.id, igmp: !!state.multicast.igmp, mld: false, querier: false, version: 2, interval: 125, mrouter: "auto" });
    }
  }
  return state;
}

function classMw(cls) {
  return { 1: 4000, 2: 7000, 3: 15400, 4: 30000, 5: 45000, 6: 60000 }[cls] || 15400;
}

function publicView(state) {
  const copy = clone(state);
  if (copy.auth?.users) {
    copy.auth.users = copy.auth.users.map((u) => ({ username: u.username, privilege: u.privilege }));
  }
  delete copy.startup;
  return copy;
}

function parseVlanSpec(spec) {
  const ids = new Set();
  for (const part of String(spec || "").split(",")) {
    const bit = part.trim();
    if (!bit) continue;
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(bit);
    if (range) {
      let a = Number(range[1]);
      let b = Number(range[2]);
      if (a > b) [a, b] = [b, a];
      if (b - a > 256) b = a + 256;
      for (let i = a; i <= b; i++) ids.add(i);
    } else if (/^\d+$/.test(bit)) ids.add(Number(bit));
  }
  return [...ids].filter((id) => id >= 2 && id <= 4094);
}

function addVlans(state, ids, name) {
  const created = [];
  for (const id of ids) {
    if (state.vlans.some((v) => v.id === id)) continue;
    state.vlans.push({ id, name: ids.length === 1 ? (name || "VLAN" + id).slice(0, 32) : "VLAN" + id, state: true, trap: true });
    created.push(id);
  }
  state.vlans.sort((a, b) => a.id - b.id);
  return created;
}

function deleteVlans(state, ids) {
  const drop = new Set(ids.map(Number).filter((id) => id !== 1 && id !== Number(state.ipv4.vlan) && id !== Number(state.voice.enabled ? state.voice.vlan : 0)));
  state.vlans = state.vlans.filter((v) => !drop.has(v.id));
  for (const port of state.ports) {
    for (const id of drop) {
      delete port.membership[String(id)];
      port.allowed = (port.allowed || []).filter((v) => Number(v) !== id);
    }
    if (drop.has(Number(port.pvid))) port.pvid = 1;
    normalizeVlan(port);
  }
  state.mac.static = (state.mac.static || []).filter((m) => !drop.has(Number(m.vlan)));
  state.mac.dynamic = (state.mac.dynamic || []).filter((m) => !drop.has(Number(m.vlan)));
  return [...drop];
}

function setMembership(state, vlanId, rows) {
  const id = String(vlanId);
  if (!state.vlans.some((v) => String(v.id) === id)) return "VLAN inexistente.";
  for (const row of rows || []) {
    const port = state.ports.find((p) => p.id === row.port);
    if (!port) continue;
    const tag = row.tag === "T" || row.tag === "U" || row.tag === "E" ? row.tag : "E";
    if (port.vlanMode === "access") {
      if (tag === "U") port.pvid = Number(id);
      continue;
    }
    if (port.vlanMode === "trunk") {
      port.trunkAll = false;
      if (tag === "U") port.pvid = Number(id);
      const allowed = new Set((port.allowed || []).map(String));
      if (tag === "T") allowed.add(id);
      else allowed.delete(id);
      allowed.delete(String(port.pvid));
      port.allowed = [...allowed].map(Number);
      normalizeVlan(port);
      continue;
    }
    if (tag === "E") delete port.membership[id];
    else port.membership[id] = tag;
    if (tag === "U") port.pvid = Number(id);
    normalizeVlan(port);
  }
  return "";
}

function applySmartport(state, ids, type, dataVlan, voiceVlan) {
  const names = {
    desktop: "Desktop",
    phone: "Telefone + Desktop",
    switch: "Switch",
    router: "Roteador",
    ap: "Access Point",
    printer: "Impressora",
    guest: "Convidado",
    default: "Padrão",
  };
  if (!names[type]) return "Macro desconhecida.";
  for (const id of ids) {
    const port = state.ports.find((p) => p.id === id);
    if (!port || port.lag) continue;
    port.smartport = type;
    if (type === "default") {
      port.vlanMode = "access";
      port.pvid = 1;
      port.voice = false;
      port.edge = false;
      port.trunkAll = false;
      normalizeVlan(port);
      continue;
    }
    if (type === "switch" || type === "router" || type === "ap") {
      port.vlanMode = "trunk";
      port.pvid = dataVlan || 1;
      port.trunkAll = true;
      port.voice = false;
      port.edge = false;
      port.p2p = "yes";
      if (type === "ap") port.poeAdmin = port.media === "copper";
      normalizeVlan(port);
      continue;
    }
    port.vlanMode = "access";
    port.pvid = dataVlan || 1;
    port.trunkAll = false;
    port.edge = true;
    port.voice = type === "phone";
    if (type === "phone" && voiceVlan) {
      state.voice.enabled = true;
      state.voice.vlan = voiceVlan;
    }
    normalizeVlan(port);
  }
  addLog(state, "Informational", `%SMARTPORT-I-APPLY: macro ${type} em ${ids.join(", ")}`);
  return "";
}

function copyPorts(state, fromId, toIds) {
  const src = state.ports.find((p) => p.id === fromId);
  if (!src) return "Porta de origem inexistente.";
  const fields = [
    "speed", "duplex", "nego", "flow", "mdix", "protected", "vlanMode", "pvid", "trunkAll", "allowed",
    "voice", "frame", "ingress", "stp", "edge", "p2p", "stpPriority", "pathCost", "bpduGuard", "bpduFilter",
    "guard", "poeAdmin", "poePriority", "poeLimit", "poeForce4", "psec", "psecMax", "psecViolation", "psecSticky",
    "stormBc", "stormBcRate", "stormMc", "stormMcRate", "stormUc", "stormUcRate", "stormAction", "dot1x",
    "ingressRate", "egressRate", "trust", "eee", "shortReach", "lbd", "gvrp",
  ];
  for (const id of toIds) {
    if (id === fromId) continue;
    const dst = state.ports.find((p) => p.id === id);
    if (!dst) continue;
    for (const key of fields) {
      if (key.startsWith("poe") && dst.media !== "copper") continue;
      dst[key] = clone(src[key]);
    }
    dst.membership = clone(src.membership);
    normalizeVlan(dst);
  }
  addLog(state, "Informational", `%COPY-I-PORT: configurações de ${fromId} copiadas`);
  return "";
}

function checkPortSecurity(state) {
  for (const port of state.ports) {
    if (!port.psec || port.errDisable) continue;
    const dynamic = (state.mac.dynamic || []).filter((m) => m.port === port.id).length;
    const count = dynamic + (port.psecMacs || []).length;
    if (count <= (port.psecMax || 1)) continue;
    if (port.psecViolation === "shutdown") {
      port.errDisable = "psecure-violation";
      addLog(state, "Warning", `%PSECURE-W-SHUTDOWN: ${port.id} err-disable, violação de segurança de porta`);
    } else if (port.psecViolation === "restrict") {
      addLog(state, "Warning", `%PSECURE-W-RESTRICT: ${port.id} excedeu o máximo de MACs`);
    }
  }
}

function userFields(port, incoming) {
  const prev = port;
  const next = { ...prev, ...incoming, id: prev.id, media: prev.media, speedCap: prev.speedCap, pd: prev.pd };
  next.cable = "cable" in incoming ? !!incoming.cable : prev.cable;
  next.admin = "admin" in incoming ? !!incoming.admin : prev.admin !== false;
  next.errDisable = prev.errDisable;
  next.psecMacs = prev.psecMacs || [];
  next.lag = prev.lag || "";
  next.lacp = prev.lacp || "active";
  if ("membership" in incoming) next.membership = incoming.membership || {};
  else next.membership = prev.membership;
  if ("allowed" in incoming) next.allowed = incoming.allowed || [];
  else next.allowed = prev.allowed || [];
  if (!["access", "trunk", "general", "customer"].includes(next.vlanMode)) next.vlanMode = "access";
  const speeds = ["auto", "10", "100", "1000", "10000"];
  if (!speeds.includes(String(next.speed))) next.speed = "auto";
  if (Number(next.speed) > prev.speedCap) next.speed = "auto";
  next.desc = clip(next.desc, 64);
  const lim = Number(next.poeLimit);
  next.poeLimit = Math.min(prev.media === "copper" ? 30000 : 0, Math.max(0, Number.isFinite(lim) ? lim : 30000));
  if (!["low", "high", "critical"].includes(next.poePriority)) next.poePriority = "low";
  next.psecMax = Math.min(128, Math.max(1, Number(next.psecMax) || 1));
  normalizeVlan(next);
  return next;
}

module.exports = {
  PERSIST,
  LEVELS,
  clip,
  isMac,
  isIp,
  normMac,
  membership,
  untagged,
  operational,
  restoreOperational,
  addLog,
  recompute,
  publicView,
  parseVlanSpec,
  addVlans,
  deleteVlans,
  setMembership,
  applySmartport,
  copyPorts,
  checkPortSecurity,
  userFields,
  autoCost,
};

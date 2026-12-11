const crypto = require("crypto");
const path = require("path");
const { execFile } = require("child_process");
const express = require("express");
const { clone, verifyPassword, hashPassword } = require("../store");
const ciscoStore = require("./store");
const { createDefaultState } = require("./store");
const engine = require("./engine");

const sessions = new Map();
const attempts = new Map();
const rates = new Map();
const counters = new Map();
let state = ciscoStore.load();

function msg(req, pt, en) {
  return req.headers["x-lang"] === "en" ? en : pt;
}

function tokenOf(req) {
  const raw = req.headers.cookie || "";
  const m = raw.match(/(?:^|;\s*)csid=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

function touch(row) {
  const limit = Math.min(60, Math.max(1, Number(state.system.idleTimeout) || 10)) * 60 * 1000;
  if (Date.now() - row.seen > limit) {
    sessions.delete(row.token);
    return false;
  }
  row.seen = Date.now();
  return true;
}

function sessionUser(req) {
  const token = tokenOf(req);
  const row = sessions.get(token);
  if (!row) return null;
  if (!touch(row)) return null;
  return row;
}

function commit() {
  engine.recompute(state);
  ciscoStore.save(state);
}

function mark() {
  state.unsaved = true;
  commit();
}

function safeHost(value) {
  const host = String(value || "").trim();
  if (!host || host.length > 253 || !/^[a-zA-Z0-9.\-:]+$/.test(host)) return null;
  return host;
}

function runCmd(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 20000, windowsHide: true }, (err, stdout, stderr) => {
      const text = `${stdout || ""}${stderr || ""}`.trim();
      resolve(text || (err ? err.message : ""));
    });
  });
}

function privilege(req, res) {
  const row = sessionUser(req);
  if (!row || row.priv < 15) {
    res.status(403).json({ error: msg(req, "Nível de privilégio insuficiente. É preciso Read/Write (15).", "Insufficient privilege level. Read/Write (15) is required.") });
    return false;
  }
  return true;
}

function complexityOk(password) {
  if (!state.system.passwordComplexity) return password.length >= 1 && password.length <= 64;
  return password.length >= 8 && password.length <= 64 && /[A-Za-z]/.test(password) && /\d/.test(password);
}

function applySection(section, data) {
  if (!data || typeof data !== "object") return "Dados inválidos.";
  if (section === "meta") {
    const host = String(data.hostname || "").trim();
    if (!/^[A-Za-z0-9][A-Za-z0-9-]{0,57}$/.test(host)) return "Hostname inválido.";
    state.meta.hostname = host;
    state.meta.location = engine.clip(data.location, 160);
    state.meta.contact = engine.clip(data.contact, 160);
    state.meta.jumbo = !!data.jumbo;
    state.meta.jumboSize = Math.min(10240, Math.max(1522, Number(data.jumboSize) || 1522));
    state.system.services.telnet = !!data.telnet;
    state.system.services.ssh = data.ssh !== false;
    state.system.services.http = data.http !== false;
    state.system.services.https = data.https !== false;
    engine.addLog(state, "Informational", `%SYS-I-HOSTNAME: hostname ${host}`);
    return "";
  }
  if (section === "console") {
    const baud = [9600, 19200, 38400, 57600, 115200].includes(Number(data.baud)) ? Number(data.baud) : 9600;
    state.console = { baud, dataBits: 8, parity: data.parity === "even" || data.parity === "odd" ? data.parity : "none", stop: Number(data.stop) === 2 ? 2 : 1, flow: data.flow === "rts" ? "rts" : "none" };
    return "";
  }
  if (section === "stack") {
    state.stack.mode = data.mode === "stack" ? "stack" : "native";
    state.stack.unitId = 1;
    engine.addLog(state, "Notice", `%STACK-N-MODE: modo ${state.stack.mode}`);
    return "";
  }
  if (section === "timeout") {
    state.system.idleTimeout = Math.min(60, Math.max(1, Number(data.idleTimeout) || 10));
    return "";
  }
  if (section === "time") {
    const zones = ["America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/New_York", "Europe/Lisbon", "Europe/London", "UTC"];
    state.system.time.source = data.source === "manual" ? "manual" : "sntp";
    state.system.time.sntp = data.source !== "manual";
    state.system.time.zone = zones.includes(data.zone) ? data.zone : "UTC";
    state.system.time.servers = [engine.clip(data.server1, 128), engine.clip(data.server2, 128)];
    state.system.time.interval = Math.min(1440, Math.max(1, Number(data.interval) || 60));
    return "";
  }
  if (section === "log") {
    if (!engine.LEVELS.includes(data.ramLevel)) return "Severidade inválida.";
    state.system.log.ramLevel = data.ramLevel;
    state.system.log.flashLevel = engine.LEVELS.includes(data.flashLevel) ? data.flashLevel : "Notice";
    state.system.log.syslog = !!data.syslog;
    state.system.log.syslogIp = data.syslogIp && engine.isIp(data.syslogIp) ? data.syslogIp : "";
    state.system.log.syslogPort = Math.min(65535, Math.max(1, Number(data.syslogPort) || 514));
    state.system.log.facility = engine.clip(data.facility || "Local7", 16);
    return "";
  }
  if (section === "ports") {
    const list = Array.isArray(data) ? data : data.ports;
    if (!Array.isArray(list)) return "Lista de portas inválida.";
    state.ports = state.ports.map((prev) => {
      const incoming = list.find((p) => p.id === prev.id);
      if (!incoming) return prev;
      const next = engine.userFields(prev, incoming);
      if (next.psec && next.psecSticky) {
        const learned = (state.mac.dynamic || []).filter((m) => m.port === next.id).map((m) => m.mac);
        next.psecMacs = [...new Set([...(prev.psecMacs || []), ...learned])].slice(0, next.psecMax);
      }
      return next;
    });
    engine.checkPortSecurity(state);
    return "";
  }
  if (section === "poe") {
    state.poe.mode = data.mode === "port" ? "port" : "class";
    state.poe.traps = !!data.traps;
    state.poe.threshold = Math.min(100, Math.max(1, Number(data.threshold) || 90));
    return "";
  }
  if (section === "green") {
    state.green.eee = data.eee !== false;
    state.green.shortReach = !!data.shortReach;
    state.green.energyDetect = data.energyDetect !== false;
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (!port) continue;
        port.eee = !!row.eee;
        port.shortReach = !!row.shortReach;
      }
    }
    return "";
  }
  if (section === "voice") {
    const vlan = Number(data.vlan) || 1;
    if (data.enabled && !state.vlans.some((v) => v.id === vlan)) return "A VLAN de voz não existe.";
    state.voice.enabled = !!data.enabled;
    state.voice.vlan = vlan;
    state.voice.cos = Math.min(7, Math.max(0, Number(data.cos) || 0));
    state.voice.dscp = Math.min(63, Math.max(0, Number(data.dscp) || 0));
    state.voice.remark = !!data.remark;
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (port) port.voice = !!row.voice;
      }
    }
    return "";
  }
  if (section === "gvrp") {
    state.gvrp.enabled = !!data.enabled;
    state.gvrp.join = Math.min(1000, Math.max(10, Number(data.join) || 200));
    state.gvrp.leave = Math.min(5000, Math.max(30, Number(data.leave) || 600));
    state.gvrp.leaveAll = Math.min(60000, Math.max(500, Number(data.leaveAll) || 10000));
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (port) port.gvrp = !!row.gvrp;
      }
    }
    return "";
  }
  if (section === "stp") {
    state.stp.enabled = !!data.enabled;
    state.stp.mode = ["stp", "rstp", "mstp"].includes(data.mode) ? data.mode : "rstp";
    const pri = Number(data.priority);
    state.stp.priority = pri >= 0 && pri <= 61440 && pri % 4096 === 0 ? pri : 32768;
    state.stp.hello = Math.min(10, Math.max(1, Number(data.hello) || 2));
    state.stp.maxAge = Math.min(40, Math.max(6, Number(data.maxAge) || 20));
    state.stp.forwardDelay = Math.min(30, Math.max(4, Number(data.forwardDelay) || 15));
    if (state.stp.maxAge < 2 * (state.stp.hello + 1) || state.stp.maxAge > 2 * (state.stp.forwardDelay - 1)) {
      return "Tempos de STP inconsistentes. Max Age deve ficar entre 2×(Hello+1) e 2×(Forward Delay−1).";
    }
    state.stp.bpdu = data.bpdu === "filtering" ? "filtering" : "flooding";
    state.stp.pathCost = data.pathCost === "short" ? "short" : "long";
    state.stp.region = engine.clip(data.region || "região", 32);
    state.stp.revision = Math.min(65535, Math.max(0, Number(data.revision) || 0));
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (!port) continue;
        if (row.stp !== undefined) port.stp = !!row.stp;
        if (row.edge !== undefined) port.edge = !!row.edge;
        if (row.p2p) port.p2p = ["auto", "yes", "no"].includes(row.p2p) ? row.p2p : "auto";
        if (row.stpPriority !== undefined) {
          const p = Number(row.stpPriority);
          port.stpPriority = p >= 0 && p <= 240 && p % 16 === 0 ? p : 128;
        }
        if (row.pathCost !== undefined) port.pathCost = Math.min(200000000, Math.max(0, Number(row.pathCost) || 0));
        if (row.bpduGuard !== undefined) port.bpduGuard = !!row.bpduGuard;
        if (row.bpduFilter !== undefined) port.bpduFilter = !!row.bpduFilter;
        if (row.guard) port.guard = ["none", "root", "loop"].includes(row.guard) ? row.guard : "none";
      }
    }
    return "";
  }
  if (section === "mac") {
    state.mac.aging = Math.min(1000000, Math.max(10, Number(data.aging) || 300));
    return "";
  }
  if (section === "multicast") {
    state.multicast.filtering = !!data.filtering;
    state.multicast.forward = data.forward === "mac" ? "mac" : "ip";
    state.multicast.unregistered = data.unregistered === "filter" ? "filter" : "forward";
    state.multicast.igmp = !!data.igmp;
    state.multicast.mld = !!data.mld;
    if (Array.isArray(data.vlans)) {
      for (const row of data.vlans) {
        const vlan = state.multicast.vlans.find((v) => v.id === Number(row.id));
        if (!vlan) continue;
        vlan.igmp = !!row.igmp;
        vlan.mld = !!row.mld;
        vlan.querier = !!row.querier;
        vlan.version = Number(row.version) === 3 ? 3 : 2;
        vlan.interval = Math.min(1800, Math.max(30, Number(row.interval) || 125));
        vlan.mrouter = row.mrouter === "static" ? "static" : "auto";
      }
    }
    return "";
  }
  if (section === "ipv4") {
    if (!state.vlans.some((v) => v.id === Number(data.vlan))) return "VLAN de gerenciamento inexistente.";
    if (data.type === "static") {
      if (!engine.isIp(data.ip) || !engine.isIp(data.mask)) return "Endereço IPv4 ou máscara inválidos.";
      if (data.gateway && !engine.isIp(data.gateway)) return "Gateway inválido.";
    }
    state.ipv4.type = data.type === "dhcp" ? "dhcp" : "static";
    state.ipv4.vlan = Number(data.vlan);
    if (data.type !== "dhcp") {
      state.ipv4.ip = data.ip;
      state.ipv4.mask = data.mask;
      state.ipv4.gateway = data.gateway || "";
    } else {
      state.ipv4.ip = "192.168.1.80";
      state.ipv4.mask = "255.255.255.0";
      state.ipv4.gateway = "192.168.1.1";
    }
    state.ipv4.dns = !!data.dns;
    state.ipv4.domain = engine.clip(data.domain, 64);
    state.ipv4.servers = [data.dns1 && engine.isIp(data.dns1) ? data.dns1 : "", data.dns2 && engine.isIp(data.dns2) ? data.dns2 : ""];
    engine.addLog(state, "Informational", `%IP-I-CHANGE: interface VLAN ${state.ipv4.vlan} ${state.ipv4.ip}`);
    return "";
  }
  if (section === "security") {
    state.security.dot1x = !!data.dot1x;
    state.security.dot1xMethod = data.dot1xMethod === "radius-local" ? "radius-local" : "radius";
    state.security.guestVlan = Number(data.guestVlan) || 0;
    state.security.dos.enabled = !!data.dosEnabled;
    state.security.dos.martian = !!data.martian;
    state.security.dos.syn = !!data.syn;
    state.security.dos.icmp = !!data.icmp;
    state.security.dos.smurf = !!data.smurf;
    state.security.dos.synRate = Math.min(10000, Math.max(1, Number(data.synRate) || 500));
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (!port) continue;
        if (row.psec !== undefined) port.psec = !!row.psec;
        if (row.psecMax !== undefined) port.psecMax = Math.min(128, Math.max(1, Number(row.psecMax) || 1));
        if (row.psecViolation) port.psecViolation = ["shutdown", "restrict", "protect"].includes(row.psecViolation) ? row.psecViolation : "shutdown";
        if (row.psecSticky !== undefined) port.psecSticky = !!row.psecSticky;
        if (row.dot1x) port.dot1x = ["force-auth", "force-unauth", "auto"].includes(row.dot1x) ? row.dot1x : "force-auth";
        if (row.dot1xHost) port.dot1xHost = row.dot1xHost === "multi" ? "multi" : "single";
        if (row.stormBc !== undefined) port.stormBc = !!row.stormBc;
        if (row.stormMc !== undefined) port.stormMc = !!row.stormMc;
        if (row.stormUc !== undefined) port.stormUc = !!row.stormUc;
        if (row.stormBcRate !== undefined) port.stormBcRate = Math.max(1, Number(row.stormBcRate) || 10000);
        if (row.stormMcRate !== undefined) port.stormMcRate = Math.max(1, Number(row.stormMcRate) || 10000);
        if (row.stormUcRate !== undefined) port.stormUcRate = Math.max(1, Number(row.stormUcRate) || 10000);
        if (row.stormAction) port.stormAction = row.stormAction === "shutdown" ? "shutdown" : "drop";
        if (port.psec && port.psecSticky) {
          const learned = (state.mac.dynamic || []).filter((m) => m.port === port.id).map((m) => m.mac);
          port.psecMacs = [...new Set([...(port.psecMacs || []), ...learned])].slice(0, port.psecMax || 1);
        }
      }
    }
    engine.checkPortSecurity(state);
    return "";
  }
  if (section === "qos") {
    state.qos.mode = data.mode === "advanced" ? "advanced" : "basic";
    state.qos.trust = ["cos", "dscp", "cos-dscp"].includes(data.trust) ? data.trust : "cos";
    state.qos.defaultCos = Math.min(7, Math.max(0, Number(data.defaultCos) || 0));
    state.qos.schedule = ["wrr", "strict", "hybrid"].includes(data.schedule) ? data.schedule : "wrr";
    if (Array.isArray(data.weights) && data.weights.length === 8) {
      state.qos.weights = data.weights.map((n) => Math.min(100, Math.max(0, Number(n) || 0)));
    }
    if (Array.isArray(data.strict) && data.strict.length === 8) state.qos.strict = data.strict.map(Boolean);
    if (Array.isArray(data.cosMap) && data.cosMap.length === 8) {
      state.qos.cosMap = data.cosMap.map((n) => Math.min(8, Math.max(1, Number(n) || 1)));
    }
    if (Array.isArray(data.dscpMap) && data.dscpMap.length === 64) {
      state.qos.dscpMap = data.dscpMap.map((n) => Math.min(8, Math.max(1, Number(n) || 1)));
    }
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (!port) continue;
        port.ingressRate = Math.max(0, Number(row.ingressRate) || 0);
        port.egressRate = Math.max(0, Number(row.egressRate) || 0);
        port.trust = ["inherit", "cos", "dscp", "none"].includes(row.trust) ? row.trust : "inherit";
      }
    }
    return "";
  }
  if (section === "accounts") {
    state.system.passwordComplexity = !!data.passwordComplexity;
    return "";
  }
  if (section === "snmp") {
    state.snmp.enabled = !!data.enabled;
    return "";
  }
  if (section === "cdp") {
    state.cdp.enabled = !!data.enabled;
    state.cdp.timer = Math.min(300, Math.max(5, Number(data.timer) || 60));
    state.cdp.hold = Math.min(600, Math.max(10, Number(data.hold) || 180));
    state.cdp.version = Number(data.version) === 1 ? 1 : 2;
    state.cdp.voice = data.voice !== false;
    return "";
  }
  if (section === "lldp") {
    state.lldp.enabled = !!data.enabled;
    state.lldp.timer = Math.min(32768, Math.max(5, Number(data.timer) || 30));
    state.lldp.hold = Math.min(10, Math.max(2, Number(data.hold) || 4));
    state.lldp.reinit = Math.min(10, Math.max(1, Number(data.reinit) || 2));
    return "";
  }
  if (section === "smartport") {
    state.smartport.enabled = !!data.enabled;
    state.smartport.auto = !!data.auto;
    return "";
  }
  if (section === "loopback") {
    state.loopback.enabled = !!data.enabled;
    state.loopback.interval = Math.min(60, Math.max(5, Number(data.interval) || 30));
    state.loopback.action = data.action === "log" ? "log" : "shutdown";
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (port) port.lbd = !!row.lbd;
      }
    }
    return "";
  }
  if (section === "errRecovery") {
    state.errRecovery = {
      psecure: !!data.psecure,
      bpdu: !!data.bpdu,
      loopback: !!data.loopback,
      storm: !!data.storm,
      udld: !!data.udld,
      interval: Math.min(1000000, Math.max(30, Number(data.interval) || 300)),
    };
    return "";
  }
  if (section === "span") {
    const dest = String(data.dest || "");
    const source = Array.isArray(data.source) ? data.source.filter((id) => state.ports.some((p) => p.id === id && p.id !== dest)) : [];
    if (data.enabled && (!dest || !source.length)) return "Informe portas de origem e a porta de destino.";
    if (data.enabled && source.includes(dest)) return "A porta de destino não pode ser origem.";
    state.span = {
      enabled: !!data.enabled,
      session: 1,
      source,
      dest,
      dir: ["rx", "tx", "both"].includes(data.dir) ? data.dir : "both",
      type: "local",
    };
    return "";
  }
  if (section === "sflow") {
    if (data.enabled && data.collector && !engine.isIp(data.collector)) return "Coletor sFlow inválido.";
    state.sflow.enabled = !!data.enabled;
    state.sflow.collector = data.collector || "";
    state.sflow.port = Math.min(65535, Math.max(1, Number(data.port) || 6343));
    state.sflow.rate = Math.min(1000000, Math.max(256, Number(data.rate) || 4096));
    state.sflow.maxSize = Math.min(9000, Math.max(64, Number(data.maxSize) || 1400));
    return "";
  }
  if (section === "udld") {
    state.udld.enabled = !!data.enabled;
    state.udld.aggressive = !!data.aggressive;
    state.udld.message = Math.min(90, Math.max(1, Number(data.message) || 15));
    if (Array.isArray(data.ports)) {
      for (const row of data.ports) {
        const port = state.ports.find((p) => p.id === row.id);
        if (!port) continue;
        port.udld = ["disable", "normal", "aggressive"].includes(row.udld) ? row.udld : "disable";
      }
    }
    return "";
  }
  return "Seção desconhecida.";
}

async function applyAction(req, body) {
  const op = body?.op;
  if (op === "save-startup") {
    state.startup = engine.operational(state);
    state.unsaved = false;
    engine.addLog(state, "Notice", "%SYS-N-SAVE: running-config copiada para startup-config");
    commit();
    return { ok: true };
  }
  if (op === "copy") {
    const src = body.src === "startup" ? "startup" : "running";
    const dst = body.dst === "running" ? "running" : "startup";
    if (src === dst) return { error: msg(req, "Origem e destino são iguais.", "Source and destination are the same.") };
    if (src === "running" && dst === "startup") {
      state.startup = engine.operational(state);
      state.unsaved = false;
      engine.addLog(state, "Notice", "%SYS-N-SAVE: running-config copiada para startup-config");
    } else {
      engine.restoreOperational(state, state.startup);
      state.unsaved = false;
      engine.addLog(state, "Notice", "%SYS-N-COPY: startup-config copiada para running-config");
    }
    commit();
    return { ok: true };
  }
  if (op === "reboot") {
    const factory = !!body.factory;
    if (factory) {
      const boots = (state.runtime.boots || 1) + 1;
      state = createDefaultState();
      state.runtime.boots = boots;
      state.runtime.bootAt = Date.now();
      state.logs = [];
      engine.addLog(state, "Notice", "%INIT-N-STARTUP: Cold startup after factory defaults");
      sessions.clear();
      commit();
      return { ok: true, loggedOut: true };
    }
    if (body.save) {
      state.startup = engine.operational(state);
      state.unsaved = false;
    } else if (state.unsaved) {
      engine.restoreOperational(state, state.startup);
      state.unsaved = false;
    }
    state.runtime.bootAt = Date.now();
    state.runtime.boots = (state.runtime.boots || 1) + 1;
    state.logs = [{ id: "boot", time: new Date().toISOString(), severity: "Notice", text: "%INIT-N-STARTUP: Warm startup" }];
    counters.clear();
    commit();
    return { ok: true };
  }
  if (op === "add-vlan") {
    const ids = body.range ? engine.parseVlanSpec(body.spec) : [Number(body.id)].filter((id) => id >= 2 && id <= 4094);
    if (!ids.length) return { error: msg(req, "Informe um VLAN ID de 2 a 4094.", "Enter a VLAN ID from 2 to 4094.") };
    const created = engine.addVlans(state, ids, body.name);
    if (!created.length) return { error: msg(req, "Essas VLANs já existem.", "Those VLANs already exist.") };
    engine.addLog(state, "Informational", `%VLAN-I-ADD: VLAN ${created.join(", ")} criada`);
    mark();
    return { ok: true, created };
  }
  if (op === "delete-vlan") {
    const removed = engine.deleteVlans(state, body.ids || []);
    if (!removed.length) return { error: msg(req, "A VLAN 1 e a VLAN de gerenciamento não podem ser excluídas.", "VLAN 1 and the management VLAN cannot be deleted.") };
    engine.addLog(state, "Informational", `%VLAN-I-DEL: VLAN ${removed.join(", ")} removida`);
    mark();
    return { ok: true };
  }
  if (op === "port-vlan") {
    const err = engine.setMembership(state, Number(body.vlan), body.rows || []);
    if (err) return { error: err };
    mark();
    return { ok: true };
  }
  if (op === "add-lag") {
    const id = String(body.id || "");
    if (!/^LAG[1-8]$/.test(id)) return { error: msg(req, "Escolha LAG1 a LAG8.", "Choose LAG1 to LAG8.") };
    if (state.lags.some((l) => l.id === id)) return { error: msg(req, "Esse LAG já existe.", "That LAG already exists.") };
    const members = [...new Set(body.members || [])].filter((pid) => state.ports.some((p) => p.id === pid && !p.lag));
    if (members.length < 1) return { error: msg(req, "Selecione portas livres.", "Select free ports.") };
    const caps = new Set(members.map((pid) => state.ports.find((p) => p.id === pid).speedCap));
    if (caps.size > 1) return { error: msg(req, "Os membros precisam ter a mesma velocidade.", "Members must have the same speed.") };
    state.lags.push({
      id,
      name: engine.clip(body.name, 32),
      admin: true,
      mode: body.mode === "static" ? "static" : "lacp",
      members,
      vlanMode: "access",
      pvid: 1,
      trunkAll: false,
      allowed: [],
    });
    for (const pid of members) {
      const port = state.ports.find((p) => p.id === pid);
      port.lag = id;
      port.lacp = body.mode === "static" ? "off" : (body.lacp === "passive" ? "passive" : "active");
    }
    engine.addLog(state, "Informational", `%LAG-I-ADD: ${id} membros ${members.join(", ")}`);
    mark();
    return { ok: true };
  }
  if (op === "delete-lag") {
    const ids = new Set(body.ids || []);
    for (const port of state.ports) if (ids.has(port.lag)) port.lag = "";
    state.lags = state.lags.filter((l) => !ids.has(l.id));
    mark();
    return { ok: true };
  }
  if (op === "edit-lag") {
    const lag = state.lags.find((l) => l.id === body.id);
    if (!lag) return { error: msg(req, "LAG inexistente.", "LAG does not exist.") };
    lag.name = engine.clip(body.name ?? lag.name, 32);
    lag.admin = body.admin !== false;
    lag.mode = body.mode === "static" ? "static" : "lacp";
    lag.vlanMode = ["access", "trunk", "general"].includes(body.vlanMode) ? body.vlanMode : lag.vlanMode;
    lag.pvid = Number(body.pvid) || lag.pvid;
    lag.trunkAll = !!body.trunkAll;
    lag.allowed = Array.isArray(body.allowed) ? body.allowed.map(Number) : lag.allowed;
    for (const pid of lag.members) {
      const port = state.ports.find((p) => p.id === pid);
      if (!port) continue;
      port.vlanMode = lag.vlanMode;
      port.pvid = lag.pvid;
      port.trunkAll = lag.trunkAll;
      port.allowed = clone(lag.allowed);
      port.lacp = lag.mode === "static" ? "off" : "active";
    }
    mark();
    return { ok: true };
  }
  if (op === "add-static-mac") {
    const mac = engine.normMac(body.mac);
    const vlan = Number(body.vlan);
    const port = String(body.port || "");
    if (!engine.isMac(mac)) return { error: msg(req, "MAC inválido.", "Invalid MAC.") };
    if (!state.vlans.some((v) => v.id === vlan)) return { error: msg(req, "VLAN inexistente.", "VLAN does not exist.") };
    if (!state.ports.some((p) => p.id === port)) return { error: msg(req, "Porta inexistente.", "Port does not exist.") };
    state.mac.static = (state.mac.static || []).filter((m) => !(m.mac === mac && Number(m.vlan) === vlan));
    state.mac.static.push({ mac, vlan, port });
    mark();
    return { ok: true };
  }
  if (op === "delete-static-mac") {
    const drop = new Set((body.macs || []).map((m) => `${m.vlan}|${engine.normMac(m.mac)}`));
    state.mac.static = (state.mac.static || []).filter((m) => !drop.has(`${m.vlan}|${m.mac}`));
    mark();
    return { ok: true };
  }
  if (op === "clear-mac") {
    state.mac.dynamic = (state.mac.dynamic || []).filter((m) => {
      if (!body.port && !body.vlan) return false;
      const portOk = !body.port || m.port === body.port;
      const vlanOk = !body.vlan || Number(m.vlan) === Number(body.vlan);
      return !(portOk && vlanOk);
    });
    engine.addLog(state, "Informational", "%MAC-I-CLEAR: tabela dinâmica limpa");
    mark();
    return { ok: true };
  }
  if (op === "clear-err") {
    for (const port of state.ports) {
      if (!body.port || port.id === body.port) {
        if (port.errDisable) engine.addLog(state, "Notice", `%ERRDISABLE-N-RECOVER: ${port.id} reativada`);
        port.errDisable = "";
      }
    }
    mark();
    return { ok: true };
  }
  if (op === "clear-logs") {
    if (body.where === "flash") state.flashLogs = [];
    else state.logs = [];
    commit();
    return { ok: true };
  }
  if (op === "clear-counters") {
    counters.clear();
    return { ok: true };
  }
  if (op === "add-user") {
    const username = String(body.username || "").trim();
    if (!/^[A-Za-z0-9._-]{1,20}$/.test(username)) return { error: msg(req, "Nome de usuário inválido.", "Invalid username.") };
    if (state.auth.users.some((u) => u.username === username)) return { error: msg(req, "Usuário já existe.", "User already exists.") };
    if (!complexityOk(String(body.password || ""))) {
      return { error: msg(req, "A senha não atende à regra configurada.", "The password does not meet the configured rule.") };
    }
    const pw = hashPassword(String(body.password));
    state.auth.users.push({ username, privilege: Number(body.privilege) === 1 ? 1 : 15, hash: pw.hash, salt: pw.salt });
    engine.addLog(state, "Notice", `%USER-N-ADD: usuário ${username}`);
    mark();
    return { ok: true };
  }
  if (op === "edit-user") {
    const user = state.auth.users.find((u) => u.username === body.username);
    if (!user) return { error: msg(req, "Usuário inexistente.", "User does not exist.") };
    const priv = Number(body.privilege) === 1 ? 1 : 15;
    if (user.privilege === 15 && priv === 1 && state.auth.users.filter((u) => u.privilege === 15).length < 2) {
      return { error: msg(req, "É preciso manter um usuário Read/Write.", "At least one Read/Write user is required.") };
    }
    user.privilege = priv;
    if (body.password) {
      if (!complexityOk(String(body.password))) return { error: msg(req, "A senha não atende à regra configurada.", "The password does not meet the configured rule.") };
      const pw = hashPassword(String(body.password));
      user.hash = pw.hash;
      user.salt = pw.salt;
    }
    mark();
    return { ok: true };
  }
  if (op === "delete-user") {
    const user = state.auth.users.find((u) => u.username === body.username);
    if (!user) return { error: msg(req, "Usuário inexistente.", "User does not exist.") };
    if (user.privilege === 15 && state.auth.users.filter((u) => u.privilege === 15).length < 2) {
      return { error: msg(req, "É preciso manter um usuário Read/Write.", "At least one Read/Write user is required.") };
    }
    state.auth.users = state.auth.users.filter((u) => u.username !== body.username);
    mark();
    return { ok: true };
  }
  if (op === "add-route") {
    if (!engine.isIp(body.dest) || !engine.isIp(body.mask) || !engine.isIp(body.next)) {
      return { error: msg(req, "Rota inválida.", "Invalid route.") };
    }
    state.ipv4.routes.push({ dest: body.dest, mask: body.mask, next: body.next, metric: Math.max(1, Number(body.metric) || 1) });
    mark();
    return { ok: true };
  }
  if (op === "delete-route") {
    const key = `${body.dest}|${body.mask}|${body.next}`;
    state.ipv4.routes = state.ipv4.routes.filter((r) => `${r.dest}|${r.mask}|${r.next}` !== key);
    mark();
    return { ok: true };
  }
  if (op === "add-arp") {
    if (!engine.isIp(body.ip) || !engine.isMac(body.mac)) return { error: msg(req, "ARP inválido.", "Invalid ARP entry.") };
    state.ipv4.arp = state.ipv4.arp.filter((a) => a.ip !== body.ip);
    state.ipv4.arp.push({ ip: body.ip, mac: engine.normMac(body.mac), port: body.port || "local", type: "static" });
    mark();
    return { ok: true };
  }
  if (op === "delete-arp") {
    const ips = new Set(body.ips || []);
    state.ipv4.arp = state.ipv4.arp.filter((a) => a.type === "dynamic" || !ips.has(a.ip));
    mark();
    return { ok: true };
  }
  if (op === "clear-arp") {
    state.ipv4.arp = state.ipv4.arp.filter((a) => a.type === "static");
    mark();
    return { ok: true };
  }
  if (op === "add-radius") {
    if (!engine.isIp(body.ip)) return { error: msg(req, "Servidor RADIUS inválido.", "Invalid RADIUS server.") };
    state.security.radius.push({
      ip: body.ip,
      port: Math.min(65535, Math.max(1, Number(body.port) || 1812)),
      key: engine.clip(body.key, 64),
      priority: Math.min(65535, Math.max(1, Number(body.priority) || 1)),
      usage: "802.1x",
    });
    mark();
    return { ok: true };
  }
  if (op === "delete-radius") {
    state.security.radius = state.security.radius.filter((r) => r.ip !== body.ip);
    mark();
    return { ok: true };
  }
  if (op === "add-community") {
    const name = engine.clip(body.name, 20).trim();
    if (!name) return { error: msg(req, "Informe a comunidade.", "Enter the community.") };
    if (state.snmp.communities.some((c) => c.name === name)) return { error: msg(req, "Comunidade já existe.", "Community already exists.") };
    state.snmp.communities.push({ name, access: body.access === "rw" ? "rw" : "ro" });
    mark();
    return { ok: true };
  }
  if (op === "delete-community") {
    state.snmp.communities = state.snmp.communities.filter((c) => c.name !== body.name);
    mark();
    return { ok: true };
  }
  if (op === "add-trap") {
    if (!engine.isIp(body.ip)) return { error: msg(req, "Destino de trap inválido.", "Invalid trap destination.") };
    state.snmp.traps.push({ ip: body.ip, version: body.version === "v1" ? "v1" : "v2c", community: engine.clip(body.community || "public", 20), enable: true });
    mark();
    return { ok: true };
  }
  if (op === "delete-trap") {
    state.snmp.traps = state.snmp.traps.filter((t) => t.ip !== body.ip);
    mark();
    return { ok: true };
  }
  if (op === "add-acl") {
    const kind = body.kind === "ipv4" ? "ipv4" : "mac";
    const name = engine.clip(body.name, 32).trim();
    if (!/^[A-Za-z0-9_-]{1,32}$/.test(name)) return { error: msg(req, "Nome de ACL inválido.", "Invalid ACL name.") };
    if (state.acl[kind].some((a) => a.name === name)) return { error: msg(req, "ACL já existe.", "ACL already exists.") };
    state.acl[kind].push({ name, rules: [] });
    mark();
    return { ok: true };
  }
  if (op === "delete-acl") {
    const kind = body.kind === "ipv4" ? "ipv4" : "mac";
    state.acl[kind] = state.acl[kind].filter((a) => a.name !== body.name);
    state.acl.bindings = state.acl.bindings.map((b) => ({ ...b, [kind === "mac" ? "macAcl" : "ipv4Acl"]: b[kind === "mac" ? "macAcl" : "ipv4Acl"] === body.name ? "" : b[kind === "mac" ? "macAcl" : "ipv4Acl"] }));
    mark();
    return { ok: true };
  }
  if (op === "add-rule") {
    const kind = body.kind === "ipv4" ? "ipv4" : "mac";
    const acl = state.acl[kind].find((a) => a.name === body.name);
    if (!acl) return { error: msg(req, "ACL inexistente.", "ACL does not exist.") };
    const action = body.action === "deny" ? "deny" : "permit";
    if (kind === "mac") {
      acl.rules.push({ action, src: body.src === "any" || !body.src ? "any" : engine.normMac(body.src), dst: body.dst === "any" || !body.dst ? "any" : engine.normMac(body.dst), vlan: Number(body.vlan) || "" });
    } else {
      acl.rules.push({
        action,
        proto: ["any", "tcp", "udp", "icmp", "ip"].includes(body.proto) ? body.proto : "any",
        src: body.src || "any",
        dst: body.dst || "any",
        srcPort: engine.clip(body.srcPort || "", 16),
        dstPort: engine.clip(body.dstPort || "", 16),
      });
    }
    mark();
    return { ok: true };
  }
  if (op === "delete-rule") {
    const kind = body.kind === "ipv4" ? "ipv4" : "mac";
    const acl = state.acl[kind].find((a) => a.name === body.name);
    if (acl) acl.rules.splice(Number(body.index), 1);
    mark();
    return { ok: true };
  }
  if (op === "bind-acl") {
    const port = String(body.port || "");
    if (!state.ports.some((p) => p.id === port)) return { error: msg(req, "Porta inexistente.", "Port does not exist.") };
    state.acl.bindings = state.acl.bindings.filter((b) => b.port !== port);
    if (body.macAcl || body.ipv4Acl) state.acl.bindings.push({ port, macAcl: body.macAcl || "", ipv4Acl: body.ipv4Acl || "" });
    mark();
    return { ok: true };
  }
  if (op === "smartport") {
    if (!state.smartport.enabled) return { error: msg(req, "Ative o Smartport antes de aplicar uma macro.", "Enable Smartport before applying a macro.") };
    const err = engine.applySmartport(state, body.ports || [], body.type, Number(body.dataVlan) || 1, Number(body.voiceVlan) || 0);
    if (err) return { error: err };
    mark();
    return { ok: true };
  }
  if (op === "copy-ports") {
    const err = engine.copyPorts(state, body.from, body.to || []);
    if (err) return { error: err };
    mark();
    return { ok: true };
  }
  if (op === "wizard") {
    if (body.hostname && /^[A-Za-z0-9][A-Za-z0-9-]{0,57}$/.test(body.hostname)) state.meta.hostname = body.hostname;
    if (body.ip && engine.isIp(body.ip) && engine.isIp(body.mask || "255.255.255.0")) {
      state.ipv4.type = "static";
      state.ipv4.ip = body.ip;
      state.ipv4.mask = body.mask || "255.255.255.0";
      state.ipv4.gateway = engine.isIp(body.gateway) ? body.gateway : "";
    }
    const ids = [];
    for (const row of body.vlans || []) {
      const id = Number(row.id);
      if (id >= 2 && id <= 4094) {
        engine.addVlans(state, [id], row.name);
        ids.push(id);
      }
    }
    const uplink = state.ports.find((p) => p.id === body.uplink);
    if (uplink && ids.length) {
      uplink.vlanMode = "trunk";
      uplink.pvid = 1;
      uplink.trunkAll = false;
      uplink.allowed = ids;
      uplink.edge = false;
    }
    if (body.password) {
      if (!complexityOk(String(body.password))) {
        return { error: msg(req, "A senha não atende à regra configurada.", "The password does not meet the configured rule.") };
      }
      const me = state.auth.users.find((u) => u.username === body.username) || state.auth.users.find((u) => u.privilege === 15);
      if (me) {
        const pw = hashPassword(String(body.password));
        me.hash = pw.hash;
        me.salt = pw.salt;
      }
    }
    engine.addLog(state, "Notice", "%WIZARD-N-APPLY: assistente de configuração aplicado");
    mark();
    return { ok: true };
  }
  if (op === "copper-test") {
    const port = state.ports.find((p) => p.id === body.port);
    if (!port) return { error: msg(req, "Porta inexistente.", "Port does not exist.") };
    if (port.media !== "copper") return { error: msg(req, "O teste de cobre só se aplica a portas GE.", "The copper test only applies to GE ports.") };
    const n = Number(String(port.id).replace(/\D/g, "")) || 1;
    return {
      ok: true,
      result: {
        port: port.id,
        status: port.cable ? "OK" : "Open",
        length: port.cable ? 8 + (n % 17) : 0,
        pairs: port.cable ? "A normal, B normal, C normal, D normal" : "A open, B open, C open, D open",
      },
    };
  }
  if (op === "ping" || op === "traceroute") {
    const host = safeHost(body.host);
    if (!host) return { error: msg(req, "Destino inválido.", "Invalid destination.") };
    const win = process.platform === "win32";
    if (op === "ping") {
      const n = Math.min(5, Math.max(1, Number(body.count) || 4));
      const args = win ? ["-n", String(n), "-w", "1000", host] : ["-c", String(n), "-W", "1", host];
      const output = await runCmd(win ? "ping" : "ping", args);
      return { ok: true, output: output || msg(req, "Sem resposta.", "No response.") };
    }
    const args = win ? ["-d", "-h", "8", "-w", "800", host] : ["-n", "-m", "8", "-w", "1", host];
    const output = await runCmd(win ? "tracert" : "traceroute", args);
    return { ok: true, output: output || msg(req, "Sem resposta.", "No response.") };
  }
  if (op === "simulate-loop") {
    const port = state.ports.find((p) => p.id === body.port);
    if (!port) return { error: msg(req, "Porta inexistente.", "Port does not exist.") };
    if (!state.loopback.enabled || !port.lbd) {
      return { error: msg(req, "Ative a detecção de loopback na global e na porta.", "Enable loopback detection globally and on the port.") };
    }
    if (state.loopback.action === "shutdown") {
      port.errDisable = "loopback";
      engine.addLog(state, "Warning", `%LBD-W-LOOP: loop detectado em ${port.id}, porta desativada`);
    } else engine.addLog(state, "Warning", `%LBD-W-LOOP: loop detectado em ${port.id}`);
    mark();
    return { ok: true };
  }
  return { error: msg(req, "Ação desconhecida.", "Unknown action.") };
}

function tickLive() {
  engine.recompute(state);
  let cpu = rates.get("cpu") ?? 12;
  cpu = Math.max(4, Math.min(68, cpu + (Math.random() - 0.5) * 6));
  rates.set("cpu", cpu);
  const ports = {};
  let poeMw = 0;
  for (const port of state.ports) {
    const prev = rates.get(port.id) || (port.oper.forwarding ? 2 + (port.id === "TE1" ? 18 : port.id === "GE12" ? 8 : 1) : 0);
    const next = port.oper.forwarding ? Math.max(0.1, Math.min(92, prev + (Math.random() - 0.48) * 4)) : 0;
    rates.set(port.id, next);
    const rx = port.oper.forwarding ? next * (0.45 + Math.random() * 0.2) : 0;
    const tx = port.oper.forwarding ? next * (0.25 + Math.random() * 0.2) : 0;
    const c = counters.get(port.id) || { rxU: 0, rxM: 0, rxB: 0, txU: 0, txM: 0, txB: 0, rxBps: 0, txBps: 0 };
    if (port.oper.forwarding) {
      const rxBytes = (rx / 100) * port.oper.speed * 125000;
      const txBytes = (tx / 100) * port.oper.speed * 125000;
      c.rxBps += rxBytes;
      c.txBps += txBytes;
      c.rxU += Math.round(rxBytes / 900);
      c.txU += Math.round(txBytes / 900);
      c.rxM += Math.round(rxBytes / 14000);
      c.txM += Math.round(txBytes / 16000);
      c.rxB += Math.round(rxBytes / 80000);
      c.txB += Math.round(txBytes / 90000);
      counters.set(port.id, c);
    }
    poeMw += port.oper.poeMw || 0;
    ports[port.id] = {
      rx: Math.round(rx * 10) / 10,
      tx: Math.round(tx * 10) / 10,
      up: port.oper.up,
      forwarding: port.oper.forwarding,
      speed: port.oper.speed,
      stp: port.oper.stpState,
      role: port.oper.stpRole,
      poe: port.oper.poe,
      poeMw: port.oper.poeMw || 0,
      err: port.errDisable || "",
      counters: c,
    };
  }
  return {
    cpu: Math.round(cpu * 10) / 10,
    mem: 41,
    temp: 41 + Math.round(Math.random() * 2),
    fan: "OK",
    uptime: Date.now() - state.runtime.bootAt,
    unsaved: !!state.unsaved,
    poeUsed: poeMw,
    poeBudget: 195000,
    ports,
  };
}

function mount(app) {
  const router = express.Router();
  router.use((req, res, next) => {
    res.setHeader("Cache-Control", "no-store");
    const open = new Set(["/login", "/session"]);
    if (open.has(req.path)) return next();
    if (!sessionUser(req)) {
      return res.status(401).json({ error: msg(req, "Sessão expirada. Entre novamente.", "Session expired. Please log in again.") });
    }
    next();
  });

  router.get("/session", (req, res) => {
    const row = sessionUser(req);
    res.json({ ok: !!row, user: row?.user || "", priv: row?.priv || 0 });
  });

  router.post("/login", (req, res) => {
    const ip = req.socket.remoteAddress || "local";
    const bucket = attempts.get(ip) || { n: 0, at: 0 };
    if (Date.now() - bucket.at > 10 * 60 * 1000) bucket.n = 0;
    if (bucket.n >= 12) {
      return res.status(429).json({ error: msg(req, "Muitas tentativas. Aguarde alguns minutos.", "Too many attempts. Wait a few minutes.") });
    }
    const username = String(req.body?.username || "");
    const password = String(req.body?.password || "");
    const user = state.auth.users.find((u) => u.username === username);
    if (!user || !verifyPassword(password, user.hash, user.salt)) {
      bucket.n += 1;
      bucket.at = Date.now();
      attempts.set(ip, bucket);
      engine.addLog(state, "Warning", `%AUTH-W-FAIL: falha de login para ${username || "(vazio)"}`);
      ciscoStore.save(state);
      return res.status(401).json({ error: msg(req, "Usuário ou senha incorretos.", "Incorrect username or password.") });
    }
    attempts.delete(ip);
    const token = crypto.randomBytes(24).toString("hex");
    sessions.set(token, { token, user: user.username, priv: user.privilege, seen: Date.now() });
    res.setHeader("Set-Cookie", `csid=${token}; HttpOnly; SameSite=Lax; Path=/switch; Max-Age=86400`);
    engine.addLog(state, "Informational", `%AUTH-I-LOGIN: ${user.username} privilégio ${user.privilege}`);
    ciscoStore.save(state);
    res.json({ ok: true, user: user.username, priv: user.privilege });
  });

  router.post("/logout", (req, res) => {
    sessions.delete(tokenOf(req));
    res.setHeader("Set-Cookie", "csid=; HttpOnly; SameSite=Lax; Path=/switch; Max-Age=0");
    res.json({ ok: true });
  });

  router.get("/config", (req, res) => {
    engine.recompute(state);
    const row = sessionUser(req);
    res.json({ ...engine.publicView(state), session: { user: row.user, priv: row.priv } });
  });

  router.put("/config", (req, res) => {
    if (!privilege(req, res)) return;
    const section = String(req.body?.section || "");
    const err = applySection(section, req.body?.data);
    if (err) return res.status(400).json({ error: err });
    mark();
    const row = sessionUser(req);
    res.json({ ok: true, unsaved: true, config: { ...engine.publicView(state), session: { user: row.user, priv: row.priv } } });
  });

  router.post("/action", async (req, res) => {
    if (!privilege(req, res)) return;
    try {
      const result = await applyAction(req, req.body || {});
      if (result.loggedOut) res.setHeader("Set-Cookie", "csid=; HttpOnly; SameSite=Lax; Path=/switch; Max-Age=0");
      if (result.error) return res.status(400).json(result);
      if (!result.config && result.ok) result.unsaved = state.unsaved;
      res.json(result);
    } catch (err) {
      res.status(500).json({ error: msg(req, "Falha ao executar a ação.", "The action failed.") });
    }
  });

  router.get("/live", (req, res) => {
    res.json(tickLive());
  });

  router.get("/backup", (req, res) => {
    const config = engine.publicView(state);
    delete config.logs;
    delete config.session;
    const body = JSON.stringify({ kind: "cisco-cbs350-simulator", pid: state.meta.pid, exportedAt: new Date().toISOString(), config }, null, 2);
    res.setHeader("Content-Type", "application/json");
    res.setHeader("Content-Disposition", "attachment; filename=startup-config.json");
    res.send(body);
  });

  router.post("/restore", (req, res) => {
    if (!privilege(req, res)) return;
    const incoming = req.body?.config || req.body;
    if (!incoming || incoming.kind === "cisco-cbs350-simulator" && !incoming.config) {
      return res.status(400).json({ error: msg(req, "Arquivo de backup inválido.", "Invalid backup file.") });
    }
    const config = incoming.config || incoming;
    if (!config.meta || !config.ports) return res.status(400).json({ error: msg(req, "Arquivo de backup inválido.", "Invalid backup file.") });
    const users = state.auth.users;
    const boot = state.runtime;
    const startup = state.startup;
    for (const key of engine.PERSIST) {
      if (key === "auth" || key === "flashLogs") continue;
      if (config[key] !== undefined) state[key] = clone(config[key]);
    }
    state.auth.users = users;
    state.runtime = boot;
    state.startup = startup;
    state.unsaved = true;
    engine.addLog(state, "Notice", "%SYS-N-RESTORE: backup aplicado à running-config");
    commit();
    res.json({ ok: true, config: engine.publicView(state) });
  });

  app.use("/switch/api", router);
  const dir = path.join(__dirname, "..", "..", "public", "switch");
  app.use("/switch", express.static(dir, {
    index: "index.html",
    etag: false,
    maxAge: 0,
    setHeaders(res) { res.setHeader("Cache-Control", "no-store"); },
  }));
}

module.exports = { mount };

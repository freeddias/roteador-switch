const crypto = require("crypto");
const path = require("path");
const { execFile } = require("child_process");
const express = require("express");
const store = require("./store");

const PORT = Number(process.env.PORT) || 3000;
const SECRET = crypto.randomBytes(32);
const sessions = new Map();
const attempts = new Map();
let state = store.load();
const rates = new Map();

const SECTIONS = new Set([
  "meta", "operationMode", "internet", "ipv6", "lan", "dhcp", "iptv", "ddns",
  "routes", "wireless", "multiNetworks", "schedules", "wps", "radio", "guest",
  "iot", "usb", "easymesh", "meshDevices", "homeshield", "qos", "security",
  "nat", "vpn", "system", "clients", "ports", "auth",
]);

function msg(req, pt, en) {
  return req.headers["x-lang"] === "en" ? en : pt;
}

function tokenOf(req) {
  const raw = req.headers.cookie || "";
  const m = raw.match(/(?:^|;\s*)sid=([^;]+)/);
  return m ? decodeURIComponent(m[1]) : "";
}

function sessionUser(req) {
  const token = tokenOf(req);
  const row = sessions.get(token);
  if (!row) return null;
  if (row.exp < Date.now()) {
    sessions.delete(token);
    return null;
  }
  return row;
}

function setSession(res) {
  const token = crypto.randomBytes(24).toString("hex");
  sessions.set(token, { exp: Date.now() + 24 * 3600 * 1000 });
  res.setHeader("Set-Cookie", `sid=${token}; HttpOnly; SameSite=Lax; Path=/; Max-Age=86400`);
}

function clearSession(res, req) {
  sessions.delete(tokenOf(req));
  res.setHeader("Set-Cookie", "sid=; HttpOnly; SameSite=Lax; Path=/; Max-Age=0");
}

function clearAllSessions() {
  sessions.clear();
}

function clientIp(req) {
  return req.socket.remoteAddress || "local";
}

function isIPv4(value) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(String(value || ""));
  return !!m && m.slice(1).every((n) => Number(n) <= 255);
}

function safeHost(value) {
  const host = String(value || "").trim();
  if (!host || host.length > 253 || !/^[a-zA-Z0-9.\-:]+$/.test(host)) return null;
  return host;
}

function answerHash(answer) {
  return crypto.scryptSync(String(answer || "").trim().toLowerCase(), state.auth.answerSalt, 32).toString("hex");
}

function jitter(id, base, online) {
  if (!online) return 0;
  const prev = rates.get(id) ?? base;
  const next = Math.max(0, prev + (Math.random() - 0.45) * (base * 0.25 + 40));
  rates.set(id, next);
  return Math.round(next);
}

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "3mb" }));

app.use("/api", (req, res, next) => {
  res.setHeader("Cache-Control", "no-store");
  const open = new Set(["/login", "/recover", "/recover-info", "/session"]);
  if (open.has(req.path)) return next();
  if (!sessionUser(req)) {
    return res.status(401).json({ error: msg(req, "Sessão expirada. Entre novamente.", "Session expired. Please log in again.") });
  }
  next();
});

app.get("/api/recover-info", (req, res) => {
  res.json({
    recovery: !!state.auth.recoveryEnabled,
    questions: (state.auth.questions || []).map((q) => q.q),
  });
});

app.get("/api/session", (req, res) => {
  res.json({ ok: !!sessionUser(req) });
});

app.post("/api/login", (req, res) => {
  const ip = clientIp(req);
  const bucket = attempts.get(ip) || { n: 0, at: 0 };
  if (Date.now() - bucket.at > 10 * 60 * 1000) bucket.n = 0;
  if (bucket.n >= 12) {
    return res.status(429).json({ error: msg(req, "Muitas tentativas. Aguarde alguns minutos.", "Too many attempts. Wait a few minutes.") });
  }
  const password = req.body?.password || "";
  if (!store.verifyPassword(password, state.auth.passwordHash, state.auth.passwordSalt)) {
    bucket.n += 1;
    bucket.at = Date.now();
    attempts.set(ip, bucket);
    return res.status(401).json({ error: msg(req, "Senha incorreta.", "Incorrect password.") });
  }
  attempts.delete(ip);
  setSession(res);
  store.addLog(state, "System", "INFO", "Login na página de gerenciamento.");
  store.save(state);
  res.json({ ok: true, config: store.publicView(state) });
});

app.post("/api/logout", (req, res) => {
  clearSession(res, req);
  res.json({ ok: true });
});

app.post("/api/recover", (req, res) => {
  const { answers, code, password } = req.body || {};
  if (!password || String(password).length < 6 || String(password).length > 32) {
    return res.status(400).json({ error: msg(req, "A senha deve ter de 6 a 32 caracteres.", "Password must be 6 to 32 characters.") });
  }
  const questions = state.auth.questions || [];
  if (questions.length) {
    const given = Array.isArray(answers) ? answers : [];
    const ok = questions.every((q, i) => {
      const hashed = answerHash(given[i] || "");
      try {
        return crypto.timingSafeEqual(Buffer.from(hashed, "hex"), Buffer.from(q.a, "hex"));
      } catch {
        return false;
      }
    });
    if (!ok) return res.status(401).json({ error: msg(req, "Respostas incorretas.", "Incorrect answers.") });
  } else if (state.auth.recoveryEnabled && state.auth.resetCode) {
    if (String(code || "") !== state.auth.resetCode) {
      return res.status(401).json({ error: msg(req, "Código de recuperação inválido.", "Invalid recovery code.") });
    }
  } else if (state.auth.recoveryEnabled) {
    state.auth.resetCode = String(Math.floor(100000 + Math.random() * 900000));
    store.addLog(state, "System", "INFO", "Código de recuperação de senha gerado (simulação local).");
    store.save(state);
    return res.json({
      ok: true,
      needCode: true,
      hint: msg(
        req,
        "Em um roteador real o código iria por e-mail. Neste simulador, use o código exibido.",
        "On a real router this code would be emailed. In this simulator, use the code shown."
      ),
      code: state.auth.resetCode,
    });
  } else {
    return res.status(400).json({
      error: msg(
        req,
        "Recuperação desativada. Restaure o padrão de fábrica se esqueceu a senha.",
        "Recovery is disabled. Factory-reset the router if you forgot the password."
      ),
    });
  }
  const pw = store.hashPassword(String(password));
  state.auth.passwordHash = pw.hash;
  state.auth.passwordSalt = pw.salt;
  state.auth.resetCode = "";
  clearAllSessions();
  store.addLog(state, "System", "WARNING", "Senha de administrador redefinida.");
  store.save(state);
  res.json({ ok: true });
});

app.get("/api/config", (req, res) => {
  res.json(store.publicView(state));
});

app.put("/api/config", (req, res) => {
  const { section, data } = req.body || {};
  if (!SECTIONS.has(section)) {
    return res.status(400).json({ error: msg(req, "Seção inválida.", "Invalid section.") });
  }
  if (section === "auth") {
    const next = { ...state.auth, ...data };
    ["passwordHash", "passwordSalt", "answerSalt", "questions", "resetCode"].forEach((key) => {
      next[key] = state.auth[key];
    });
    state.auth = next;
  } else if (section === "meta") {
    const lang = data?.language === "en" ? "en" : "pt";
    state.meta.language = lang;
    if (typeof data?.quickSetupDone === "boolean") state.meta.quickSetupDone = data.quickSetupDone;
  } else if (section === "operationMode") {
    if (data !== "router" && data !== "ap") {
      return res.status(400).json({ error: msg(req, "Modo inválido.", "Invalid mode.") });
    }
    state.operationMode = data;
  } else if (section === "lan") {
    if (!isIPv4(data?.ip) || !isIPv4(data?.mask)) {
      return res.status(400).json({ error: msg(req, "Endereço IP ou máscara inválidos.", "Invalid IP address or subnet mask.") });
    }
    state.lan = { ...state.lan, ...data, ip: data.ip, mask: data.mask };
    state.dhcp.gateway = data.ip;
  } else if (Array.isArray(state[section])) {
    if (!Array.isArray(data)) return res.status(400).json({ error: msg(req, "Formato inválido.", "Invalid format.") });
    state[section] = data;
  } else if (data && typeof data === "object") {
    state[section] = data;
  } else {
    return res.status(400).json({ error: msg(req, "Formato inválido.", "Invalid format.") });
  }
  const labels = {
    internet: "Internet", wireless: "Wireless", guest: "Rede de convidados", security: "Segurança",
    nat: "Encaminhamento NAT", vpn: "VPN", system: "Sistema", dhcp: "DHCP", ipv6: "IPv6",
  };
  store.addLog(state, "System", "INFO", `Configuração atualizada: ${labels[section] || section}.`);
  store.save(state);
  res.json(store.publicView(state));
});

app.get("/api/live", (req, res) => {
  const clients = state.clients.map((c) => ({
    id: c.id,
    down: jitter(c.id + "d", c.down || 500, c.online && !c.blocked),
    up: jitter(c.id + "u", c.up || 80, c.online && !c.blocked),
    online: c.online && !c.blocked,
  }));
  const wanDown = clients.reduce((s, c) => s + c.down, 0) / 1000;
  const wanUp = clients.reduce((s, c) => s + c.up, 0) / 1000;
  const boot = new Date(state.meta.bootTime).getTime();
  res.json({
    uptime: Math.max(0, Math.floor((Date.now() - boot) / 1000)),
    cpu: Math.round(8 + Math.random() * 18),
    mem: Math.round(34 + Math.random() * 8),
    wanDown: Math.round(wanDown * 10) / 10,
    wanUp: Math.round(wanUp * 10) / 10,
    clients,
  });
});

app.get("/api/backup", (req, res) => {
  const dump = store.clone(state);
  delete dump.auth.resetCode;
  res.setHeader("Content-Type", "application/json");
  res.setHeader("Content-Disposition", "attachment; filename=archer-be550-backup.json");
  res.send(JSON.stringify(dump, null, 2));
});

app.post("/api/restore", (req, res) => {
  const incoming = req.body?.config;
  if (!incoming || typeof incoming !== "object" || !incoming.meta || !incoming.internet) {
    return res.status(400).json({ error: msg(req, "Arquivo de backup inválido.", "Invalid backup file.") });
  }
  const current = state;
  state = incoming;
  store.fill(state, require("./defaultState").baseState());
  if (!state.auth.passwordHash || !state.auth.passwordSalt) {
    state.auth.passwordHash = current.auth.passwordHash;
    state.auth.passwordSalt = current.auth.passwordSalt;
  }
  if (!state.auth.answerSalt) state.auth.answerSalt = current.auth.answerSalt || require("crypto").randomBytes(16).toString("hex");
  store.addLog(state, "System", "WARNING", "Configuração restaurada a partir de um backup.");
  store.save(state);
  clearAllSessions();
  res.json({ ok: true, loggedOut: true });
});

app.post("/api/password", (req, res) => {
  const { oldPassword, password, answers, via } = req.body || {};
  if (!password || String(password).length < 6 || String(password).length > 32) {
    return res.status(400).json({ error: msg(req, "A senha deve ter de 6 a 32 caracteres.", "Password must be 6 to 32 characters.") });
  }
  if (via === "questions") {
    const questions = state.auth.questions || [];
    if (!questions.length) return res.status(400).json({ error: msg(req, "Nenhuma pergunta de segurança.", "No security questions.") });
    const given = Array.isArray(answers) ? answers : [];
    const ok = questions.every((q, i) => answerHash(given[i] || "") === q.a);
    if (!ok) return res.status(401).json({ error: msg(req, "Respostas incorretas.", "Incorrect answers.") });
  } else if (!store.verifyPassword(oldPassword || "", state.auth.passwordHash, state.auth.passwordSalt)) {
    return res.status(401).json({ error: msg(req, "Senha atual incorreta.", "Current password is incorrect.") });
  }
  const pw = store.hashPassword(String(password));
  state.auth.passwordHash = pw.hash;
  state.auth.passwordSalt = pw.salt;
  store.addLog(state, "System", "WARNING", "Senha de administrador alterada.");
  store.save(state);
  res.json({ ok: true });
});

app.post("/api/questions", (req, res) => {
  const { password, questions } = req.body || {};
  if (!store.verifyPassword(password || "", state.auth.passwordHash, state.auth.passwordSalt)) {
    return res.status(401).json({ error: msg(req, "Senha de administrador incorreta.", "Incorrect admin password.") });
  }
  if (!Array.isArray(questions) || questions.length < 2) {
    return res.status(400).json({ error: msg(req, "Defina pelo menos duas perguntas.", "Set at least two questions.") });
  }
  state.auth.questions = questions.slice(0, 3).map((q) => ({ q: String(q.q || "").slice(0, 80), a: answerHash(q.a || "") }));
  store.addLog(state, "System", "INFO", "Perguntas de segurança atualizadas.");
  store.save(state);
  res.json(store.publicView(state));
});

app.post("/api/cloud/signup", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 6) {
    return res.status(400).json({ error: msg(req, "E-mail ou senha inválidos (mínimo 6 caracteres).", "Invalid email or password (6 characters minimum).") });
  }
  if ((state.cloud.users || []).some((u) => u.email === email)) {
    return res.status(400).json({ error: msg(req, "Este TP-Link ID já existe neste roteador.", "This TP-Link ID already exists on this router.") });
  }
  const pw = store.hashPassword(password);
  const role = (state.cloud.users || []).some((u) => u.role === "admin") ? "user" : "admin";
  state.cloud.users.push({ email, role, hash: pw.hash, salt: pw.salt });
  state.cloud.loggedIn = true;
  state.cloud.email = email;
  store.addLog(state, "System", "INFO", `TP-Link ID vinculado: ${email} (${role}).`);
  store.save(state);
  res.json(store.publicView(state));
});

app.post("/api/cloud/login", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = (state.cloud.users || []).find((u) => u.email === email);
  if (!user || !store.verifyPassword(password, user.hash, user.salt)) {
    return res.status(401).json({ error: msg(req, "TP-Link ID ou senha incorretos.", "Incorrect TP-Link ID or password.") });
  }
  state.cloud.loggedIn = true;
  state.cloud.email = email;
  store.save(state);
  res.json(store.publicView(state));
});

app.post("/api/cloud/logout", (req, res) => {
  state.cloud.loggedIn = false;
  state.cloud.email = "";
  store.save(state);
  res.json(store.publicView(state));
});

app.post("/api/cloud/add-user", (req, res) => {
  const me = (state.cloud.users || []).find((u) => u.email === state.cloud.email);
  if (!me || me.role !== "admin") {
    return res.status(403).json({ error: msg(req, "Apenas o administrador pode adicionar IDs.", "Only the admin can add IDs.") });
  }
  const email = String(req.body?.email || "").trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ error: msg(req, "E-mail inválido.", "Invalid email.") });
  }
  if ((state.cloud.users || []).some((u) => u.email === email)) {
    return res.status(400).json({ error: msg(req, "ID já vinculado.", "ID already bound.") });
  }
  const pw = store.hashPassword(crypto.randomBytes(8).toString("hex"));
  state.cloud.users.push({ email, role: "user", hash: pw.hash, salt: pw.salt });
  store.addLog(state, "System", "INFO", `Usuário TP-Link ID adicionado: ${email}.`);
  store.save(state);
  res.json(store.publicView(state));
});

app.post("/api/cloud/remove-user", (req, res) => {
  const me = (state.cloud.users || []).find((u) => u.email === state.cloud.email);
  if (!me || me.role !== "admin") {
    return res.status(403).json({ error: msg(req, "Apenas o administrador pode remover IDs.", "Only the admin can remove IDs.") });
  }
  const email = String(req.body?.email || "").toLowerCase();
  if (email === me.email) return res.status(400).json({ error: msg(req, "O administrador não pode se desvincular por aqui.", "The admin cannot unbind itself here.") });
  state.cloud.users = state.cloud.users.filter((u) => u.email !== email);
  store.save(state);
  res.json(store.publicView(state));
});

app.post("/api/cloud/unbind", (req, res) => {
  state.cloud = { loggedIn: false, email: "", users: [] };
  store.addLog(state, "System", "WARNING", "TP-Link ID desvinculado do roteador.");
  store.save(state);
  res.json(store.publicView(state));
});

function runCmd(bin, args) {
  return new Promise((resolve) => {
    execFile(bin, args, { timeout: 25000, windowsHide: true }, (err, stdout, stderr) => {
      resolve((stdout || "") + (stderr || "") + (err && !stdout ? `\n${err.message}` : ""));
    });
  });
}

app.post("/api/action", async (req, res) => {
  const body = req.body || {};
  const action = body.action;
  try {
    if (action === "reboot") {
      state.meta.bootTime = new Date().toISOString();
      store.addLog(state, "System", "WARNING", "Roteador reiniciado.");
      store.save(state);
      if (!body.keepSession) clearAllSessions();
      return res.json({ ok: true, config: store.publicView(state), loggedOut: !body.keepSession });
    }
    if (action === "factory") {
      const keepPassword = !!body.keepPassword;
      const hash = state.auth.passwordHash;
      const salt = state.auth.passwordSalt;
      state = store.createDefaultState();
      if (keepPassword) {
        state.auth.passwordHash = hash;
        state.auth.passwordSalt = salt;
      }
      state.meta.bootTime = new Date().toISOString();
      store.addLog(state, "System", "WARNING", keepPassword ? "Restauração parcial concluída." : "Restauração de fábrica concluída.");
      store.save(state);
      clearAllSessions();
      return res.json({ ok: true, loggedOut: true });
    }
    if (action === "renew" || action === "release") {
      if (action === "release") {
        state.internet.connected = false;
        state.internet.ip = "0.0.0.0";
        store.addLog(state, "DHCP", "INFO", "Endereço WAN liberado.");
      } else {
        const last = 20 + Math.floor(Math.random() * 180);
        state.internet.connected = true;
        state.internet.ip = `177.23.48.${last}`;
        state.internet.onlineSince = new Date().toISOString();
        store.addLog(state, "DHCP", "INFO", `Endereço WAN renovado: ${state.internet.ip}.`);
      }
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "connect" || action === "disconnect") {
      state.internet.connected = action === "connect";
      if (state.internet.connected) state.internet.onlineSince = new Date().toISOString();
      store.addLog(state, "System", "INFO", state.internet.connected ? "Conexão de Internet estabelecida." : "Conexão de Internet encerrada.");
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "firmware-check") {
      const same = state.meta.firmware === state.meta.latestFirmware;
      return res.json({ update: !same, latest: state.meta.latestFirmware, current: state.meta.firmware });
    }
    if (action === "firmware-update") {
      state.meta.firmware = body.version || state.meta.latestFirmware || state.meta.firmware;
      state.meta.latestFirmware = state.meta.firmware;
      state.meta.bootTime = new Date().toISOString();
      store.addLog(state, "System", "WARNING", `Firmware atualizado para ${state.meta.firmware}.`);
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "diag") {
      const host = safeHost(body.host);
      if (!host) return res.status(400).json({ error: msg(req, "Informe um IP ou domínio válido.", "Enter a valid IP or domain.") });
      const tool = body.tool === "traceroute" ? "traceroute" : "ping";
      let output = "";
      if (process.platform === "win32") {
        if (tool === "ping") {
          const count = Math.min(10, Math.max(1, Number(body.count) || 4));
          const size = Math.min(1472, Math.max(1, Number(body.size) || 64));
          output = await runCmd("ping", ["-n", String(count), "-l", String(size), "-w", "1000", host]);
        } else {
          const ttl = Math.min(20, Math.max(1, Number(body.ttl) || 15));
          output = await runCmd("tracert", ["-d", "-h", String(ttl), "-w", "800", host]);
        }
      } else if (tool === "ping") {
        const count = Math.min(10, Math.max(1, Number(body.count) || 4));
        output = await runCmd("ping", ["-c", String(count), "-W", "1", host]);
      } else {
        const ttl = Math.min(20, Math.max(1, Number(body.ttl) || 15));
        output = await runCmd("traceroute", ["-n", "-m", String(ttl), "-w", "1", host]);
      }
      store.addLog(state, "System", "INFO", `Diagnóstico ${tool} para ${host}.`);
      store.save(state);
      return res.json({ output: output.trim() || msg(req, "Sem resposta.", "No response.") });
    }
    if (action === "wps") {
      if (body.method === "pin") {
        const pin = String(body.pin || "");
        if (!/^\d{8}$/.test(pin)) return res.status(400).json({ error: msg(req, "O PIN deve ter 8 dígitos.", "PIN must be 8 digits.") });
      }
      if (body.method === "new-pin") {
        state.wps.pin = String(Math.floor(10000000 + Math.random() * 90000000));
        store.save(state);
        return res.json(store.publicView(state));
      }
      const id = "wps" + Date.now().toString(36);
      state.clients.unshift({
        id,
        name: "Dispositivo-WPS",
        ip: "192.168.0.150",
        mac: "F4:F2:6D:" + crypto.randomBytes(3).toString("hex").toUpperCase().match(/../g).join(":"),
        conn: "5",
        rssi: -52,
        online: true,
        blocked: false,
        guest: false,
        iot: false,
        down: 1500,
        up: 240,
        limit: false,
        limitDown: 0,
        limitUp: 0,
        vendor: "WPS",
      });
      store.addLog(state, "Wireless", "INFO", body.method === "pin" ? "Cliente conectado via PIN do WPS." : "Cliente conectado via botão WPS.");
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "wg-key") {
      state.vpn.wireguard.privateKey = crypto.randomBytes(32).toString("base64");
      state.vpn.wireguard.publicKey = crypto.randomBytes(32).toString("base64");
      store.addLog(state, "System", "INFO", "Par de chaves WireGuard renovado.");
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "ovpn-cert") {
      state.vpn.openvpn.cert = true;
      state.vpn.openvpn.certAt = new Date().toISOString();
      store.addLog(state, "System", "INFO", "Certificado OpenVPN gerado.");
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "eject-usb") {
      state.usb.inserted = false;
      state.ports = state.ports.map((p) => (p.name.startsWith("USB") ? { ...p, up: false, speed: "—" } : p));
      store.addLog(state, "System", "INFO", "Dispositivo USB removido com segurança.");
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "insert-usb") {
      state.usb.inserted = true;
      state.ports = state.ports.map((p) => (p.name.startsWith("USB") ? { ...p, up: true, speed: "USB" } : p));
      store.addLog(state, "System", "INFO", "Dispositivo USB detectado.");
      store.save(state);
      return res.json(store.publicView(state));
    }
    if (action === "mail-log") {
      store.addLog(state, "System", "INFO", `Log enviado (simulação) para ${state.system.logMail.to || "caixa não configurada"}.`);
      store.save(state);
      return res.json({ ok: true, config: store.publicView(state) });
    }
    return res.status(400).json({ error: msg(req, "Ação desconhecida.", "Unknown action.") });
  } catch (err) {
    return res.status(500).json({ error: err.message || "Erro interno." });
  }
});

app.get("/api/openvpn", (req, res) => {
  const ov = state.vpn.openvpn;
  const text = [
    "# Simulação Archer BE550 — certificado fictício, não estabelece um túnel real",
    "client",
    `proto ${String(ov.proto || "UDP").toLowerCase()}`,
    `dev ${String(ov.iface || "TUN").toLowerCase()}`,
    `remote ${state.internet.ip || "0.0.0.0"} ${ov.port || 1194}`,
    "resolv-retry infinite",
    "nobind",
    "persist-key",
    "persist-tun",
    "remote-cert-tls server",
    "cipher AES-256-GCM",
    "verb 3",
    "<ca>",
    "-----BEGIN CERTIFICATE-----",
    "U0lNVUxBRE8gQVJDSEVSIEJFNTUwIENBIC0gTkFPIFJFQUwgQ0VSVElGSUNBRE8=",
    "-----END CERTIFICATE-----",
    "</ca>",
    "<cert>",
    "-----BEGIN CERTIFICATE-----",
    "U0lNVUxBRE8gQ0xJRU5U",
    "-----END CERTIFICATE-----",
    "</cert>",
    "<key>",
    "-----BEGIN PRIVATE KEY-----",
    "U0lNVUxBRE8gS0VZ",
    "-----END PRIVATE KEY-----",
    "</key>",
  ].join("\n");
  res.setHeader("Content-Type", "application/x-openvpn-profile");
  res.setHeader("Content-Disposition", "attachment; filename=archer-be550.ovpn");
  res.send(text);
});

app.get("/api/wireguard/:id", (req, res) => {
  const acc = (state.vpn.wireguard.accounts || []).find((a) => a.id === req.params.id);
  if (!acc) return res.status(404).end();
  const wg = state.vpn.wireguard;
  const text = [
    "# Simulação WireGuard Archer BE550",
    "[Interface]",
    `PrivateKey = ${acc.privateKey || "SIMULADO"}`,
    `Address = ${acc.address}`,
    acc.psk ? `PresharedKey = ${acc.psk}` : "",
    "",
    "[Peer]",
    `PublicKey = ${wg.publicKey || "SIMULADO"}`,
    `Endpoint = ${state.internet.ip || "0.0.0.0"}:${wg.port}`,
    `AllowedIPs = ${acc.allowedClient || "0.0.0.0/0"}`,
    `PersistentKeepalive = ${wg.keepalive || 25}`,
  ].filter(Boolean).join("\n");
  res.setHeader("Content-Type", "text/plain");
  res.setHeader("Content-Disposition", `attachment; filename=${acc.user || "wireguard"}.conf`);
  res.send(text);
});

require("./cisco/routes").mount(app);

const publicDir = path.join(__dirname, "..", "public");
app.use(express.static(publicDir));
app.get("*", (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  res.sendFile(path.join(publicDir, "index.html"));
});

app.listen(PORT, () => {
  console.log(`Simulador TP-Link Archer BE550 em http://localhost:${PORT}`);
  console.log("Senha inicial: admin");
  console.log(`Simulador Cisco CBS350 em http://localhost:${PORT}/switch`);
  console.log("Usuário inicial: cisco   senha: cisco");
});

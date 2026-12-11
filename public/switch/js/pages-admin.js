import { api } from "./api.js";
import { t } from "./i18n.js";
import { page, esc, field, opts, card, applyBtn, crumbs, table, tools, btn, modal, formObj, confirmBox } from "./ui.js";

function head(title) {
  return `${crumbs([t("Administração", "Administration"), title])}<h1>${esc(title)}</h1>`;
}

page("sys", (ctx) => {
  const m = ctx.state.meta;
  const svc = ctx.state.system.services;
  return `${head(t("Configurações do sistema", "System Settings"))}
    ${card(t("Sistema", "System"), `<form id="f">
      ${field(t("Nome do host", "Hostname"), `<input name="hostname" value="${esc(m.hostname)}" maxlength="58">`)}
      ${field(t("Local", "Location"), `<input name="location" value="${esc(m.location)}">`)}
      ${field(t("Contato", "Contact"), `<input name="contact" value="${esc(m.contact)}">`)}
      ${field("Jumbo Frames", `<input type="checkbox" name="jumbo" ${m.jumbo ? "checked" : ""}> ${esc(t("Ativar", "Enable"))}`)}
      ${field(t("Tamanho do quadro", "Frame size"), `<input name="jumboSize" type="number" min="1522" max="10240" value="${m.jumboSize}">`, "1522–10240")}
      ${field("Telnet", `<input type="checkbox" name="telnet" ${svc.telnet ? "checked" : ""}>`)}
      ${field("SSH", `<input type="checkbox" name="ssh" ${svc.ssh ? "checked" : ""}>`)}
      ${field("HTTP", `<input type="checkbox" name="http" ${svc.http ? "checked" : ""}>`)}
      ${field("HTTPS", `<input type="checkbox" name="https" ${svc.https ? "checked" : ""}>`)}
      <p class="note">${esc(t("Este simulador permanece em HTTP local. As caixas apenas guardam a configuração, como no switch.", "This simulator stays on local HTTP. The checkboxes only store the setting, as they would on the switch."))}</p>
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    data.jumboSize = Number(data.jumboSize);
    await ctx.save("meta", data);
  };
});

page("users", (ctx) => {
  const rows = ctx.state.auth.users.map((u) => `<tr><td><input type="radio" name="sel" value="${esc(u.username)}"></td><td>${esc(u.username)}</td><td>${u.privilege === 15 ? "Read/Write (15)" : "Read-Only (1)"}</td></tr>`);
  return `${head(t("Contas de usuário", "User Accounts"))}
    ${card(t("Complexidade da senha", "Password complexity"), `<form id="cx">
      ${field(t("Regras", "Rules"), `<input type="checkbox" name="passwordComplexity" ${ctx.state.system.passwordComplexity ? "checked" : ""}> ${esc(t("Exigir 8 caracteres, com letra e número", "Require 8 characters, with a letter and a number"))}`)}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Usuários", "Users"), `
      ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("edit", t("Editar", "Edit"))}${btn("del", t("Excluir", "Delete"))}`)}
      ${table(["", t("Usuário", "Username"), t("Privilégio", "Privilege")], rows)}
    `)}`;
}, (root, ctx) => {
  root.querySelector("#cx").onsubmit = async (e) => {
    e.preventDefault();
    await ctx.save("accounts", { passwordComplexity: !!formObj(e.target).passwordComplexity });
  };
  const chosen = () => root.querySelector('input[name="sel"]:checked')?.value;
  const form = (user) => `
    ${field(t("Usuário", "Username"), user ? `<input value="${esc(user.username)}" disabled>` : `<input name="username">`)}
    ${field(t("Senha", "Password"), `<input name="password" type="password" ${user ? "" : "required"}>`, user ? esc(t("Em branco mantém a senha atual.", "Leave blank to keep the current password.")) : "")}
    ${field(t("Privilégio", "Privilege"), `<select name="privilege">${opts([["15", "Read/Write (15)"], ["1", "Read-Only (1)"]], user ? String(user.privilege) : "15")}</select>`)}`;
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal(t("Adicionar usuário", "Add User"), form(null), async (el) => {
      const data = formObj(el);
      const res = await ctx.act({ op: "add-user", username: data.username, password: data.password, privilege: Number(data.privilege) });
      return !res.error;
    });
  };
  root.querySelector("#edit").onclick = () => {
    const name = chosen();
    const user = ctx.state.auth.users.find((u) => u.username === name);
    if (!user || !ctx.can) return;
    modal(t("Editar usuário", "Edit User"), form(user), async (el) => {
      const data = formObj(el);
      const res = await ctx.act({ op: "edit-user", username: name, password: data.password, privilege: Number(data.privilege) });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const name = chosen();
    if (!name || !ctx.can) return;
    if (!(await confirmBox(t("Excluir", "Delete"), name))) return;
    await ctx.act({ op: "delete-user", username: name });
  };
});

page("timeout", (ctx) => `${head(t("Tempo ocioso da sessão", "Idle Session Timeout"))}
  ${card(t("Sessão", "Session"), `<form id="f">
    ${field(t("Minutos", "Minutes"), `<input name="idleTimeout" type="number" min="1" max="60" value="${ctx.state.system.idleTimeout}">`, esc(t("Padrão de fábrica: 10.", "Factory default: 10.")))}
    ${applyBtn(ctx.can)}
  </form>`)}`, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    await ctx.save("timeout", { idleTimeout: Number(formObj(e.target).idleTimeout) });
  };
});

page("time", (ctx) => {
  const tm = ctx.state.system.time;
  const zones = ["America/Sao_Paulo", "America/Manaus", "America/Fortaleza", "America/New_York", "Europe/Lisbon", "Europe/London", "UTC"];
  return `${head(t("Hora do sistema", "System Time"))}
    ${card("SNTP", `<form id="f">
      ${field(t("Origem", "Source"), `<select name="source">${opts([["sntp", "SNTP"], ["manual", t("Manual (relógio deste computador)", "Manual (this computer's clock)")]], tm.source)}</select>`)}
      ${field(t("Fuso horário", "Time Zone"), `<select name="zone">${opts(zones.map((z) => [z, z]), tm.zone)}</select>`)}
      ${field(t("Servidor SNTP 1", "SNTP server 1"), `<input name="server1" value="${esc(tm.servers?.[0] || "")}">`)}
      ${field(t("Servidor SNTP 2", "SNTP server 2"), `<input name="server2" value="${esc(tm.servers?.[1] || "")}">`)}
      ${field(t("Intervalo (min)", "Interval (min)"), `<input name="interval" type="number" min="1" max="1440" value="${tm.interval}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    data.interval = Number(data.interval);
    await ctx.save("time", data);
  };
});

page("syslog", (ctx) => {
  const log = ctx.state.system.log;
  const levels = ["Emergency", "Alert", "Critical", "Error", "Warning", "Notice", "Informational", "Debug"].map((lv) => [lv, lv]);
  return `${head(t("Configurações de log", "Log Settings"))}
    ${card(t("Log", "Log"), `<form id="f">
      ${field("RAM", `<select name="ramLevel">${opts(levels, log.ramLevel)}</select>`)}
      ${field("Flash", `<select name="flashLevel">${opts(levels, log.flashLevel)}</select>`)}
      ${field("Syslog", `<input type="checkbox" name="syslog" ${log.syslog ? "checked" : ""}> ${esc(t("Enviar a um servidor", "Send to a server"))}`)}
      ${field(t("Servidor", "Server"), `<input name="syslogIp" value="${esc(log.syslogIp)}">`)}
      ${field("UDP", `<input name="syslogPort" type="number" value="${log.syslogPort}">`)}
      ${field("Facility", `<input name="facility" value="${esc(log.facility)}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    data.syslogPort = Number(data.syslogPort);
    await ctx.save("log", data);
  };
});

page("files", (ctx) => `${head(t("Operações de arquivo", "File Operations"))}
  ${card(t("Copiar/Salvar", "Copy/Save"), `<form id="f">
    ${field(t("Origem", "Source"), `<select name="src">${opts([["running", "Running Configuration"], ["startup", "Startup Configuration"]], "running")}</select>`)}
    ${field(t("Destino", "Destination"), `<select name="dst">${opts([["startup", "Startup Configuration"], ["running", "Running Configuration"]], "startup")}</select>`)}
    <p class="note">${esc(t("Copiar a inicialização para a execução descarta o que ainda não foi salvo.", "Copying startup to running discards unsaved changes."))}</p>
    ${applyBtn(ctx.can)}
  </form>`)}
  ${card(t("Backup e restauração", "Backup and Restore"), `
    <p class="note">${esc(t("O arquivo não inclui hashes de senha. A restauração entra na configuração em execução.", "The file does not include password hashes. Restore is applied to the running configuration."))}</p>
    ${tools(`${btn("down", t("Baixar running-config", "Download running-config"))}${btn("up", t("Restaurar arquivo", "Restore file"))}`)}
    <input id="file" type="file" accept="application/json,.json" hidden>
  `)}`, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    await ctx.act({ op: "copy", src: data.src, dst: data.dst });
  };
  root.querySelector("#down").onclick = () => { window.location.href = "/switch/api/backup"; };
  root.querySelector("#up").onclick = () => { if (ctx.can) root.querySelector("#file").click(); };
  root.querySelector("#file").onchange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const config = JSON.parse(await file.text());
      const res = await api.restore(config.config || config);
      if (res.error) return;
      await ctx.refresh();
    } catch {
      /* o banner de erro fica a cargo do refresh */
    }
  };
});

page("reboot", (ctx) => `${head(t("Reiniciar", "Reboot"))}
  ${card(t("Reiniciar", "Reboot"), `<form id="f">
    ${field(t("Salvar", "Save"), `<input type="checkbox" name="save" checked> ${esc(t("Gravar a configuração em execução antes de reiniciar", "Write the running configuration before reboot"))}`)}
    ${field(t("Padrão de fábrica", "Factory defaults"), `<input type="checkbox" name="factory"> ${esc(t("Restaurar cisco / cisco e apagar a configuração", "Restore cisco / cisco and erase the configuration"))}`)}
    ${applyBtn(ctx.can)}
  </form>`)}`, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    const text = data.factory
      ? t("Isso apaga a configuração e volta ao padrão de fábrica.", "This erases the configuration and returns to factory defaults.")
      : t("O switch vai reiniciar. Sem salvar, a execução volta à configuração de inicialização.", "The switch will reboot. Without saving, running config returns to startup config.");
    if (!(await confirmBox(t("Reiniciar", "Reboot"), text))) return;
    await ctx.act({ op: "reboot", save: !!data.save && !data.factory, factory: !!data.factory });
  };
});

page("console", (ctx) => {
  const c = ctx.state.console;
  return `${head(t("Console", "Console Settings"))}
    ${card(t("Porta de console", "Console port"), `<form id="f">
      ${field("Baud", `<select name="baud">${opts([9600, 19200, 38400, 57600, 115200].map((n) => [n, n]), c.baud)}</select>`)}
      ${field(t("Paridade", "Parity"), `<select name="parity">${opts([["none", "None"], ["even", "Even"], ["odd", "Odd"]], c.parity)}</select>`)}
      ${field("Stop bits", `<select name="stop">${opts([[1, "1"], [2, "2"]], c.stop)}</select>`)}
      ${field(t("Fluxo", "Flow control"), `<select name="flow">${opts([["none", "None"], ["rts", "RTS/CTS"]], c.flow)}</select>`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    data.baud = Number(data.baud);
    data.stop = Number(data.stop);
    await ctx.save("console", data);
  };
});

page("stack", (ctx) => `${head(t("Empilhamento", "Stack Management"))}
  ${card(t("Unidade 1", "Unit 1"), `<form id="f">
    ${field(t("Modo", "Mode"), `<select name="mode">${opts([["native", t("Independente (native)", "Standalone (native)")], ["stack", t("Empilhamento", "Stacking")]], ctx.state.stack.mode)}</select>`)}
    ${field(t("Unidade", "Unit ID"), `<input value="1" disabled>`)}
    ${field(t("Papel", "Role"), `<input value="Active Master" disabled>`)}
    <p class="note">${esc(t("No modo empilhamento, TE3 e TE4 viram portas de stack e saem do encaminhamento. Não há outra unidade neste laboratório.", "In stacking mode, TE3 and TE4 become stack ports and leave forwarding. No other unit is present in this lab."))}</p>
    ${applyBtn(ctx.can)}
  </form>`)}`, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    await ctx.save("stack", formObj(e.target));
  };
});

function neighbors(list, enabled, cols, map) {
  if (!enabled) return `<p class="note">${esc(t("Protocolo desativado.", "Protocol is disabled."))}</p>`;
  return table(cols, list.map(map));
}

page("cdp", (ctx) => {
  const c = ctx.state.cdp;
  const up = new Set(ctx.state.ports.filter((p) => p.oper?.up).map((p) => p.id));
  const rows = c.neighbors.filter((n) => up.has(n.port)).map((n) => `<tr><td>${esc(n.port)}</td><td>${esc(n.deviceId)}</td><td>${esc(n.platform)}</td><td>${esc(n.ip)}</td><td>${esc(n.cap)}</td><td>${esc(n.localIf)}</td></tr>`);
  return `${head("CDP")}
    ${card(t("Propriedades", "Properties"), `<form id="f">
      ${field("CDP", `<input type="checkbox" name="enabled" ${c.enabled ? "checked" : ""}> ${esc(t("Ativar", "Enable"))}`)}
      ${field(t("Intervalo (s)", "Timer (s)"), `<input name="timer" type="number" value="${c.timer}">`)}
      ${field(t("Hold time (s)", "Hold time (s)"), `<input name="hold" type="number" value="${c.hold}">`)}
      ${field(t("Versão", "Version"), `<select name="version">${opts([[2, "v2"], [1, "v1"]], c.version)}</select>`)}
      ${field(t("VLAN de voz", "Voice VLAN"), `<input type="checkbox" name="voice" ${c.voice ? "checked" : ""}>`)}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Vizinhos", "Neighbors"), neighbors(rows, c.enabled, [t("Porta local", "Local port"), "Device ID", t("Plataforma", "Platform"), "IP", t("Capacidade", "Capability"), t("Porta remota", "Remote port")], (row) => row))}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    data.timer = Number(data.timer);
    data.hold = Number(data.hold);
    data.version = Number(data.version);
    await ctx.save("cdp", data);
  };
});

page("lldp", (ctx) => {
  const l = ctx.state.lldp;
  const up = new Set(ctx.state.ports.filter((p) => p.oper?.up).map((p) => p.id));
  const rows = l.neighbors.filter((n) => up.has(n.port)).map((n) => `<tr><td>${esc(n.port)}</td><td>${esc(n.name)}</td><td>${esc(n.chassis)}</td><td>${esc(n.portId)}</td><td>${esc(n.system)}</td><td>${esc(n.cap)}</td></tr>`);
  return `${head("LLDP")}
    ${card(t("Propriedades", "Properties"), `<form id="f">
      ${field("LLDP", `<input type="checkbox" name="enabled" ${l.enabled ? "checked" : ""}> ${esc(t("Ativar", "Enable"))}`)}
      ${field(t("Intervalo (s)", "Timer (s)"), `<input name="timer" type="number" value="${l.timer}">`)}
      ${field("Hold", `<input name="hold" type="number" value="${l.hold}">`, "× timer")}
      ${field("Reinit", `<input name="reinit" type="number" value="${l.reinit}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Vizinhos", "Neighbors"), l.enabled ? table([t("Porta", "Port"), t("Sistema", "System name"), "Chassis", "Port ID", t("Descrição", "Description"), t("Capacidade", "Capability")], rows) : `<p class="note">${esc(t("Protocolo desativado.", "Protocol is disabled."))}</p>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    data.timer = Number(data.timer);
    data.hold = Number(data.hold);
    data.reinit = Number(data.reinit);
    await ctx.save("lldp", data);
  };
});

function diag(title, op) {
  page(op === "ping" ? "ping" : "trace", (ctx) => `${head(title)}
    ${card(title, `<form id="f">
      ${field(t("Destino", "Destination"), `<input name="host" placeholder="192.168.1.1" required>`)}
      ${op === "ping" ? field(t("Contagem", "Count"), `<input name="count" type="number" min="1" max="5" value="4">`) : ""}
      <p class="note">${esc(t("O teste usa a conexão deste computador. O switch simulado não origina o pacote.", "The test uses this computer's connection. The simulated switch does not originate the packet."))}</p>
      ${applyBtn(ctx.can)}
    </form><pre id="out"></pre>`)}`, (root, ctx) => {
    root.querySelector("#f").onsubmit = async (e) => {
      e.preventDefault();
      const data = formObj(e.target);
      root.querySelector("#out").textContent = t("Executando…", "Running…");
      const res = await ctx.act({ op, host: data.host, count: Number(data.count || 4) });
      root.querySelector("#out").textContent = res?.output || res?.error || "";
    };
  });
}
diag("Ping", "ping");
diag("Traceroute", "traceroute");

page("wizard", (ctx) => `${crumbs([t("Assistente de configuração", "Configuration Wizards")])}<h1>${esc(t("Assistente de configuração", "Configuration Wizards"))}</h1>
  <div class="wizard card"><h2>${esc(t("Configuração inicial", "Getting Started"))}</h2><div class="card-body">
    <div class="steps"><span class="on" data-s="1">1 IP</span><span data-s="2">2 VLAN</span><span data-s="3">3 ${esc(t("Senha", "Password"))}</span><span data-s="4">4 ${esc(t("Resumo", "Summary"))}</span></div>
    <form id="w">
      <div data-step="1">
        ${field(t("Nome do host", "Hostname"), `<input name="hostname" value="${esc(ctx.state.meta.hostname)}">`)}
        ${field("IPv4", `<input name="ip" value="${esc(ctx.state.ipv4.ip)}">`)}
        ${field(t("Máscara", "Mask"), `<input name="mask" value="${esc(ctx.state.ipv4.mask)}">`)}
        ${field("Gateway", `<input name="gateway" value="${esc(ctx.state.ipv4.gateway)}">`)}
      </div>
      <div data-step="2" hidden>
        ${field(t("VLAN de dados", "Data VLAN"), `<input name="dataId" value="10"> <input name="dataName" value="Dados">`)}
        ${field(t("VLAN de voz", "Voice VLAN"), `<input name="voiceId" value="20"> <input name="voiceName" value="Voz">`)}
        ${field(t("Uplink (tronco)", "Uplink (trunk)"), `<select name="uplink">${opts(ctx.state.ports.map((p) => [p.id, p.id]), "TE1")}</select>`)}
      </div>
      <div data-step="3" hidden>
        ${field(t("Nova senha", "New password"), `<input name="password" type="password">`, esc(t("Opcional. Em branco mantém a senha atual.", "Optional. Blank keeps the current password.")))}
      </div>
      <div data-step="4" hidden><p id="sum"></p></div>
      <div class="actions">
        <button type="button" id="prev">${esc(t("Voltar", "Back"))}</button>
        <button type="button" class="primary" id="next">${esc(t("Avançar", "Next"))}</button>
      </div>
    </form>
  </div></div>`, (root, ctx) => {
  let step = 1;
  const show = () => {
    root.querySelectorAll("[data-step]").forEach((el) => { el.hidden = Number(el.dataset.step) !== step; });
    root.querySelectorAll("[data-s]").forEach((el) => el.classList.toggle("on", Number(el.dataset.s) === step));
    root.querySelector("#prev").hidden = step === 1;
    root.querySelector("#next").textContent = step === 4 ? t("Aplicar", "Apply") : t("Avançar", "Next");
    if (step === 4) {
      const d = formObj(root.querySelector("#w"));
      root.querySelector("#sum").textContent = `${d.hostname} · ${d.ip} ${d.mask} · VLAN ${d.dataId}/${d.voiceId} · uplink ${d.uplink}`;
    }
  };
  show();
  root.querySelector("#prev").onclick = () => { step = Math.max(1, step - 1); show(); };
  root.querySelector("#next").onclick = async () => {
    if (step < 4) { step += 1; show(); return; }
    if (!ctx.can) return;
    const d = formObj(root.querySelector("#w"));
    const vlans = [];
    if (Number(d.dataId) >= 2) vlans.push({ id: Number(d.dataId), name: d.dataName || "Dados" });
    if (Number(d.voiceId) >= 2) vlans.push({ id: Number(d.voiceId), name: d.voiceName || "Voz" });
    const res = await ctx.act({
      op: "wizard",
      hostname: d.hostname,
      ip: d.ip,
      mask: d.mask,
      gateway: d.gateway,
      uplink: d.uplink,
      vlans,
      password: d.password,
      username: ctx.state.session?.user,
    });
    if (!res.error) ctx.go("summary");
  };
});

import { api } from "./api.js";
import { t } from "./i18n.js";
import { page, esc, field, opts, card, applyBtn, crumbs, table, tools, btn, modal, clock, fmtUp, led, portLabel, formObj } from "./ui.js";

function head(title) {
  return `${crumbs([t("Cisco Business 350", "Cisco Business 350"), title])}<h1>${esc(title)}</h1>`;
}

function jack(port) {
  const poe = port.oper?.poe === "On" ? " ⚡" : "";
  return `<button type="button" class="jack ${led(port)}" data-port="${esc(port.id)}" title="${esc(portLabel(port))}"><i></i><b>${esc(port.id.replace(/\D/g, ""))}${poe}</b></button>`;
}

function face(state) {
  const ge = state.ports.filter((p) => p.id.startsWith("GE"));
  const te = state.ports.filter((p) => p.id.startsWith("TE"));
  const row = (list) => `<div class="jack-row">${list.map(jack).join("")}</div>`;
  const odd = (list) => list.filter((p) => Number(p.id.replace(/\D/g, "")) % 2 === 1);
  const even = (list) => list.filter((p) => Number(p.id.replace(/\D/g, "")) % 2 === 0);
  return `<div class="face"><div class="jacks">${row(odd(ge))}${row(even(ge))}</div><div class="sfp-col jacks">${row(odd(te))}${row(even(te))}</div></div>
    <div class="legend"><span><i class="dot-up"></i>${esc(t("Encaminhando", "Forwarding"))}</span><span><i class="dot-block"></i>STP</span><span><i class="dot-down"></i>${esc(t("Sem link", "Link down"))}</span><span><i class="dot-bad"></i>err-disable</span></div>`;
}

page("dashboard", (ctx) => {
  const s = ctx.state;
  const up = s.ports.filter((p) => p.oper?.up).length;
  return `${head(t("Painel", "Dashboard"))}
    <div class="kpis">
      <div class="kpi"><span>${esc(t("Portas com link", "Ports up"))}</span><b data-up>${up}/${s.ports.length}</b></div>
      <div class="kpi"><span>CPU</span><b data-cpu>0%</b><div class="meter"><i data-cpu-bar style="width:0"></i></div></div>
      <div class="kpi"><span>PoE</span><b data-poe>0 W</b><div class="meter"><i data-poe-bar style="width:0"></i></div></div>
      <div class="kpi"><span>${esc(t("Tempo ativo", "Uptime"))}</span><b data-up-time>${esc(fmtUp(Date.now() - s.runtime.bootAt))}</b></div>
    </div>
    ${card(t("Painel frontal", "Front panel"), face(s))}
    <div class="grid-2">
      ${card(t("Informação do sistema", "System Information"), `
        <div class="row"><span class="lbl">${esc(t("Nome do host", "Hostname"))}</span><span class="ctrl">${esc(s.meta.hostname)}</span></div>
        <div class="row"><span class="lbl">${esc(t("Endereço IP", "IP Address"))}</span><span class="ctrl">${esc(s.ipv4.ip)} / VLAN ${s.ipv4.vlan}</span></div>
        <div class="row"><span class="lbl">${esc(t("Versão do firmware", "Firmware Version"))}</span><span class="ctrl">${esc(s.meta.firmware)}</span></div>
        <div class="row"><span class="lbl">STP</span><span class="ctrl">${s.stp.enabled ? (s.stp.oper?.root ? esc(t("Este switch é a bridge raiz", "This switch is the root bridge")) : esc(t("Bridge raiz", "Root bridge")) + ": " + esc(s.stp.oper?.rootId || "")) : esc(t("Desativado", "Disabled"))}</span></div>
      `)}
      ${card(t("Log recente", "Recent log"), `<div id="dash-log"></div>`)}
    </div>`;
}, (root, ctx) => {
  let alive = true;
  const drawLog = () => {
    const rows = ctx.state.logs.slice(0, 6).map((row) => `<tr><td>${esc(row.severity)}</td><td>${esc(row.text)}</td></tr>`);
    root.querySelector("#dash-log").innerHTML = table([t("Severidade", "Severity"), t("Mensagem", "Message")], rows);
  };
  drawLog();
  const tick = async () => {
    const live = await api.live();
    if (!alive || !live || live.error) return;
    root.querySelector("[data-cpu]").textContent = `${live.cpu}%`;
    root.querySelector("[data-cpu-bar]").style.width = `${Math.min(100, live.cpu)}%`;
    root.querySelector("[data-poe]").textContent = `${(live.poeUsed / 1000).toFixed(1)} / ${(live.poeBudget / 1000).toFixed(0)} W`;
    root.querySelector("[data-poe-bar]").style.width = `${Math.min(100, (live.poeUsed / live.poeBudget) * 100)}%`;
    root.querySelector("[data-up-time]").textContent = fmtUp(live.uptime);
    let up = 0;
    for (const port of ctx.state.ports) {
      const row = live.ports[port.id];
      const el = root.querySelector(`[data-port="${port.id}"]`);
      if (!el || !row) continue;
      if (row.up && row.forwarding) up += 1;
      else if (row.up) up += 1;
      el.className = `jack ${row.err ? "bad" : !row.up ? (port.admin ? "down" : "off") : row.stp === "Discarding" ? "block" : "up"}`;
    }
    const ups = Object.values(live.ports).filter((p) => p.up).length;
    root.querySelector("[data-up]").textContent = `${ups}/${ctx.state.ports.length}`;
  };
  tick();
  const timer = setInterval(tick, 2000);
  root.querySelectorAll(".jack").forEach((btn) => {
    btn.onclick = () => {
      const port = ctx.state.ports.find((p) => p.id === btn.dataset.port);
      if (!port) return;
      modal(port.id, `
        <p><b>${esc(t("Descrição", "Description"))}:</b> ${esc(port.desc || "—")}</p>
        <p><b>Link:</b> ${port.oper?.up ? `${port.oper.speed} Mbps ${esc(port.oper.duplex)}` : esc(t("inativo", "down"))}</p>
        <p><b>VLAN:</b> ${esc(port.vlanMode)} · PVID ${port.pvid}${port.lag ? ` · ${esc(port.lag)}` : ""}</p>
        <p><b>STP:</b> ${esc(port.oper?.stpRole || "")} / ${esc(port.oper?.stpState || "")}</p>
        <p><b>PoE:</b> ${esc(port.oper?.poe || "")} ${port.oper?.poeMw ? `(${(port.oper.poeMw / 1000).toFixed(1)} W)` : ""}</p>`, async () => true);
    };
  });
  return () => { alive = false; clearInterval(timer); };
});

page("summary", (ctx) => {
  const m = ctx.state.meta;
  const ip = ctx.state.ipv4;
  return `${head(t("Resumo do sistema", "System Summary"))}
    ${card(t("Informação do sistema", "System Information"), `
      ${info(t("Nome do host", "Hostname"), m.hostname)}
      ${info(t("Modelo", "Model"), m.pid)}
      ${info(t("Descrição", "Description"), m.description)}
      ${info(t("Número de série", "Serial Number"), m.serial)}
      ${info("MAC", m.mac)}
      ${info("VID", m.vid)}
      ${info(t("Local", "Location"), m.location || "—")}
      ${info(t("Contato", "Contact"), m.contact || "—")}
      ${info(t("Hora do sistema", "System Time"), clock(ctx.state.system.time.zone))}
      ${info(t("Tempo ativo", "Uptime"), fmtUp(Date.now() - ctx.state.runtime.bootAt))}
    `)}
    ${card(t("Informação de software", "Software Information"), `
      ${info(t("Versão do firmware", "Firmware Version"), m.firmware)}
      ${info(t("Versão de boot", "Boot Version"), m.boot)}
    `)}
    ${card(t("Serviços", "Services"), `
      ${info("HTTP", on(ctx.state.system.services.http))}
      ${info("HTTPS", on(ctx.state.system.services.https))}
      ${info("SSH", on(ctx.state.system.services.ssh))}
      ${info("Telnet", on(ctx.state.system.services.telnet))}
      ${info("SNMP", on(ctx.state.snmp.enabled))}
    `)}
    ${card(t("Endereço de gerenciamento", "Management Address"), `
      ${info("VLAN", ip.vlan)}
      ${info(t("Tipo", "Type"), ip.type === "dhcp" ? "DHCP" : t("Estático", "Static"))}
      ${info("IPv4", ip.ip)}
      ${info(t("Máscara", "Mask"), ip.mask)}
      ${info("Gateway", ip.gateway || "—")}
    `)}
    <p class="note">${esc(t("Simulador local. Os serviços HTTP/HTTPS/SSH/Telnet não abrem portas neste computador.", "Local simulator. HTTP/HTTPS/SSH/Telnet services do not open ports on this computer."))}</p>`;
});

function info(label, value) {
  return `<div class="row"><span class="lbl">${esc(label)}</span><span class="ctrl">${esc(value)}</span></div>`;
}
function on(value) {
  return value ? t("Ativado", "Enabled") : t("Desativado", "Disabled");
}

page("health", (ctx) => {
  const poe = ctx.state.poe.oper || { used: 0, budget: 195000, portsOn: 0 };
  return `${head(t("Integridade e energia", "Health and Power"))}
    <div class="kpis">
      <div class="kpi"><span>${esc(t("Temperatura", "Temperature"))}</span><b data-temp>41 ºC</b></div>
      <div class="kpi"><span>${esc(t("Ventilador", "Fan"))}</span><b>OK</b></div>
      <div class="kpi"><span>${esc(t("Fonte", "Power supply"))}</span><b>${esc(t("Interna", "Internal"))}</b></div>
      <div class="kpi"><span>PoE</span><b>${(poe.used / 1000).toFixed(1)} / ${(poe.budget / 1000).toFixed(0)} W</b></div>
    </div>
    ${card("PoE", `
      ${info(t("Modo de energia", "Power Mode"), ctx.state.poe.mode === "class" ? "Class Limit" : "Port Limit")}
      ${info(t("Portas alimentando", "Ports delivering power"), poe.portsOn)}
      ${info(t("Limiar de trap", "Trap threshold"), ctx.state.poe.threshold + "%")}
    `)}`;
}, (root) => {
  let alive = true;
  const timer = setInterval(async () => {
    const live = await api.live();
    if (!alive || !live || live.error) return;
    const el = root.querySelector("[data-temp]");
    if (el) el.textContent = `${live.temp} ºC`;
  }, 2000);
  return () => { alive = false; clearInterval(timer); };
});

page("util", () => `${head(t("Utilização da porta", "Port Utilization"))}
  ${card(t("Utilização", "Utilization"), `<div id="util-table"></div>`)}`, (root) => {
  let alive = true;
  const draw = async () => {
    const live = await api.live();
    if (!alive || !live || live.error) return;
    const rows = Object.entries(live.ports).map(([id, p]) => `<tr><td>${esc(id)}</td><td>${p.rx}%</td><td>${p.tx}%</td><td>${p.up ? p.speed + " Mbps" : "—"}</td></tr>`);
    root.querySelector("#util-table").innerHTML = table([t("Interface", "Interface"), "Rx", "Tx", t("Velocidade", "Speed")], rows);
  };
  draw();
  const timer = setInterval(draw, 2000);
  return () => { alive = false; clearInterval(timer); };
});

page("iface", (ctx) => `${head(t("Interface", "Interface"))}
  ${tools(btn("clear-c", t("Limpar contadores", "Clear Counters")))}
  ${card(t("Contadores", "Counters"), `<div id="iface-table"></div>`)}
  ${card(t("Módulo óptico", "Optical Module Status"), table(
    [t("Porta", "Port"), t("Modelo", "Model"), t("Temperatura", "Temperature"), "Tx", "Rx", t("Estado", "Status")],
    ctx.state.ports.filter((p) => p.media === "sfp").map((p) => `<tr><td>${esc(p.id)}</td><td>${p.cable ? "SFP-10G-SR" : "—"}</td><td>${p.cable ? "36 ºC" : "—"}</td><td>${p.cable ? "-2.1 dBm" : "—"}</td><td>${p.cable ? "-3.4 dBm" : "—"}</td><td>${p.cable ? "OK" : esc(t("Ausente", "Not present"))}</td></tr>`),
  ))}`, (root, ctx) => {
  let alive = true;
  const draw = async () => {
    const live = await api.live();
    if (!alive || !live || live.error) return;
    const rows = Object.entries(live.ports).map(([id, p]) => {
      const c = p.counters || {};
      return `<tr><td>${esc(id)}</td><td>${c.rxU || 0}</td><td>${c.rxM || 0}</td><td>${c.rxB || 0}</td><td>${c.txU || 0}</td><td>${c.txM || 0}</td><td>${c.txB || 0}</td></tr>`;
    });
    root.querySelector("#iface-table").innerHTML = table(["", "Rx Uni", "Rx Multi", "Rx Broad", "Tx Uni", "Tx Multi", "Tx Broad"], rows);
  };
  draw();
  root.querySelector("#clear-c").onclick = async () => { if (ctx.can) { await ctx.act({ op: "clear-counters" }); draw(); } };
  const timer = setInterval(draw, 2000);
  return () => { alive = false; clearInterval(timer); };
});

page("rmon", () => `${head("RMON")}
  ${card(t("Estatísticas", "Statistics"), `<p class="note">${esc(t("Contadores Etherlike/RMON acumulados desde a última limpeza ou reinício.", "Etherlike/RMON counters accumulated since the last clear or reboot."))}</p><div id="rmon-table"></div>`)}`, (root) => {
  let alive = true;
  const draw = async () => {
    const live = await api.live();
    if (!alive || !live || live.error) return;
    const rows = Object.entries(live.ports).map(([id, p]) => {
      const c = p.counters || {};
      const bytes = Math.round((c.rxBps || 0) + (c.txBps || 0));
      return `<tr><td>${esc(id)}</td><td>${bytes}</td><td>${(c.rxB || 0) + (c.txB || 0)}</td><td>${(c.rxM || 0) + (c.txM || 0)}</td><td>0</td></tr>`;
    });
    root.querySelector("#rmon-table").innerHTML = table([t("Interface", "Interface"), t("Octetos", "Octets"), t("Broadcast", "Broadcast"), t("Multicast", "Multicast"), "CRC"], rows);
  };
  draw();
  const timer = setInterval(draw, 2000);
  return () => { alive = false; clearInterval(timer); };
});

page("span", (ctx) => {
  const s = ctx.state.span;
  const ports = ctx.state.ports.map((p) => `<label><input type="checkbox" name="source" value="${esc(p.id)}" ${s.source?.includes(p.id) ? "checked" : ""}> ${esc(p.id)}</label>`);
  return `${head("SPAN")}
    ${card(t("Sessão local", "Local session"), `<form id="f">
      ${field("SPAN", `<input type="checkbox" name="enabled" ${s.enabled ? "checked" : ""}> ${esc(t("Ativar sessão 1", "Enable session 1"))}`)}
      ${field(t("Porta de destino", "Destination port"), `<select name="dest">${opts(ctx.state.ports.map((p) => [p.id, p.id]), s.dest)}</select>`)}
      ${field(t("Direção", "Direction"), `<select name="dir">${opts([["both", "Both"], ["rx", "Rx"], ["tx", "Tx"]], s.dir)}</select>`)}
      ${field(t("Portas de origem", "Source ports"), `<span class="checks">${ports.join("")}</span>`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    const source = [...e.target.querySelectorAll('input[name="source"]:checked')].map((el) => el.value).filter((id) => id !== data.dest);
    await ctx.save("span", { enabled: !!data.enabled, dest: data.dest, dir: data.dir, source });
  };
});

page("sflow", (ctx) => {
  const s = ctx.state.sflow;
  return `${head("sFlow")}
    ${card(t("Receptor", "Receiver"), `<form id="f">
      ${field("sFlow", `<input type="checkbox" name="enabled" ${s.enabled ? "checked" : ""}> ${esc(t("Ativar", "Enable"))}`)}
      ${field(t("Coletor", "Collector"), `<input name="collector" value="${esc(s.collector)}">`)}
      ${field("UDP", `<input name="port" type="number" value="${s.port}">`)}
      ${field(t("Amostragem", "Sampling rate"), `<input name="rate" type="number" value="${s.rate}">`, "1 / N")}
      ${field(t("Tamanho máximo", "Max header size"), `<input name="maxSize" type="number" value="${s.maxSize}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const data = formObj(e.target);
    await ctx.save("sflow", { ...data, enabled: !!data.enabled, port: Number(data.port), rate: Number(data.rate), maxSize: Number(data.maxSize) });
  };
});

page("log", (ctx) => {
  const rows = (which) => (which === "flash" ? ctx.state.flashLogs : ctx.state.logs).map((row) => `<tr><td>${esc(new Date(row.time).toLocaleString())}</td><td>${esc(row.severity)}</td><td>${esc(row.text)}</td></tr>`);
  return `${head(t("Exibir log", "View Log"))}
    <div class="tabs"><button type="button" class="on" data-tab="ram">RAM</button><button type="button" data-tab="flash">Flash</button></div>
    ${tools(btn("clr", t("Limpar", "Clear")))}
    <div id="log-table">${table([t("Hora", "Time"), t("Severidade", "Severity"), t("Mensagem", "Message")], rows("ram"))}</div>`;
}, (root, ctx) => {
  let where = "ram";
  const draw = () => {
    const list = where === "flash" ? ctx.state.flashLogs : ctx.state.logs;
    const rows = list.map((row) => `<tr><td>${esc(new Date(row.time).toLocaleString())}</td><td>${esc(row.severity)}</td><td>${esc(row.text)}</td></tr>`);
    root.querySelector("#log-table").innerHTML = table([t("Hora", "Time"), t("Severidade", "Severity"), t("Mensagem", "Message")], rows);
  };
  root.querySelectorAll("[data-tab]").forEach((btn) => {
    btn.onclick = () => {
      where = btn.dataset.tab;
      root.querySelectorAll("[data-tab]").forEach((el) => el.classList.toggle("on", el === btn));
      draw();
    };
  });
  root.querySelector("#clr").onclick = async () => {
    if (!ctx.can) return;
    await ctx.act({ op: "clear-logs", where });
  };
});

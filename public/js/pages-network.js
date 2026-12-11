import * as api from "./api.js";
import {
  t, esc, field, text, pass, num, sel, toggle, check, card, saveBtn, table,
  readForm, bindEyes, modal, confirm, toast, fmtUptime, fmtDate, connName, guard, pickClients, uid,
} from "./util.js";
import { icon } from "./icons.js";

const clone = (v) => JSON.parse(JSON.stringify(v));
const TYPES = () => [
  ["dynamic", t("IP Dinâmico", "Dynamic IP")],
  ["static", t("IP Estático", "Static IP")],
  ["pppoe", "PPPoE"],
  ["l2tp", "L2TP"],
  ["pptp", "PPTP"],
];

function statusPill(on, yes, no) {
  return `<span class="pill ${on ? "ok" : "bad"}">${on ? yes : no}</span>`;
}

function mapHtml(cfg) {
  const online = cfg.internet.connected && cfg.operationMode === "router";
  const n = cfg.clients.filter((c) => c.online && !c.blocked).length;
  return `<div class="map-layout"><div class="netmap">
    <button class="node on" data-node="internet"><div class="node-ico">${icon("globe")}</div><div class="node-label">${t("Internet", "Internet")}</div><div class="node-sub ${online ? "ok" : "bad"}">${online ? t("Conectado", "Connected") : t("Desconectado", "Disconnected")}</div></button>
    <div class="vline"></div>
    <button class="node" data-node="router"><div class="node-ico">${icon("router")}</div><div class="node-label">${esc(cfg.meta.model)}</div><div class="node-sub">${esc(cfg.lan.ip)}</div></button>
    <div class="vline"></div>
    <div class="hops">
      <button data-node="mesh">${t("Mesh", "Mesh")}<br>${cfg.meshDevices.length}</button>
      <button data-node="clients">${t("Clientes", "Clients")}<br>${n}</button>
    </div>
  </div><div id="detail"></div></div>`;
}

function detail(cfg, node, live) {
  if (node === "router") return routerDetail(cfg, live);
  if (node === "clients") return clientsDetail(cfg, live);
  if (node === "mesh") return meshDetail(cfg);
  return internetDetail(cfg, live);
}

function internetDetail(cfg, live) {
  const n = cfg.internet;
  const type = TYPES().find((x) => x[0] === n.type)?.[1] || n.type;
  return card(t("Internet", "Internet"), `
    <div class="toolbar">${statusPill(n.connected, t("Conectado", "Connected"), t("Desconectado", "Disconnected"))}
      <span class="muted" data-uptime>${t("Tempo online", "Online time")}: ${fmtUptime(live?.uptime || 0)}</span></div>
    <div class="kv">
      <span>${t("Tipo de conexão", "Connection type")}</span><b>${type}</b>
      <span>${t("Endereço IP", "IP Address")}</span><b>${esc(n.connected ? n.ip : "0.0.0.0")}</b>
      <span>${t("Máscara", "Subnet Mask")}</span><b>${esc(n.mask)}</b>
      <span>${t("Gateway", "Gateway")}</span><b>${esc(n.gateway)}</b>
      <span>DNS</span><b>${esc(n.dns1)}${n.dns2 ? " / " + esc(n.dns2) : ""}</b>
      <span>MAC WAN</span><b>${esc(n.macMode === "custom" ? n.customMac : cfg.meta.wanMac)}</b>
    </div>
    <div class="speed" style="margin-top:16px">
      <div><span class="muted">${t("Download", "Download")}</span><strong data-wandown>${live ? live.wanDown.toFixed(1) : "0.0"}</strong><span class="muted">Mbps</span></div>
      <div><span class="muted">${t("Upload", "Upload")}</span><strong data-wanup>${live ? live.wanUp.toFixed(1) : "0.0"}</strong><span class="muted">Mbps</span></div>
    </div>
    <div class="form-actions">
      ${n.type === "dynamic" ? `<button class="btn-ghost" data-act="renew" type="button">${t("RENOVAR", "RENEW")}</button><button class="btn-ghost" data-act="release" type="button">${t("LIBERAR", "RELEASE")}</button>` : ""}
      ${n.type !== "dynamic" && n.type !== "static" ? `<button class="btn" data-act="${n.connected ? "disconnect" : "connect"}" type="button">${n.connected ? t("DESCONECTAR", "DISCONNECT") : t("CONECTAR", "CONNECT")}</button>` : ""}
      <button class="btn-ghost" data-act="speed" type="button">${t("TESTE DE VELOCIDADE", "SPEED TEST")}</button>
      <button class="btn-text" data-act="edit-inet" type="button">${t("Editar", "Edit")}</button>
    </div>
    <div id="speedbox"></div>`);
}

function routerDetail(cfg, live) {
  const bands = ["2.4", "5", "6"].map((b) => `<div class="inline" style="margin-bottom:8px"><span>${b} GHz · ${esc(cfg.wireless.bands[b].ssid)}</span>${toggle("band-" + b, cfg.wireless.bands[b].enabled)}</div>`).join("");
  const ports = cfg.ports.map((p) => `<div class="port ${p.up ? "up" : "down"}"><b>${esc(p.name)}</b>${p.up ? esc(p.speed) : t("Desconectada", "Disconnected")}</div>`).join("");
  return card(esc(cfg.meta.model), `
    <div class="kv">
      <span>Firmware</span><b>${esc(cfg.meta.firmware)}</b>
      <span>MAC LAN</span><b>${esc(cfg.meta.mac)}</b>
      <span>IP LAN</span><b>${esc(cfg.lan.ip)}</b>
      <span>${t("Tempo de atividade", "Uptime")}</span><b data-uptime>${fmtUptime(live?.uptime || 0)}</b>
    </div>
    <div class="grid-2" style="margin:14px 0">
      <div><div class="statline"><span>CPU</span><b data-cpu>${live?.cpu ?? 12}%</b></div><div class="gauge"><span data-cpu-bar style="width:${live?.cpu ?? 12}%"></span></div></div>
      <div><div class="statline"><span>${t("Memória", "Memory")}</span><b data-mem>${live?.mem ?? 36}%</b></div><div class="gauge"><span data-mem-bar style="width:${live?.mem ?? 36}%"></span></div></div>
    </div>
    <h3 style="font-size:14px;margin-bottom:8px">${t("Wireless", "Wireless")}</h3>
    ${bands}
    <div class="inline" style="margin-bottom:8px"><span>MLO · ${esc(cfg.wireless.mlo.ssid)}</span>${toggle("mlo", cfg.wireless.mlo.enabled)}</div>
    <div class="inline"><span>${t("Rede de convidados 2.4 GHz", "2.4 GHz guest network")}</span>${toggle("guest", cfg.guest.bands["2.4"].enabled)}</div>
    <h3 style="font-size:14px;margin:14px 0 8px">${t("Portas", "Ports")}</h3>
    <div class="ports">${ports}</div>`);
}

function clientsDetail(cfg, live) {
  const rates = Object.fromEntries((live?.clients || []).map((c) => [c.id, c]));
  const rows = cfg.clients.map((c) => {
    const r = rates[c.id];
    const down = r ? r.down : c.down;
    const up = r ? r.up : c.up;
    return `<tr class="${c.blocked ? "is-off" : ""}">
      <td><b>${esc(c.name)}</b><div class="muted">${esc(c.vendor)}${c.guest ? " · Guest" : ""}${c.iot ? " · IoT" : ""}</div></td>
      <td>${esc(c.ip)}<div class="muted">${esc(c.mac)}</div></td>
      <td>${esc(connName(c.conn))}${c.rssi != null ? `<div class="muted">${c.rssi} dBm</div>` : ""}</td>
      <td data-rate="${esc(c.id)}">${c.blocked || !c.online ? "—" : `${(down / 1000).toFixed(1)} / ${(up / 1000).toFixed(1)} Mbps`}</td>
      <td>${c.limit ? `${c.limitDown}/${c.limitUp} Kbps` : "—"}</td>
      <td class="row-actions">
        <button class="btn-text" data-act="rename" data-id="${esc(c.id)}">${t("Nome", "Name")}</button>
        <button class="btn-text" data-act="limit" data-id="${esc(c.id)}">${t("Limite", "Limit")}</button>
        <button class="btn-text ${c.blocked ? "" : "danger"}" data-act="block" data-id="${esc(c.id)}">${c.blocked ? t("Liberar", "Unblock") : t("Bloquear", "Block")}</button>
      </td></tr>`;
  }).join("");
  return card(t("Clientes", "Clients"), table(
    [t("Dispositivo", "Device"), "IP / MAC", t("Conexão", "Connection"), t("Down / Up", "Down / Up"), t("Limite", "Limit"), ""],
    rows
  ));
}

function meshDetail(cfg) {
  const rows = cfg.meshDevices.map((d) => `<tr>
    <td><b>${esc(d.name)}</b><div class="muted">${esc(d.model)}</div></td>
    <td>${d.role === "controller" ? t("Controlador", "Controller") : t("Satélite", "Satellite")}</td>
    <td>${esc(d.location)}</td>
    <td>${esc(d.ip)}<div class="muted">${esc(d.mac)}</div></td>
    <td>${d.signal}%</td>
    <td>${d.clients}</td>
    <td>${statusPill(d.online, t("Online", "Online"), t("Offline", "Offline"))}</td>
  </tr>`).join("");
  return card("EasyMesh", `<p class="muted" style="margin-bottom:10px">${t("Gerencie satélites em Avançado > EasyMesh.", "Manage satellites under Advanced > EasyMesh.")}</p>` + table(
    [t("Dispositivo", "Device"), t("Função", "Role"), t("Local", "Location"), "IP / MAC", t("Sinal", "Signal"), t("Clientes", "Clients"), t("Status", "Status")],
    rows
  ));
}

const mapPage = {
  titlePt: "Mapa da Rede", titleEn: "Network Map", groupPt: "", groupEn: "",
  render: (cfg) => mapHtml(cfg),
  mount(root, ctx) {
    let node = "internet";
    let live = null;
    const paint = () => {
      root.querySelectorAll("[data-node]").forEach((b) => b.classList.toggle("on", b.dataset.node === node));
      root.querySelector("#detail").innerHTML = detail(ctx.cfg, node, live);
      bindEyes(root);
      root.querySelectorAll("#detail input[type=checkbox]").forEach((el) => {
        el.onchange = async () => {
          if (el.name.startsWith("band-")) {
            const w = clone(ctx.cfg.wireless);
            w.bands[el.name.slice(5)].enabled = el.checked;
            await ctx.save("wireless", w);
          } else if (el.name === "mlo") {
            const w = clone(ctx.cfg.wireless);
            w.mlo.enabled = el.checked;
            await ctx.save("wireless", w);
          } else if (el.name === "guest") {
            const g = clone(ctx.cfg.guest);
            g.bands["2.4"].enabled = el.checked;
            await ctx.save("guest", g);
          }
        };
      });
    };
    root.addEventListener("click", async (e) => {
      const hop = e.target.closest("[data-node]");
      if (hop && hop.closest(".netmap")) {
        node = hop.dataset.node;
        paint();
        return;
      }
      const act = e.target.closest("[data-act]");
      if (!act) return;
      const id = act.dataset.id;
      if (act.dataset.act === "edit-inet") return ctx.go("internet");
      if (["renew", "release", "connect", "disconnect"].includes(act.dataset.act)) {
        await guard(act, async () => {
          await ctx.act({ action: act.dataset.act });
          toast(t("Operação bem-sucedida", "Operation succeeded"));
          paint();
        });
      }
      if (act.dataset.act === "speed") {
        const box = root.querySelector("#speedbox");
        box.innerHTML = `<p class="muted">${t("Medindo…", "Testing…")}</p><div class="gauge"><span id="sbar" style="width:5%"></span></div>`;
        let p = 5;
        const timer = setInterval(() => {
          p = Math.min(100, p + 7 + Math.random() * 10);
          const bar = root.querySelector("#sbar");
          if (bar) bar.style.width = `${p}%`;
          if (p >= 100) {
            clearInterval(timer);
            const down = (ctx.cfg.qos.enabled ? ctx.cfg.qos.down : 640) * (0.86 + Math.random() * 0.1);
            const up = (ctx.cfg.qos.enabled ? ctx.cfg.qos.up : 320) * (0.84 + Math.random() * 0.1);
            box.innerHTML = `<div class="speed"><div><span class="muted">Download</span><strong>${down.toFixed(1)}</strong><span class="muted">Mbps</span></div><div><span class="muted">Upload</span><strong>${up.toFixed(1)}</strong><span class="muted">Mbps</span></div></div><p class="muted">${t("Resultado simulado neste aparelho.", "Simulated result on this device.")}</p>`;
          }
        }, 180);
      }
      if (act.dataset.act === "block") {
        const clients = ctx.cfg.clients.map((c) => (c.id === id ? { ...c, blocked: !c.blocked, online: c.blocked } : c));
        await ctx.save("clients", clients);
        paint();
      }
      if (act.dataset.act === "rename") {
        const c = ctx.cfg.clients.find((x) => x.id === id);
        const data = await modal({
          title: t("Nome do dispositivo", "Device name"),
          body: field(t("Nome", "Name"), text("name", c.name)),
        });
        if (!data) return;
        await ctx.save("clients", ctx.cfg.clients.map((x) => x.id === id ? { ...x, name: data.name.slice(0, 32) } : x));
        paint();
      }
      if (act.dataset.act === "limit") {
        const c = ctx.cfg.clients.find((x) => x.id === id);
        const data = await modal({
          title: t("Limite de velocidade", "Speed limit"),
          body: `<div class="grid-2">${check("limit", c.limit, t("Ativar limite", "Enable limit"))}
            ${field(t("Download (Kbps)", "Download (Kbps)"), num("limitDown", c.limitDown))}
            ${field(t("Upload (Kbps)", "Upload (Kbps)"), num("limitUp", c.limitUp))}</div>`,
        });
        if (!data) return;
        await ctx.save("clients", ctx.cfg.clients.map((x) => x.id === id ? { ...x, limit: !!data.limit, limitDown: Number(data.limitDown) || 0, limitUp: Number(data.limitUp) || 0 } : x));
        paint();
      }
    });
    paint();
    const timer = setInterval(async () => {
      try {
        live = await api.live();
        const up = root.querySelector("[data-uptime]");
        if (up) up.textContent = `${t("Tempo online", "Online time")}: ${fmtUptime(live.uptime)}`;
        const cpu = root.querySelector("[data-cpu]");
        if (cpu) cpu.textContent = `${live.cpu}%`;
        const mem = root.querySelector("[data-mem]");
        if (mem) mem.textContent = `${live.mem}%`;
        const cb = root.querySelector("[data-cpu-bar]");
        if (cb) cb.style.width = `${live.cpu}%`;
        const mb = root.querySelector("[data-mem-bar]");
        if (mb) mb.style.width = `${live.mem}%`;
        const wd = root.querySelector("[data-wandown]");
        if (wd) wd.textContent = live.wanDown.toFixed(1);
        const wu = root.querySelector("[data-wanup]");
        if (wu) wu.textContent = live.wanUp.toFixed(1);
        live.clients.forEach((c) => {
          const cell = root.querySelector(`[data-rate="${c.id}"]`);
          if (cell) cell.textContent = c.online ? `${(c.down / 1000).toFixed(1)} / ${(c.up / 1000).toFixed(1)} Mbps` : "—";
        });
      } catch { /* sessão ou navegação */ }
    }, 2000);
    return () => clearInterval(timer);
  },
};

function inetForm(cfg, basic) {
  const n = cfg.internet;
  const adv = basic === "basic";
  return `<form id="inet">${card(t("Conexão de Internet", "Internet connection"), `
    <div class="toolbar">${statusPill(n.connected, t("Conectado", "Connected"), t("Desconectado", "Disconnected"))}<span class="muted">${t("IP atual", "Current IP")}: ${esc(n.connected ? n.ip : "0.0.0.0")}</span></div>
    <div class="grid-2">
      ${field(t("Tipo de conexão", "Connection type"), sel("type", n.type, TYPES()))}
      <div data-types="dynamic">${field(t("Nome do host", "Host name"), text("hostname", n.hostname))}</div>
      <div data-types="static l2tp pptp">${field(t("Endereço IP", "IP Address"), text("ip", n.ip))}</div>
      <div data-types="static l2tp pptp">${field(t("Máscara de sub-rede", "Subnet Mask"), text("mask", n.mask))}</div>
      <div data-types="static l2tp pptp">${field(t("Gateway", "Gateway"), text("gateway", n.gateway))}</div>
      <div data-types="pppoe l2tp pptp">${field(t("Nome de usuário", "Username"), text("username", n.username))}</div>
      <div data-types="pppoe l2tp pptp">${field(t("Senha", "Password"), pass("password", n.password))}</div>
      <div data-types="pppoe">${field(t("Nome do serviço", "Service name"), text("serviceName", n.serviceName), t("Opcional", "Optional"))}</div>
      <div data-types="pppoe">${field(t("Nome do servidor", "Server name"), text("serverName", n.serverName), t("Opcional", "Optional"))}</div>
      <div data-types="l2tp pptp">${field(t("Servidor VPN", "VPN Server"), text("server", n.server))}</div>
      <div data-types="pppoe">${field(t("Modo de conexão", "Connection mode"), sel("connectionMode", n.connectionMode, [["always", t("Sempre ativo", "Always on")], ["demand", t("Sob demanda", "On demand")], ["manual", t("Manual", "Manual")]]))}</div>
      <div data-types="pppoe">${field(t("Ociosidade máxima (min)", "Max idle time (min)"), num("maxIdle", n.maxIdle))}</div>
      <div data-types="pppoe" data-adv>${field(t("Intervalo de eco (s)", "Echo request interval (s)"), num("echoInterval", n.echoInterval))}</div>
      <div data-types="l2tp pptp">${field(t("Conexão secundária", "Secondary connection"), sel("secondary", n.secondary, [["dynamic", t("IP Dinâmico", "Dynamic IP")], ["static", t("IP Estático", "Static IP")]]))}</div>
      <div data-types="dynamic static" data-adv>${field("MTU", num("mtu", n.mtu, 'min="576" max="1500"'), t("PPPoE costuma usar 1480. IP dinâmico, 1500.", "PPPoE usually uses 1480. Dynamic IP uses 1500."))}</div>
      <div data-types="dynamic">${check("useManualDns", n.useManualDns, t("Definir DNS manualmente", "Set DNS manually"))}</div>
      <div data-types="dynamic">${check("unicast", n.unicast, t("Obter IP usando DHCP unicast", "Get IP using Unicast DHCP"))}</div>
      ${field(t("DNS primário", "Primary DNS"), text("dns1", n.dns1))}
      ${field(t("DNS secundário", "Secondary DNS"), text("dns2", n.dns2))}
    </div>`, saveBtn())}
    ${card(t("Clone de MAC", "MAC Clone"), `<div class="grid-2">
      ${field(t("MAC do roteador", "Router MAC"), sel("macMode", n.macMode, [
        ["default", t("Usar MAC padrão", "Use default MAC")],
        ["clone", t("Clonar MAC deste dispositivo", "Clone current device MAC")],
        ["custom", t("Usar MAC personalizado", "Use custom MAC")],
      ]))}
      ${field(t("MAC personalizado", "Custom MAC"), text("customMac", n.customMac, 'placeholder="B0:4E:26:A1:5C:81"'))}
    </div><p class="muted">${t("MAC padrão da WAN", "Default WAN MAC")}: ${esc(cfg.meta.wanMac)}</p>`)}
    ${adv ? "" : card(t("Avançado", "Advanced"), `<div class="grid-2">
      ${check("nat", n.nat, "NAT")}
      ${check("vlan", n.vlan, t("VLAN da Internet (802.1Q)", "Internet VLAN (802.1Q)"))}
      ${field("VLAN ID", num("vlanId", n.vlanId, 'min="0" max="4094"'))}
      ${field(t("Prioridade 802.1p", "802.1p priority"), num("vlanPrio", n.vlanPrio, 'min="0" max="7"'))}
      ${field(t("Privacidade de DNS", "DNS privacy"), sel("dnsPrivacy", n.dnsPrivacy, [["none", t("Nenhuma", "None")], ["dot", "DoT"], ["doh", "DoH"]]))}
      ${field(t("Modo DNS seguro", "Secure DNS mode"), sel("dnsMode", n.dnsMode, [["default", t("Padrão", "Default")], ["strict", t("Ultra seguro", "Ultra secure")]]))}
      ${field(t("Provedor DNS seguro", "Secure DNS provider"), sel("secureProvider", n.secureProvider, [["cloudflare", "Cloudflare"], ["google", "Google"], ["quad9", "Quad9"], ["custom", t("Personalizado", "Custom")]]))}
      ${field(t("Servidor DNS seguro", "Secure DNS server"), text("secureDns", n.secureDns))}
      ${field(t("Velocidade da porta Internet", "Internet port speed"), sel("portSpeed", n.portSpeed, [["auto", t("Negociação automática", "Auto negotiation")], ["2500", "2.5 Gbps"], ["1000", "1 Gbps"], ["100", "100 Mbps"]]))}
    </div><p class="muted">${t("DoT/DoH substitui os DNS primário e secundário. No modo ultra seguro, se o servidor falhar a Internet é afetada.", "DoT/DoH replaces the primary and secondary DNS. In ultra secure mode, Internet access is affected if the server is down.")}</p>`)}
  </form>`;
}

const internetPage = {
  titlePt: "Internet", titleEn: "Internet", groupPt: "Rede", groupEn: "Network",
  render: (cfg, mode) => (cfg.operationMode === "ap"
    ? card(t("Ponto de acesso", "Access Point"), `<p>${t("A porta WAN passa a integrar a LAN. A conexão com a Internet fica a cargo do roteador principal.", "The WAN port joins the LAN. Internet connectivity is provided by the upstream router.")}</p>`)
    : inetForm(cfg, mode)),
  mount(root, ctx) {
    const form = root.querySelector("#inet");
    if (!form) return;
    if (ctx.mode === "basic") form.querySelectorAll("[data-adv]").forEach((el) => el.remove());
    const apply = () => {
      const type = form.querySelector("[name=type]").value;
      const secondary = form.querySelector("[name=secondary]")?.value;
      form.querySelectorAll("[data-types]").forEach((el) => {
        const types = el.dataset.types.split(" ");
        let show = types.includes(type);
        if ((type === "l2tp" || type === "pptp") && el.dataset.types === "static l2tp pptp") show = secondary === "static";
        if (type === "static" && el.dataset.types === "static l2tp pptp") show = true;
        el.hidden = !show;
      });
    };
    form.querySelector("[name=type]").onchange = apply;
    const sec = form.querySelector("[name=secondary]");
    if (sec) sec.onchange = apply;
    apply();
    bindEyes(form);
    form.onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const next = { ...ctx.cfg.internet };
      ["type", "hostname", "ip", "mask", "gateway", "username", "password", "serviceName", "serverName", "server", "connectionMode", "secondary", "dns1", "dns2", "macMode", "customMac", "dnsPrivacy", "dnsMode", "secureProvider", "secureDns", "portSpeed"].forEach((k) => { if (k in d) next[k] = d[k]; });
      ["useManualDns", "unicast", "nat", "vlan"].forEach((k) => { if (k in d) next[k] = !!d[k]; });
      if ("mtu" in d) next.mtu = Number(d.mtu) || next.mtu;
      if ("maxIdle" in d) next.maxIdle = Number(d.maxIdle) || 15;
      if ("echoInterval" in d) next.echoInterval = Number(d.echoInterval) || 0;
      if ("vlanId" in d) next.vlanId = d.vlanId;
      if ("vlanPrio" in d) next.vlanPrio = Number(d.vlanPrio) || 0;
      if (d.macMode === "clone") next.customMac = "02:11:22:33:44:55";
      await ctx.save("internet", next);
    });
  },
};

const quickPage = {
  titlePt: "Configuração Rápida", titleEn: "Quick Setup", groupPt: "", groupEn: "",
  render: () => `<div id="wizard"></div>`,
  mount(root, ctx) {
    const box = root.querySelector("#wizard");
    let step = 0;
    const draft = {
      timezone: ctx.cfg.system.timezone,
      type: ctx.cfg.internet.type,
      username: ctx.cfg.internet.username,
      password: ctx.cfg.internet.password,
      ssid: ctx.cfg.wireless.smartSsid,
      wifiPassword: ctx.cfg.wireless.smartPassword,
      smart: ctx.cfg.wireless.smartConnect,
    };
    const paint = () => {
      const bars = [0, 1, 2, 3].map((i) => `<i class="${i <= step ? "on" : ""}"></i>`).join("");
      let body = "";
      if (step === 0) body = field(t("Fuso horário", "Time zone"), sel("timezone", draft.timezone, [
        ["America/Sao_Paulo", "Brasília (GMT-03:00)"],
        ["America/Manaus", "Manaus (GMT-04:00)"],
        ["America/Noronha", "Fernando de Noronha (GMT-02:00)"],
        ["Europe/Lisbon", "Lisboa (GMT+00:00)"],
        ["UTC", "UTC"],
      ]));
      if (step === 1) body = `<div class="grid-2">${field(t("Tipo de conexão", "Connection type"), sel("type", draft.type, TYPES()))}
        ${field(t("Usuário", "Username"), text("username", draft.username), "PPPoE / L2TP / PPTP")}
        ${field(t("Senha", "Password"), pass("password", draft.password))}</div>`;
      if (step === 2) body = `<div class="grid-2">${check("smart", draft.smart, t("Smart Connect (2.4 e 5 GHz)", "Smart Connect (2.4 and 5 GHz)"))}
        ${field("SSID", text("ssid", draft.ssid))}
        ${field(t("Senha Wi-Fi", "Wi-Fi password"), pass("wifiPassword", draft.wifiPassword))}</div>
        <p class="muted">${t("A rede de 6 GHz e a MLO permanecem com os nomes atuais. Você pode ajustá-las em Wireless.", "The 6 GHz and MLO networks keep their current names. Adjust them under Wireless.")}</p>`;
      if (step === 3) body = `<div class="kv">
        <span>${t("Fuso", "Time zone")}</span><b>${esc(draft.timezone)}</b>
        <span>Internet</span><b>${esc(draft.type)}</b>
        <span>SSID</span><b>${esc(draft.ssid)}</b>
        <span>Smart Connect</span><b>${draft.smart ? t("Ativado", "On") : t("Desativado", "Off")}</b>
      </div>`;
      box.innerHTML = card(t("Assistente", "Wizard"), `<div class="steps">${bars}</div>${body}
        <div class="form-actions">
          ${step ? `<button class="btn-ghost" type="button" data-back>${t("VOLTAR", "BACK")}</button>` : ""}
          <button class="btn" type="button" data-next>${step === 3 ? t("CONCLUIR", "FINISH") : t("AVANÇAR", "NEXT")}</button>
        </div>`);
      bindEyes(box);
      const grab = () => {
        const d = readForm(box);
        Object.assign(draft, d);
        if ("smart" in d) draft.smart = !!d.smart;
      };
      const back = box.querySelector("[data-back]");
      if (back) back.onclick = () => { grab(); step -= 1; paint(); };
      box.querySelector("[data-next]").onclick = async () => {
        grab();
        if (step < 3) { step += 1; paint(); return; }
        const system = { ...ctx.cfg.system, timezone: draft.timezone, timeMode: "internet" };
        const internet = { ...ctx.cfg.internet, type: draft.type, username: draft.username, password: draft.password, connected: true, onlineSince: new Date().toISOString() };
        const wireless = clone(ctx.cfg.wireless);
        wireless.smartConnect = !!draft.smart;
        wireless.smartSsid = draft.ssid;
        wireless.smartPassword = draft.wifiPassword;
        if (draft.smart) {
          wireless.bands["2.4"].ssid = draft.ssid;
          wireless.bands["5"].ssid = draft.ssid;
          wireless.bands["2.4"].password = draft.wifiPassword;
          wireless.bands["5"].password = draft.wifiPassword;
        } else {
          wireless.bands["2.4"].ssid = `${draft.ssid}_2.4`;
          wireless.bands["5"].ssid = `${draft.ssid}_5`;
          wireless.bands["2.4"].password = draft.wifiPassword;
          wireless.bands["5"].password = draft.wifiPassword;
        }
        await ctx.save("system", system);
        await ctx.save("internet", internet);
        await ctx.save("wireless", wireless);
        await ctx.save("meta", { language: ctx.cfg.meta.language, quickSetupDone: true });
        toast(t("Configuração rápida concluída", "Quick setup complete"));
        ctx.go("map");
      };
    };
    paint();
  },
};

const modePage = {
  titlePt: "Modo de Operação", titleEn: "Operation Mode", groupPt: "", groupEn: "",
  render: (cfg) => `<div class="modes">
      <button class="mode-card ${cfg.operationMode === "router" ? "on" : ""}" data-mode="router"><strong>${t("Modo Roteador", "Router Mode")}</strong><span>${t("Liga a rede local à Internet, com NAT, DHCP, Wi-Fi e firewall.", "Connects the local network to the Internet, with NAT, DHCP, Wi-Fi and firewall.")}</span></button>
      <button class="mode-card ${cfg.operationMode === "ap" ? "on" : ""}" data-mode="ap"><strong>${t("Modo Ponto de Acesso", "Access Point Mode")}</strong><span>${t("Transforma a rede cabeada existente em Wi-Fi. NAT, QoS, VPN e controle dos pais ficam desligados.", "Turns an existing wired network into Wi-Fi. NAT, QoS, VPN and parental controls are disabled.")}</span></button>
    </div>`,
  mount(root, ctx) {
    root.querySelectorAll("[data-mode]").forEach((btn) => {
      btn.onclick = async () => {
        if (btn.dataset.mode === ctx.cfg.operationMode) return;
        if (!await confirm(t("O roteador vai reiniciar para aplicar o modo.", "The router will reboot to apply this mode."))) return;
        await ctx.save("operationMode", btn.dataset.mode);
        const { overlay } = await import("./util.js");
        await overlay(t("Reiniciando…", "Rebooting…"), 1600);
        ctx.refresh();
      };
    });
  },
};

const lanPage = {
  titlePt: "LAN", titleEn: "LAN", groupPt: "Rede", groupEn: "Network",
  render: (cfg) => `<form id="lan">${card(t("Configurações LAN", "LAN settings"), `<div class="grid-2">
      ${field(t("Endereço IP", "IP Address"), text("ip", cfg.lan.ip))}
      ${field(t("Máscara de sub-rede", "Subnet Mask"), sel("mask", cfg.lan.mask, ["255.255.255.0", "255.255.0.0", "255.255.255.128", "255.255.255.192"]))}
    </div><p class="muted">${t("Se o IP mudar de sub-rede, refaça DHCP, encaminhamento de porta e DMZ. No aparelho real a página passaria a abrir nesse novo endereço.", "If the IP changes subnet, reconfigure DHCP, port forwarding and DMZ. On a real device the page would open at the new address.")}</p>`, saveBtn())}
    ${card(t("Controle de fluxo", "Flow Controller"), `<div class="inline">${check("flow", cfg.lan.flow, t("Ativar Flow Controller", "Enable Flow Controller"))}</div><p class="muted">${t("Com o controle de fluxo, um dispositivo congestionado envia um quadro PAUSE. Em alguns equipamentos isso pode derrubar a Internet.", "With Flow Controller, an overloaded device sends a PAUSE frame. On some devices this can drop the Internet connection.")}</p>`)}</form>`,
  mount(root, ctx) {
    root.querySelector("#lan").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      if (!/^\d{1,3}(\.\d{1,3}){3}$/.test(d.ip)) throw new Error(t("IP inválido.", "Invalid IP."));
      await ctx.save("lan", { ip: d.ip, mask: d.mask, flow: !!d.flow });
      toast(t(`Gerenciamento: http://${d.ip}`, `Management: http://${d.ip}`));
    });
  },
};

const IPTV_PRESETS = {
  bridge: {},
  custom: {},
  vivo: { internetVlan: "10", iptvVlan: "20" },
  claro: { internetVlan: "10" },
  tim: { internetVlan: "100" },
  oi: { internetVlan: "10" },
  meo: { iptvVlan: "105" },
  vodafone: { iptvVlan: "105" },
  singtel: { iptvVlan: "20" },
  unifi: { iptvVlan: "600" },
  maxis: { iptvVlan: "823" },
  bt: {},
};

const iptvPage = {
  titlePt: "IPTV/VLAN", titleEn: "IPTV/VLAN", groupPt: "Rede", groupEn: "Network",
  render: (cfg) => {
    const n = cfg.iptv;
    return `<form id="iptv">${card("IGMP", `<div class="grid-2">
      ${check("igmpProxy", n.igmpProxy, t("Proxy IGMP", "IGMP Proxy"))}
      ${check("igmpSnoop", n.igmpSnoop, t("IGMP Snooping", "IGMP Snooping"))}
      ${field(t("Versão IGMP", "IGMP version"), sel("igmpVer", n.igmpVer, ["v2", "v3"]))}
    </div>`)}
    ${card("IPTV / VLAN", `<div class="grid-2">
      ${check("enable", n.enable, t("Ativar IPTV/VLAN", "Enable IPTV/VLAN"))}
      ${field(t("Modo", "Mode"), sel("mode", n.mode, [
        ["bridge", "Bridge"], ["custom", t("Personalizado", "Custom")],
        ["vivo", "Vivo"], ["claro", "Claro"], ["tim", "TIM"], ["oi", "Oi"],
        ["meo", "MEO"], ["vodafone", "Vodafone"], ["singtel", "Singtel"],
        ["unifi", "Unifi"], ["maxis", "Maxis"], ["bt", "BT"],
      ]))}
      ${field(t("VLAN Internet", "Internet VLAN"), text("internetVlan", n.internetVlan))}
      ${field("VLAN IPTV", text("iptvVlan", n.iptvVlan))}
      ${field(t("VLAN telefonia", "IP-Phone VLAN"), text("ipPhoneVlan", n.ipPhoneVlan))}
      ${field(t("Prioridade", "Priority"), num("priority", n.priority, 'min="0" max="7"'))}
      ${field(t("Porta IPTV", "IPTV port"), sel("iptvPort", n.iptvPort, ["LAN1", "LAN2", "LAN3", "LAN4"]))}
    </div><p class="muted">${t("Os perfis de operadora são referências de interface. Confirme VLAN e porta com o provedor.", "ISP profiles are interface references. Confirm VLAN and port with your provider.")}</p>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#iptv");
    form.querySelector("[name=mode]").onchange = () => {
      const preset = IPTV_PRESETS[form.querySelector("[name=mode]").value] || {};
      if (preset.internetVlan) form.querySelector("[name=internetVlan]").value = preset.internetVlan;
      if (preset.iptvVlan) form.querySelector("[name=iptvVlan]").value = preset.iptvVlan;
    };
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("iptv", {
        ...ctx.cfg.iptv,
        igmpProxy: !!d.igmpProxy,
        igmpSnoop: !!d.igmpSnoop,
        igmpVer: d.igmpVer,
        enable: !!d.enable,
        mode: d.mode,
        internetVlan: d.internetVlan,
        iptvVlan: d.iptvVlan,
        ipPhoneVlan: d.ipPhoneVlan,
        priority: Number(d.priority) || 0,
        iptvPort: d.iptvPort,
      });
    });
  },
};

async function reservationModal(current, clients) {
  const picked = current ? null : await Promise.resolve();
  void picked;
  return modal({
    title: t("Reserva de endereço", "Address reservation"),
    body: `<div class="grid-2">
      ${field("MAC", text("mac", current?.mac || ""))}
      ${field("IP", text("ip", current?.ip || ""))}
      ${field(t("Descrição", "Description"), text("desc", current?.desc || ""))}
      ${check("enabled", current ? current.enabled : true, t("Ativar", "Enable"))}
    </div><p style="margin-top:8px"><button class="btn-text" type="button" data-pick>${t("Ver dispositivos conectados", "View connected devices")}</button></p>`,
  });
}

const dhcpPage = {
  titlePt: "Servidor DHCP", titleEn: "DHCP Server", groupPt: "Rede", groupEn: "Network",
  render(cfg) {
    const d = cfg.dhcp;
    const rows = d.reservations.map((r) => `<tr class="${r.enabled ? "" : "is-off"}"><td>${esc(r.mac)}</td><td>${esc(r.ip)}</td><td>${esc(r.desc)}</td><td>${r.enabled ? t("Ativo", "Enabled") : t("Desativado", "Disabled")}</td>
      <td class="row-actions"><button class="btn-text" data-edit="${esc(r.id)}">${t("Editar", "Edit")}</button><button class="btn-text danger" data-del="${esc(r.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    const leases = cfg.clients.map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.mac)}</td><td>${esc(c.ip)}</td><td>${c.online && !c.blocked ? t("Online", "Online") : t("Offline", "Offline")}</td></tr>`).join("");
    return `<form id="dhcp">${card(t("Servidor DHCP", "DHCP Server"), `<div class="grid-2">
      ${check("enabled", d.enabled, t("Ativar servidor DHCP", "Enable DHCP server"))}
      ${field(t("IP inicial", "Start IP"), text("start", d.start))}
      ${field(t("IP final", "End IP"), text("end", d.end))}
      ${field(t("Tempo de concessão (min)", "Lease time (min)"), num("lease", d.lease))}
      ${field(t("Gateway padrão", "Default gateway"), text("gateway", d.gateway))}
      ${field(t("DNS primário", "Primary DNS"), text("dns1", d.dns1))}
      ${field(t("DNS secundário", "Secondary DNS"), text("dns2", d.dns2))}
    </div>`, saveBtn(`<button class="btn-ghost" type="button" data-detect>${t("DETECTAR SERVIDOR DHCP", "DETECT DHCP SERVER")}</button>`))}
    ${card(t("Reserva de endereço", "Address Reservation"), `<div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>${table(["MAC", "IP", t("Descrição", "Description"), t("Status", "Status"), ""], rows)}`)}
    ${card(t("Lista de clientes DHCP", "DHCP Client List"), table([t("Nome", "Name"), "MAC", "IP", t("Status", "Status")], leases))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#dhcp");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("dhcp", { ...ctx.cfg.dhcp, enabled: !!d.enabled, start: d.start, end: d.end, lease: Number(d.lease) || 120, gateway: d.gateway, dns1: d.dns1, dns2: d.dns2 });
    });
    root.querySelector("[data-detect]").onclick = () => toast(t("Nenhum outro servidor DHCP foi encontrado na LAN.", "No other DHCP server was found on the LAN."));
    const edit = async (current) => {
      const data = await reservationModal(current, ctx.cfg.clients);
      if (!data) return;
      if (!data.mac || !data.ip) return toast(t("Informe MAC e IP.", "Enter MAC and IP."), "err");
      const list = ctx.cfg.dhcp.reservations.slice();
      const row = { id: current?.id || uid(), mac: data.mac, ip: data.ip, desc: data.desc, enabled: !!data.enabled };
      const idx = list.findIndex((r) => r.id === row.id);
      if (idx >= 0) list[idx] = row; else list.push(row);
      await ctx.save("dhcp", { ...ctx.cfg.dhcp, reservations: list }, { refresh: true });
    };
    root.querySelector("[data-add]").onclick = () => edit(null);
    root.querySelectorAll("[data-edit]").forEach((b) => { b.onclick = () => edit(ctx.cfg.dhcp.reservations.find((r) => r.id === b.dataset.edit)); });
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        if (!await confirm(t("Excluir esta reserva?", "Delete this reservation?"))) return;
        await ctx.save("dhcp", { ...ctx.cfg.dhcp, reservations: ctx.cfg.dhcp.reservations.filter((r) => r.id !== b.dataset.del) }, { refresh: true });
      };
    });
  },
};

const ddnsPage = {
  titlePt: "DNS Dinâmico", titleEn: "Dynamic DNS", groupPt: "Rede", groupEn: "Network",
  render(cfg) {
    const d = cfg.ddns;
    const rows = d.domains.map((x) => `<tr><td>${esc(x.name)}</td><td>${esc(x.status)}</td><td><button class="btn-text danger" data-del="${esc(x.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    const cloud = cfg.cloud.loggedIn ? esc(cfg.cloud.email) : t("não conectado", "not signed in");
    return `<form id="ddns">${card("DDNS", `<div class="grid-2">
      ${check("enabled", d.enabled, t("Ativar DDNS", "Enable DDNS"))}
      ${field(t("Provedor", "Service provider"), sel("provider", d.provider, [["tplink", "TP-Link"], ["noip", "NO-IP"], ["dyndns", "DynDNS"]]))}
      <div data-prov="noip dyndns">${field(t("Usuário", "Username"), text("username", d.username))}</div>
      <div data-prov="noip dyndns">${field(t("Senha", "Password"), pass("password", d.password))}</div>
      ${field(t("Domínio", "Domain name"), text("domain", ""))}
    </div>
    <p class="muted">${t("O DDNS da TP-Link exige um TP-Link ID. Conta atual:", "TP-Link DDNS requires a TP-Link ID. Current account:")} ${cloud}. ${t("Não funciona se a WAN receber um IP privado.", "It does not work if the WAN address is private.")}</p>`,
    saveBtn(`<button class="btn" type="button" data-add>${t("REGISTRAR", "REGISTER")}</button>`))}
    ${card(t("Lista de domínios", "Domain Name List"), table([t("Domínio", "Domain"), t("Status", "Status"), ""], rows))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#ddns");
    const apply = () => {
      const p = form.querySelector("[name=provider]").value;
      form.querySelectorAll("[data-prov]").forEach((el) => { el.hidden = !el.dataset.prov.split(" ").includes(p); });
    };
    form.querySelector("[name=provider]").onchange = apply;
    apply();
    bindEyes(form);
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      if (d.provider === "tplink" && d.enabled && !ctx.cfg.cloud.loggedIn) throw new Error(t("Entre com um TP-Link ID para usar o DDNS da TP-Link.", "Log in with a TP-Link ID to use TP-Link DDNS."));
      await ctx.save("ddns", { ...ctx.cfg.ddns, enabled: !!d.enabled, provider: d.provider, username: d.username || "", password: d.password || "" });
    });
    root.querySelector("[data-add]").onclick = async () => {
      const d = readForm(form);
      const name = (d.domain || "").trim();
      if (!name) return toast(t("Informe o domínio.", "Enter a domain."), "err");
      if (d.provider === "tplink" && !ctx.cfg.cloud.loggedIn) return toast(t("Entre com um TP-Link ID.", "Log in with a TP-Link ID."), "err");
      const domains = ctx.cfg.ddns.domains.concat([{ id: uid(), name, status: t("Vinculado", "Bound") }]);
      await ctx.save("ddns", { ...ctx.cfg.ddns, enabled: true, provider: d.provider, username: d.username || ctx.cfg.ddns.username, password: d.password || ctx.cfg.ddns.password, domains }, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        await ctx.save("ddns", { ...ctx.cfg.ddns, domains: ctx.cfg.ddns.domains.filter((x) => x.id !== b.dataset.del) }, { refresh: true });
      };
    });
  },
};

const routePage = {
  titlePt: "Roteamento", titleEn: "Static Routing", groupPt: "Rede", groupEn: "Network",
  render(cfg) {
    const rows = cfg.routes.map((r) => `<tr><td>${esc(r.dest)}</td><td>${esc(r.mask)}</td><td>${esc(r.gateway)}</td><td>${esc(r.iface)}</td><td>${esc(r.desc)}</td><td>${r.enabled ? t("Ativo", "Enabled") : t("Desativado", "Disabled")}</td>
      <td><button class="btn-text danger" data-del="${esc(r.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return card(t("Rotas estáticas", "Static routes"), `<div class="toolbar"><p class="muted">${t("A rota manual encaminha pacotes para um gateway na mesma sub-rede da interface escolhida.", "A static route forwards packets to a gateway on the same subnet as the selected interface.")}</p><button class="btn" data-add type="button">${t("ADICIONAR", "ADD")}</button></div>
      ${table([t("Destino", "Destination"), t("Máscara", "Subnet Mask"), t("Gateway", "Gateway"), t("Interface", "Interface"), t("Descrição", "Description"), t("Status", "Status"), ""], rows)}
      <h3 style="margin:16px 0 8px;font-size:14px">${t("Tabela de roteamento", "Routing table")}</h3>
      ${table([t("Destino", "Destination"), t("Máscara", "Mask"), t("Gateway", "Gateway"), t("Interface", "Interface")], `
        <tr><td>0.0.0.0</td><td>0.0.0.0</td><td>${esc(cfg.internet.gateway)}</td><td>WAN</td></tr>
        <tr><td>${esc(cfg.lan.ip.replace(/\d+$/, "0"))}</td><td>${esc(cfg.lan.mask)}</td><td>0.0.0.0</td><td>LAN</td></tr>
        ${cfg.routes.filter((r) => r.enabled).map((r) => `<tr><td>${esc(r.dest)}</td><td>${esc(r.mask)}</td><td>${esc(r.gateway)}</td><td>${esc(r.iface)}</td></tr>`).join("")}
      `)}`);
  },
  mount(root, ctx) {
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: t("Rota estática", "Static route"),
        body: `<div class="grid-2">
          ${field(t("Destino de rede", "Network destination"), text("dest", ""))}
          ${field(t("Máscara", "Subnet mask"), text("mask", "255.255.255.0"))}
          ${field(t("Gateway", "Gateway"), text("gateway", ""))}
          ${field(t("Interface", "Interface"), sel("iface", "lan", [["lan", "LAN/WLAN"], ["wan", "WAN"]]))}
          ${field(t("Descrição", "Description"), text("desc", ""))}
          ${check("enabled", true, t("Ativar", "Enable"))}
        </div>`,
      });
      if (!data) return;
      const routes = ctx.cfg.routes.concat([{ id: uid(), dest: data.dest, mask: data.mask, gateway: data.gateway, iface: data.iface, desc: data.desc, enabled: !!data.enabled }]);
      await ctx.save("routes", routes, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        if (!await confirm(t("Excluir esta rota?", "Delete this route?"))) return;
        await ctx.save("routes", ctx.cfg.routes.filter((r) => r.id !== b.dataset.del), { refresh: true });
      };
    });
  },
};

const ipv6Page = {
  titlePt: "IPv6", titleEn: "IPv6", groupPt: "", groupEn: "",
  render(cfg) {
    const n = cfg.ipv6;
    const rows = n.rules.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.port)}</td><td>${esc(r.proto)}</td><td>${esc(r.ip)}</td><td><button class="btn-text danger" data-del="${esc(r.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return `<form id="ip6">${card("IPv6", `<div class="grid-2">
      ${check("enabled", n.enabled, t("Ativar IPv6", "Enable IPv6"))}
      ${field(t("Tipo de conexão", "Connection type"), sel("type", n.type, [
        ["dynamic", "Dynamic IP (SLAAC/DHCPv6)"],
        ["static", t("IP Estático", "Static IP")],
        ["pppoe", "PPPoE"],
        ["6to4", t("Túnel 6to4", "6to4 Tunnel")],
        ["bridge", t("Passagem (Bridge)", "Pass-Through (Bridge)")],
      ]))}
      <div data-types="static">${field(t("Endereço IPv6", "IPv6 address"), text("ip", n.ip))}</div>
      <div data-types="static">${field(t("Comprimento do prefixo", "Prefix length"), num("prefixLen", n.prefixLen))}</div>
      <div data-types="static">${field(t("Gateway", "Gateway"), text("gateway", n.gateway))}</div>
      <div data-types="static dynamic">${field("DNS 1", text("dns1", n.dns1))}</div>
      <div data-types="static dynamic">${field("DNS 2", text("dns2", n.dns2))}</div>
      <div data-types="pppoe">${check("useIpv4Account", n.useIpv4Account, t("Usar a mesma conta do IPv4", "Use the same account as IPv4"))}</div>
      <div data-types="pppoe">${field(t("Usuário", "Username"), text("username", n.username))}</div>
      <div data-types="pppoe">${field(t("Senha", "Password"), pass("password", n.password))}</div>
      ${field(t("Prefixo da LAN", "LAN prefix"), text("prefix", n.prefix))}
      ${field(t("Atribuição na LAN", "LAN assignment"), sel("lanType", n.lanType, [
        ["dhcpv6", "DHCPv6"],
        ["slaac-dhcp", "SLAAC + Stateless DHCP"],
        ["slaac", "SLAAC + RDNSS"],
      ]))}
      ${field(t("Clone de MAC", "MAC clone"), sel("macMode", n.macMode, [["default", t("Padrão", "Default")], ["custom", t("Personalizado", "Custom")]]))}
      ${field("MAC", text("customMac", n.customMac))}
      ${field("DoT/DoH", sel("dnsPrivacy", n.dnsPrivacy, [["none", t("Nenhum", "None")], ["dot", "DoT"], ["doh", "DoH"]]))}
    </div>`, saveBtn())}
    ${card(t("Regras de firewall IPv6", "IPv6 firewall rules"), `<div class="toolbar"><p class="muted">${t("Libera um serviço hospedado na LAN. Indisponível em Passagem (Bridge).", "Allows a service hosted on the LAN. Unavailable for Pass-Through (Bridge).")}</p><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>${table([t("Serviço", "Service"), t("Porta", "Port"), t("Protocolo", "Protocol"), "IP", ""], rows)}`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#ip6");
    const apply = () => {
      const type = form.querySelector("[name=type]").value;
      form.querySelectorAll("[data-types]").forEach((el) => { el.hidden = !el.dataset.types.split(" ").includes(type); });
    };
    form.querySelector("[name=type]").onchange = apply;
    apply();
    bindEyes(form);
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("ipv6", {
        ...ctx.cfg.ipv6,
        enabled: !!d.enabled,
        type: d.type,
        ip: d.ip || "",
        prefixLen: Number(d.prefixLen) || 64,
        gateway: d.gateway || "",
        dns1: d.dns1 || "",
        dns2: d.dns2 || "",
        useIpv4Account: !!d.useIpv4Account,
        username: d.username || "",
        password: d.password || "",
        prefix: d.prefix,
        lanType: d.lanType,
        macMode: d.macMode,
        customMac: d.customMac || "",
        dnsPrivacy: d.dnsPrivacy,
      });
    });
    root.querySelector("[data-add]").onclick = async () => {
      if (ctx.cfg.ipv6.type === "bridge") return toast(t("Firewall indisponível no modo Bridge.", "Firewall is unavailable in Bridge mode."), "err");
      const data = await modal({
        title: t("Regra de firewall IPv6", "IPv6 firewall rule"),
        body: `<div class="grid-2">
          ${field(t("Tipo de serviço", "Service type"), sel("preset", "custom", [["http", "HTTP"], ["https", "HTTPS"], ["custom", t("Personalizado", "Custom")]]))}
          ${field(t("Nome", "Service name"), text("name", ""))}
          ${field(t("Porta", "Port"), text("port", "80"))}
          ${field(t("Protocolo", "Protocol"), sel("proto", "TCP", ["TCP", "UDP", "TCP/UDP"]))}
          ${field(t("IP interno", "Internal IP"), text("ip", ""))}
        </div>`,
      });
      if (!data) return;
      const port = data.preset === "https" ? "443" : data.preset === "http" ? "80" : data.port;
      const rules = ctx.cfg.ipv6.rules.concat([{ id: uid(), name: data.name || data.preset, port, proto: data.proto, ip: data.ip }]);
      await ctx.save("ipv6", { ...ctx.cfg.ipv6, rules }, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        await ctx.save("ipv6", { ...ctx.cfg.ipv6, rules: ctx.cfg.ipv6.rules.filter((r) => r.id !== b.dataset.del) }, { refresh: true });
      };
    });
  },
};

export const pages = {
  map: mapPage,
  quick: quickPage,
  mode: modePage,
  internet: internetPage,
  lan: lanPage,
  iptv: iptvPage,
  dhcp: dhcpPage,
  ddns: ddnsPage,
  routing: routePage,
  ipv6: ipv6Page,
};

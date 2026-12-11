import {
  t, esc, field, text, pass, num, sel, check, card, saveBtn, table,
  readForm, bindEyes, modal, confirm, toast, guard, uid, pickClients, connName,
} from "./util.js";

const SERVICES = [
  ["HTTP", "80", "80", "TCP"],
  ["HTTPS", "443", "443", "TCP"],
  ["FTP", "21", "21", "TCP"],
  ["SSH", "22", "22", "TCP"],
  ["SMTP", "25", "25", "TCP"],
  ["DNS", "53", "53", "UDP"],
  ["POP3", "110", "110", "TCP"],
  ["IMAP", "143", "143", "TCP"],
  ["RDP", "3389", "3389", "TCP"],
  ["OpenVPN", "1194", "1194", "UDP"],
  ["Minecraft", "25565", "25565", "TCP"],
  ["Xbox Live", "3074", "3074", "UDP"],
];
const TRIGGERS = [
  ["MSN Gaming Zone", "47624", "2300-2400,28800-29000", "TCP"],
  ["Dialpad", "7175", "51200-51201", "UDP"],
  ["QuickTime", "554", "6970-6999", "TCP"],
  ["Age of Empires", "47624", "2300-2400", "TCP"],
];
const CATS = [
  ["adult", "Conteúdo adulto", "Adult content"],
  ["gambling", "Apostas", "Gambling"],
  ["malware", "Sites maliciosos", "Malicious sites"],
  ["social", "Redes sociais", "Social networks"],
  ["games", "Jogos", "Games"],
  ["video", "Vídeo", "Video"],
  ["shopping", "Compras", "Shopping"],
  ["ads", "Anúncios", "Ads"],
];

function scanTips(cfg) {
  const tips = [];
  if (!cfg.security.spi) tips.push({ level: "bad", fix: "spi", pt: "O firewall SPI está desligado.", en: "The SPI firewall is off." });
  if (cfg.wps.enabled) tips.push({ level: "warn", fix: "wps", pt: "O WPS está ativo. Ele facilita a entrada de quem está por perto.", en: "WPS is enabled. It makes nearby connections easier." });
  if ((cfg.wireless.bands["2.4"].password || "").length < 8) tips.push({ level: "bad", fix: "wifi", pt: "A senha de 2.4 GHz é curta.", en: "The 2.4 GHz password is short." });
  if (cfg.auth.remoteEnabled && cfg.auth.remoteScope === "all") tips.push({ level: "warn", fix: "remote", pt: "O gerenciamento remoto aceita qualquer IP.", en: "Remote management accepts any IP." });
  if (cfg.guest.bands["2.4"].enabled && cfg.guest.bands["2.4"].security === "open") tips.push({ level: "warn", fix: "guest", pt: "A rede de convidados está aberta, sem senha.", en: "The guest network is open, without a password." });
  if (cfg.nat.dmz) tips.push({ level: "bad", fix: "dmz", pt: "O DMZ expõe um computador em todas as portas.", en: "DMZ exposes one computer on every port." });
  if (!cfg.internet.connected && cfg.operationMode === "router") tips.push({ level: "bad", fix: "inet", pt: "A Internet está desconectada.", en: "The Internet is disconnected." });
  if (!tips.length) tips.push({ level: "good", pt: "Nenhum ponto fraco evidente nestas verificações.", en: "No obvious weak point in these checks." });
  return tips;
}

const checkPage = {
  titlePt: "Verificação de Rede", titleEn: "Network Check", groupPt: "HomeShield", groupEn: "HomeShield",
  render: () => `<div class="cards-4" style="margin-bottom:16px">
      <button class="mini" data-go="hs-check"><b>${t("Verificação", "Network Check")}</b><span>${t("Analisa firewall, WPS, senhas e DMZ.", "Reviews firewall, WPS, passwords and DMZ.")}</span></button>
      <button class="mini" data-go="parental"><b>${t("Controle dos Pais", "Parental Controls")}</b><span>${t("Perfis, horários e filtros.", "Profiles, schedules and filters.")}</span></button>
      <button class="mini" data-go="qos"><b>QoS</b><span>${t("Prioridade por aparelho.", "Per-device priority.")}</span></button>
      <button class="mini" data-go="hs-more"><b>${t("Mais recursos", "More features")}</b><span>HomeShield Pro</span></button>
    </div>
    <section class="card"><div class="card-b"><button class="btn" type="button" data-scan>${t("VERIFICAR", "SCAN")}</button><div id="tips" style="margin-top:14px"></div></div></section>`,
  mount(root, ctx) {
    root.querySelectorAll("[data-go]").forEach((b) => { b.onclick = () => ctx.go(b.dataset.go); });
    const paint = () => {
      root.querySelector("#tips").innerHTML = scanTips(ctx.cfg).map((tip) => `<div class="tip ${tip.level}"><div>${t(tip.pt, tip.en)}</div>${tip.fix ? `<button class="btn-text" data-fix="${tip.fix}">${t("Corrigir", "Optimize")}</button>` : ""}</div>`).join("");
    };
    root.querySelector("[data-scan]").onclick = () => { paint(); toast(t("Verificação concluída", "Scan finished")); };
    root.addEventListener("click", async (e) => {
      const fix = e.target.closest("[data-fix]")?.dataset.fix;
      if (!fix) return;
      if (fix === "spi") await ctx.save("security", { ...ctx.cfg.security, spi: true });
      if (fix === "wps") await ctx.save("wps", { ...ctx.cfg.wps, enabled: false });
      if (fix === "dmz") await ctx.save("nat", { ...ctx.cfg.nat, dmz: false });
      if (fix === "guest") {
        const guest = JSON.parse(JSON.stringify(ctx.cfg.guest));
        guest.bands["2.4"].security = "wpa2wpa3";
        if (!guest.bands["2.4"].password) guest.bands["2.4"].password = "visita550";
        await ctx.save("guest", guest);
      }
      if (fix === "wifi") return ctx.go("wireless");
      if (fix === "inet") return ctx.go("internet");
      if (fix === "remote") return ctx.go("admin");
      paint();
    });
  },
};

const parentalPage = {
  titlePt: "Controle dos Pais", titleEn: "Parental Controls", groupPt: "HomeShield", groupEn: "HomeShield",
  render(cfg) {
    const rows = cfg.homeshield.profiles.map((p) => `<tr>
      <td><b>${esc(p.name)}</b><div class="muted">${p.devices.length} ${t("dispositivos", "devices")}</div></td>
      <td>${p.bedtime ? `${esc(p.bedStart)}–${esc(p.bedEnd)}` : "—"}</td>
      <td>${p.limitEnabled ? `${p.weekdayHours}h / ${p.weekendHours}h` : "—"}</td>
      <td>${p.paused ? t("Pausado", "Paused") : t("Ativo", "Active")}</td>
      <td class="row-actions">
        <button class="btn-text" data-insight="${esc(p.id)}">${t("Relatório", "Insight")}</button>
        <button class="btn-text" data-pause="${esc(p.id)}">${p.paused ? t("Retomar", "Resume") : t("Pausar", "Pause")}</button>
        <button class="btn-text" data-edit="${esc(p.id)}">${t("Editar", "Edit")}</button>
        <button class="btn-text danger" data-del="${esc(p.id)}">${t("Excluir", "Delete")}</button>
      </td></tr>`).join("");
    return card(t("Perfis da família", "Family profiles"), `<div class="toolbar"><p class="muted">${t("Cada perfil bloqueia categorias, limita o tempo e aplica um horário de dormir aos aparelhos escolhidos.", "Each profile blocks categories, caps online time and applies bedtime to the selected devices.")}</p><button class="btn" data-add type="button">${t("ADICIONAR", "ADD")}</button></div>${table([t("Perfil", "Profile"), t("Dormir", "Bedtime"), t("Limite seg / fim", "Weekday / weekend"), t("Estado", "State"), ""], rows)}`);
  },
  mount(root, ctx) {
    const profiles = () => ctx.cfg.homeshield.profiles;
    const save = (list) => ctx.save("homeshield", { profiles: list }, { refresh: true });
    const editor = async (current) => {
      const age = current?.age || "child";
      const cats = CATS.map(([id, pt, en]) => check("categories", (current?.categories || ["adult", "gambling", "malware"]).includes(id), t(pt, en), id)).join("");
      const devs = ctx.cfg.clients.map((c) => check("devices", (current?.devices || []).includes(c.id), `${esc(c.name)} · ${esc(c.ip)}`, c.id)).join("");
      const data = await modal({
        title: current ? t("Editar perfil", "Edit profile") : t("Novo perfil", "New profile"),
        wide: true,
        body: `<div class="grid-2">
          ${field(t("Nome", "Name"), text("name", current?.name || ""))}
          ${field(t("Faixa", "Age"), sel("age", age, [["child", t("Criança", "Child")], ["preteen", t("Pré-adolescente", "Pre-teen")], ["teen", t("Adolescente", "Teen")], ["adult", t("Adulto", "Adult")]]))}
          ${check("bedtime", current ? current.bedtime : true, t("Horário de dormir", "Bedtime"))}
          ${field(t("De", "From"), `<input type="time" name="bedStart" value="${esc(current?.bedStart || "21:00")}">`)}
          ${field(t("Até", "To"), `<input type="time" name="bedEnd" value="${esc(current?.bedEnd || "07:00")}">`)}
          ${check("limitEnabled", current ? current.limitEnabled : true, t("Limite diário", "Daily time limit"))}
          ${field(t("Horas em dia de semana", "Weekday hours"), num("weekdayHours", current?.weekdayHours ?? 2, 'min="0" max="24" step="0.5"'))}
          ${field(t("Horas no fim de semana", "Weekend hours"), num("weekendHours", current?.weekendHours ?? 3, 'min="0" max="24" step="0.5"'))}
          ${field(t("Bloquear sites (um por linha)", "Block websites (one per line)"), `<textarea name="block">${esc((current?.block || []).join("\n"))}</textarea>`)}
          ${field(t("Sempre permitir", "Always allow"), `<textarea name="allow">${esc((current?.allow || []).join("\n"))}</textarea>`)}
          <div class="span-2"><b>${t("Filtro de conteúdo", "Content filter")}</b><div class="cats" style="margin-top:8px">${cats}</div></div>
          <div class="span-2"><b>${t("Dispositivos", "Devices")}</b><div class="pick-list" style="margin-top:8px">${devs}</div></div>
        </div>`,
      });
      if (!data || !data.name) return;
      const lines = (value) => String(value || "").split(/\n+/).map((s) => s.trim()).filter(Boolean);
      const asList = (value) => Array.isArray(value) ? value : (value ? [value] : []);
      const row = {
        id: current?.id || uid(),
        name: data.name,
        age: data.age,
        devices: asList(data.devices),
        categories: asList(data.categories),
        block: lines(data.block),
        allow: lines(data.allow),
        bedtime: !!data.bedtime,
        bedStart: data.bedStart,
        bedEnd: data.bedEnd,
        weekendBed: false,
        paused: current?.paused || false,
        limitEnabled: !!data.limitEnabled,
        weekdayHours: Number(data.weekdayHours) || 0,
        weekendHours: Number(data.weekendHours) || 0,
      };
      const list = profiles().slice();
      const idx = list.findIndex((p) => p.id === row.id);
      if (idx >= 0) list[idx] = row; else list.push(row);
      await save(list);
    };
    root.querySelector("[data-add]").onclick = () => editor(null);
    root.querySelectorAll("[data-edit]").forEach((b) => { b.onclick = () => editor(profiles().find((p) => p.id === b.dataset.edit)); });
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        if (!await confirm(t("Excluir este perfil?", "Delete this profile?"))) return;
        await save(profiles().filter((p) => p.id !== b.dataset.del));
      };
    });
    root.querySelectorAll("[data-pause]").forEach((b) => {
      b.onclick = () => save(profiles().map((p) => p.id === b.dataset.pause ? { ...p, paused: !p.paused } : p));
    });
    root.querySelectorAll("[data-insight]").forEach((b) => {
      b.onclick = async () => {
        const p = profiles().find((x) => x.id === b.dataset.insight);
        const sites = ["youtube.com", "wikipedia.org", ...(p.block || [])].slice(0, 5);
        await modal({
          title: p.name,
          ok: t("FECHAR", "CLOSE"),
          cancel: null,
          body: `<div class="kv"><span>${t("Tempo hoje", "Time today")}</span><b>${p.paused ? "0 min" : "48 min"}</b><span>${t("Tempo na semana", "Time this week")}</span><b>6 h 12 min</b></div>
            <h3 style="margin:12px 0 8px;font-size:14px">${t("Sites mais visitados", "Most visited websites")}</h3>
            ${table([t("Site", "Website"), t("Visitas", "Visits")], sites.map((s, i) => `<tr><td>${esc(s)}</td><td>${12 - i * 2}</td></tr>`).join(""))}
            <p class="muted">${t("Relatório ilustrativo, calculado neste simulador.", "Illustrative report, calculated in this simulator.")}</p>`,
        });
      };
    });
  },
};

const qosPage = {
  titlePt: "QoS", titleEn: "QoS", groupPt: "HomeShield", groupEn: "HomeShield",
  render(cfg) {
    const prios = Object.fromEntries(cfg.qos.priorities.map((p) => [p.id, p]));
    const rows = cfg.clients.map((c) => {
      const p = prios[c.id];
      return `<tr><td>${esc(c.name)}</td><td>${esc(connName(c.conn))}</td><td>${p ? t("Alta", "High") : t("Normal", "Normal")}</td><td>${p ? esc(p.duration) : "—"}</td>
        <td><button class="btn-text" data-id="${esc(c.id)}">${p ? t("Remover prioridade", "Clear priority") : t("Priorizar", "Prioritize")}</button></td></tr>`;
    }).join("");
    return `<form id="qos">${card("QoS", `<div class="grid-2">
      ${check("enabled", cfg.qos.enabled, t("Ativar QoS", "Enable QoS"))}
      ${field(t("Download máximo (Mbps)", "Max download (Mbps)"), num("down", cfg.qos.down))}
      ${field(t("Upload máximo (Mbps)", "Max upload (Mbps)"), num("up", cfg.qos.up))}
    </div><p class="muted">${t("Informe a banda contratada. Quem estiver em alta prioridade recebe preferência enquanto o prazo durar.", "Enter the bandwidth from your plan. High-priority devices are preferred for the time you set.")}</p>`, saveBtn())}
    ${card(t("Prioridade de dispositivos", "Device priority"), table([t("Dispositivo", "Device"), t("Conexão", "Connection"), t("Prioridade", "Priority"), t("Duração", "Duration"), ""], rows))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#qos");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("qos", { ...ctx.cfg.qos, enabled: !!d.enabled, down: Number(d.down) || 0, up: Number(d.up) || 0 });
    });
    root.querySelectorAll("[data-id]").forEach((b) => {
      b.onclick = async () => {
        const id = b.dataset.id;
        const exists = ctx.cfg.qos.priorities.find((p) => p.id === id);
        let priorities = ctx.cfg.qos.priorities.filter((p) => p.id !== id);
        if (!exists) {
          const data = await modal({
            title: t("Prioridade", "Priority"),
            body: field(t("Duração", "Duration"), sel("duration", "2h", [["1h", t("1 hora", "1 hour")], ["2h", t("2 horas", "2 hours")], ["4h", t("4 horas", "4 hours")], ["always", t("Sempre", "Always")]])),
          });
          if (!data) return;
          priorities = priorities.concat([{ id, duration: data.duration }]);
        }
        await ctx.save("qos", { ...ctx.cfg.qos, enabled: true, priorities }, { refresh: true });
      };
    });
  },
};

const morePage = {
  titlePt: "Mais Recursos", titleEn: "More Features", groupPt: "HomeShield", groupEn: "HomeShield",
  render: () => card("HomeShield Pro", `<p class="muted">${t("No firmware original estes módulos completos abrem no aplicativo Tether. Aqui eles aparecem como no roteador: a verificação, o controle dos pais e o QoS já estão nesta interface.", "On the original firmware the full modules open in the Tether app. Here they appear as on the router: network check, parental controls and QoS are already in this interface.")}</p>
    <div class="cards-4" style="margin-top:14px">
      ${[["Proteção em tempo real", "Real-time protection"], ["Filtro de conteúdo malicioso", "Malicious content filter"], ["Proteção IoT", "IoT protection"], ["Relatório semanal", "Weekly report"]].map(([pt, en]) => `<div class="mini"><b>${t(pt, en)}</b><span>HomeShield Pro · Tether</span></div>`).join("")}
    </div>`),
  mount() {},
};

const firewallPage = {
  titlePt: "Firewall", titleEn: "Firewall", groupPt: "Segurança", groupEn: "Security",
  render(cfg) {
    const s = cfg.security;
    const hosts = s.dosHosts.map((h) => `<tr><td>${esc(h.ip)}</td><td>${esc(h.mac)}</td><td>${esc(h.reason)}</td></tr>`).join("");
    return `<form id="fw">${card(t("Firewall SPI", "SPI Firewall"), `<div class="inline">${check("spi", s.spi, t("Ativar firewall SPI", "Enable SPI firewall"))}</div>
      <p class="muted">${t("O SPI acompanha o estado das conexões e descarta pacotes que não pertencem a um fluxo válido.", "SPI tracks connection state and drops packets that do not belong to a valid flow.")}</p>`)}
    ${card(t("Proteção DoS", "DoS Protection"), `<div class="grid-2">
      ${check("dos", s.dos, t("Ativar proteção DoS", "Enable DoS protection"))}
      ${check("icmp", s.icmp, t("Filtrar ICMP-FLOOD", "ICMP-FLOOD filtering"))}
      ${field(t("Pacotes ICMP/s", "ICMP packets/s"), num("icmpRate", s.icmpRate))}
      ${check("udp", s.udp, t("Filtrar UDP-FLOOD", "UDP-FLOOD filtering"))}
      ${field(t("Pacotes UDP/s", "UDP packets/s"), num("udpRate", s.udpRate))}
      ${check("syn", s.syn, t("Filtrar TCP-SYN-FLOOD", "TCP-SYN-FLOOD filtering"))}
      ${field(t("Pacotes SYN/s", "SYN packets/s"), num("synRate", s.synRate))}
      ${check("wanPing", s.wanPing, t("Responder a ping da WAN", "Respond to ping from WAN"))}
    </div>
    <h3 style="font-size:14px;margin:12px 0 8px">${t("Hosts DoS bloqueados", "Blocked DoS Host List")}</h3>
    ${table(["IP", "MAC", t("Motivo", "Reason")], hosts)}`)}
    ${card(t("Passagem VPN", "VPN passthrough"), `<div class="grid-3">
      ${check("pptpPass", s.pptpPass, "PPTP")}
      ${check("l2tpPass", s.l2tpPass, "L2TP")}
      ${check("ipsecPass", s.ipsecPass, "IPSec")}
    </div>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#fw");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const keys = ["spi", "dos", "icmp", "udp", "syn", "wanPing", "pptpPass", "l2tpPass", "ipsecPass"];
      const next = { ...ctx.cfg.security };
      keys.forEach((k) => { next[k] = !!d[k]; });
      next.icmpRate = Number(d.icmpRate) || 50;
      next.udpRate = Number(d.udpRate) || 500;
      next.synRate = Number(d.synRate) || 50;
      await ctx.save("security", next);
    });
  },
};

const accessPage = {
  titlePt: "Controle de Acesso", titleEn: "Access Control", groupPt: "Segurança", groupEn: "Security",
  render(cfg) {
    const s = cfg.security;
    const rows = s.accessList.map((d) => `<tr><td>${esc(d.name)}</td><td>${esc(d.mac)}</td><td><button class="btn-text danger" data-del="${esc(d.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return `<form id="ac">${card(t("Controle de acesso", "Access Control"), `
      ${check("accessEnabled", s.accessEnabled, t("Ativar", "Enable"))}
      <p style="margin:8px 0">${t("Modo atual", "Current mode")}: <b>${s.accessMode === "deny" ? t("Lista de bloqueio", "Deny list") : t("Lista de permissão", "Allow list")}</b></p>
      <div class="form-actions" style="padding-left:0">
        <button class="btn-ghost" type="button" data-mode="deny">${t("LISTA DE BLOQUEIO", "DENY LIST")}</button>
        <button class="btn-ghost" type="button" data-mode="allow">${t("LISTA DE PERMISSÃO", "ALLOW LIST")}</button>
      </div>
      ${s.accessMode === "allow" ? check("guestException", s.guestException, t("Exceção para a rede de convidados", "Guest network exception")) : ""}
      <div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>
      ${table([t("Nome", "Name"), "MAC", ""], rows)}`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#ac");
    const write = (patch, refresh) => ctx.save("security", { ...ctx.cfg.security, ...patch }, refresh ? { refresh: true } : undefined);
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await write({ accessEnabled: !!d.accessEnabled, guestException: !!d.guestException });
    });
    root.querySelectorAll("[data-mode]").forEach((b) => { b.onclick = () => write({ accessMode: b.dataset.mode }, true); });
    root.querySelector("[data-add]").onclick = async () => {
      const picked = await pickClients(ctx.cfg.clients, [], false);
      let mac = picked?.[0]?.mac || "";
      let name = picked?.[0]?.name || "";
      if (!picked) {
        const data = await modal({ title: t("Adicionar dispositivo", "Add device"), body: `<div class="grid-2">${field(t("Nome", "Name"), text("name", ""))}${field("MAC", text("mac", ""))}</div>` });
        if (!data) return;
        mac = data.mac; name = data.name;
      }
      if (!mac) return;
      const accessList = ctx.cfg.security.accessList.concat([{ id: uid(), name: name || mac, mac }]);
      await write({ accessList }, true);
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = () => write({ accessList: ctx.cfg.security.accessList.filter((d) => d.id !== b.dataset.del) }, true);
    });
  },
};

const bindingPage = {
  titlePt: "Vinculação IP e MAC", titleEn: "IP & MAC Binding", groupPt: "Segurança", groupEn: "Security",
  render(cfg) {
    const rows = cfg.security.bindings.map((b) => `<tr><td>${esc(b.mac)}</td><td>${esc(b.ip)}</td><td>${esc(b.desc || "")}</td><td><button class="btn-text danger" data-del="${esc(b.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return `<form id="bind">${card("ARP Binding", `
      ${check("bindingEnabled", cfg.security.bindingEnabled, t("Ativar vinculação IP e MAC", "Enable IP & MAC binding"))}
      <p class="muted">${t("Um IP da lista só passa se o MAC for o vinculado. Isso corta spoofing de ARP.", "An IP on the list is accepted only from the bound MAC. This stops ARP spoofing.")}</p>
      <div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>
      ${table(["MAC", "IP", t("Descrição", "Description"), ""], rows)}`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#bind");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("security", { ...ctx.cfg.security, bindingEnabled: !!d.bindingEnabled });
    });
    root.querySelector("[data-add]").onclick = async () => {
      const picked = await pickClients(ctx.cfg.clients, [], false);
      const data = await modal({
        title: t("Vincular", "Bind"),
        body: `<div class="grid-2">${field("MAC", text("mac", picked?.[0]?.mac || ""))}${field("IP", text("ip", picked?.[0]?.ip || ""))}${field(t("Descrição", "Description"), text("desc", picked?.[0]?.name || ""))}</div>`,
      });
      if (!data?.mac || !data.ip) return;
      const bindings = ctx.cfg.security.bindings.concat([{ id: uid(), mac: data.mac, ip: data.ip, desc: data.desc }]);
      await ctx.save("security", { ...ctx.cfg.security, bindings, bindingEnabled: true }, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = () => ctx.save("security", { ...ctx.cfg.security, bindings: ctx.cfg.security.bindings.filter((x) => x.id !== b.dataset.del) }, { refresh: true });
    });
  },
};

const algPage = {
  titlePt: "ALG", titleEn: "ALG", groupPt: "Segurança", groupEn: "Security",
  render(cfg) {
    const a = cfg.security.alg;
    const items = [["ftp", "FTP"], ["tftp", "TFTP"], ["h323", "H.323"], ["sip", "SIP"], ["rtsp", "RTSP"], ["pptp", "PPTP"], ["l2tp", "L2TP"], ["ipsec", "IPSec"]];
    return `<form id="alg">${card("ALG", `<div class="grid-3">${items.map(([k, l]) => check(k, a[k], l)).join("")}</div>
      <p class="muted">${t("O ALG reescreve o endereço dentro de alguns protocolos. Desative o SIP se chamadas de voz não completarem.", "ALG rewrites addresses inside some protocols. Turn SIP off if voice calls fail to connect.")}</p>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#alg");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const alg = {};
      ["ftp", "tftp", "h323", "sip", "rtsp", "pptp", "l2tp", "ipsec"].forEach((k) => { alg[k] = !!d[k]; });
      await ctx.save("security", { ...ctx.cfg.security, alg });
    });
  },
};

const isolationPage = {
  titlePt: "Isolamento de Dispositivos", titleEn: "Device Isolation", groupPt: "Segurança", groupEn: "Security",
  render(cfg) {
    const rows = cfg.clients.filter((c) => cfg.security.isolated.includes(c.id)).map((c) => `<tr><td>${esc(c.name)}</td><td>${esc(c.mac)}</td><td><button class="btn-text danger" data-del="${esc(c.id)}">${t("Remover", "Remove")}</button></td></tr>`).join("");
    return `<form id="iso">${card(t("Isolamento", "Isolation"), `
      ${check("isolationEnabled", cfg.security.isolationEnabled, t("Ativar isolamento", "Enable device isolation"))}
      <p class="muted">${t("Aparelhos isolados continuam na Internet e falam entre si, mas não alcançam o resto da casa, o gateway de gerenciamento nem o USB.", "Isolated devices stay on the Internet and can talk to each other, but they cannot reach the rest of the home, the management gateway or USB storage.")}</p>
      <div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>
      ${table([t("Dispositivo", "Device"), "MAC", ""], rows)}`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#iso");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("security", { ...ctx.cfg.security, isolationEnabled: !!d.isolationEnabled });
    });
    root.querySelector("[data-add]").onclick = async () => {
      const picked = await pickClients(ctx.cfg.clients, ctx.cfg.security.isolated, true);
      if (!picked) return;
      const isolated = [...new Set(ctx.cfg.security.isolated.concat(picked.map((c) => c.id)))];
      await ctx.save("security", { ...ctx.cfg.security, isolated, isolationEnabled: true }, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = () => ctx.save("security", { ...ctx.cfg.security, isolated: ctx.cfg.security.isolated.filter((id) => id !== b.dataset.del) }, { refresh: true });
    });
  },
};

const forwardPage = {
  titlePt: "Encaminhamento de Porta", titleEn: "Port Forwarding", groupPt: "Encaminhamento NAT", groupEn: "NAT Forwarding",
  render(cfg) {
    const rows = cfg.nat.forwarding.map((r) => `<tr class="${r.enabled ? "" : "is-off"}"><td>${esc(r.name)}</td><td>${esc(r.extPort)}</td><td>${esc(r.intPort)}</td><td>${esc(r.proto)}</td><td>${esc(r.ip)}</td><td>${r.enabled ? t("Ativo", "On") : t("Desativado", "Off")}</td>
      <td class="row-actions"><button class="btn-text" data-toggle="${esc(r.id)}">${r.enabled ? t("Desativar", "Disable") : t("Ativar", "Enable")}</button><button class="btn-text danger" data-del="${esc(r.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return card(t("Servidores virtuais", "Virtual servers"), `<p class="muted">${t("Prioridade quando há várias regras: encaminhamento de porta, disparo de porta, UPnP e DMZ. A porta externa não pode se repetir.", "If several rules match, the order is port forwarding, port triggering, UPnP, then DMZ. External ports cannot overlap.")}</p>
      <div class="toolbar"><span></span><button class="btn" data-add type="button">${t("ADICIONAR", "ADD")}</button></div>
      ${table([t("Serviço", "Service"), t("Porta externa", "External port"), t("Porta interna", "Internal port"), t("Protocolo", "Protocol"), "IP", t("Status", "Status"), ""], rows)}`);
  },
  mount(root, ctx) {
    const save = (forwarding) => ctx.save("nat", { ...ctx.cfg.nat, forwarding }, { refresh: true });
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: t("Encaminhamento de porta", "Port forwarding"),
        body: `<div class="grid-2">
          ${field(t("Serviço comum", "Common service"), sel("preset", "custom", [["custom", t("Personalizado", "Custom")], ...SERVICES.map((s) => [s[0], s[0]])]))}
          ${field(t("Nome", "Service name"), text("name", ""))}
          ${field(t("Porta externa", "External port"), text("extPort", ""))}
          ${field(t("Porta interna", "Internal port"), text("intPort", ""))}
          ${field(t("Protocolo", "Protocol"), sel("proto", "TCP", ["TCP", "UDP", "TCP/UDP"]))}
          ${field(t("IP do dispositivo", "Device IP"), text("ip", ""))}
          ${check("enabled", true, t("Ativar", "Enable"))}
        </div>`,
      });
      if (!data) return;
      const preset = SERVICES.find((s) => s[0] === data.preset);
      const row = {
        id: uid(),
        name: data.name || (preset ? preset[0] : data.preset),
        extPort: preset && data.preset !== "custom" ? preset[1] : data.extPort,
        intPort: preset && data.preset !== "custom" ? preset[2] : data.intPort,
        proto: preset && data.preset !== "custom" ? preset[3] : data.proto,
        ip: data.ip,
        enabled: !!data.enabled,
      };
      if (!row.extPort || !row.ip) return toast(t("Informe a porta e o IP.", "Enter the port and the IP."), "err");
      await save(ctx.cfg.nat.forwarding.concat([row]));
    };
    root.querySelectorAll("[data-del]").forEach((b) => { b.onclick = () => save(ctx.cfg.nat.forwarding.filter((r) => r.id !== b.dataset.del)); });
    root.querySelectorAll("[data-toggle]").forEach((b) => {
      b.onclick = () => save(ctx.cfg.nat.forwarding.map((r) => r.id === b.dataset.toggle ? { ...r, enabled: !r.enabled } : r));
    });
  },
};

const triggerPage = {
  titlePt: "Disparo de Porta", titleEn: "Port Triggering", groupPt: "Encaminhamento NAT", groupEn: "NAT Forwarding",
  render(cfg) {
    const rows = cfg.nat.triggering.map((r) => `<tr><td>${esc(r.name)}</td><td>${esc(r.trigger)}</td><td>${esc(r.external)}</td><td>${esc(r.proto)}</td><td><button class="btn-text danger" data-del="${esc(r.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return card(t("Disparo de porta", "Port triggering"), `<p class="muted">${t("Quando um aparelho da LAN fala na porta de disparo, o roteador abre as portas externas para o retorno.", "When a LAN device talks to the trigger port, the router opens the external ports for the reply.")}</p>
      <div class="toolbar"><span></span><button class="btn" data-add type="button">${t("ADICIONAR", "ADD")}</button></div>
      ${table([t("Aplicativo", "Application"), t("Porta de disparo", "Trigger port"), t("Porta externa", "External port"), t("Protocolo", "Protocol"), ""], rows)}`);
  },
  mount(root, ctx) {
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: t("Disparo de porta", "Port triggering"),
        body: `<div class="grid-2">
          ${field(t("Aplicativo", "Application"), sel("preset", "custom", [["custom", t("Personalizado", "Custom")], ...TRIGGERS.map((s) => [s[0], s[0]])]))}
          ${field(t("Nome", "Name"), text("name", ""))}
          ${field(t("Porta de disparo", "Triggering port"), text("trigger", ""))}
          ${field(t("Protocolo de disparo", "Triggering protocol"), sel("proto", "TCP", ["TCP", "UDP"]))}
          ${field(t("Portas externas", "External ports"), text("external", ""))}
        </div>`,
      });
      if (!data) return;
      const preset = TRIGGERS.find((s) => s[0] === data.preset);
      const row = {
        id: uid(),
        name: data.name || data.preset,
        trigger: preset ? preset[1] : data.trigger,
        external: preset ? preset[2] : data.external,
        proto: preset ? preset[3] : data.proto,
      };
      await ctx.save("nat", { ...ctx.cfg.nat, triggering: ctx.cfg.nat.triggering.concat([row]) }, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = () => ctx.save("nat", { ...ctx.cfg.nat, triggering: ctx.cfg.nat.triggering.filter((r) => r.id !== b.dataset.del) }, { refresh: true });
    });
  },
};

const dmzPage = {
  titlePt: "DMZ", titleEn: "DMZ", groupPt: "Encaminhamento NAT", groupEn: "NAT Forwarding",
  render(cfg) {
    return `<form id="dmz">${card("DMZ", `
      ${check("dmz", cfg.nat.dmz, t("Ativar DMZ", "Enable DMZ"))}
      <div class="grid-2" style="margin-top:12px">${field(t("IP do host DMZ", "DMZ host IP"), text("dmzIp", cfg.nat.dmzIp))}</div>
      <p class="muted">${t("O host DMZ fica exposto em todas as portas. Desative quando não estiver em uso.", "The DMZ host is exposed on every port. Turn it off when you do not need it.")}</p>`, saveBtn(`<button class="btn-ghost" type="button" data-pick>${t("VER DISPOSITIVOS", "VIEW DEVICES")}</button>`))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#dmz");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("nat", { ...ctx.cfg.nat, dmz: !!d.dmz, dmzIp: d.dmzIp });
    });
    root.querySelector("[data-pick]").onclick = async () => {
      const picked = await pickClients(ctx.cfg.clients, [], false);
      if (picked?.[0]) form.querySelector("[name=dmzIp]").value = picked[0].ip;
    };
  },
};

const upnpPage = {
  titlePt: "UPnP", titleEn: "UPnP", groupPt: "Encaminhamento NAT", groupEn: "NAT Forwarding",
  render(cfg) {
    const rows = cfg.nat.upnpRules.map((r) => `<tr><td>${esc(r.app)}</td><td>${esc(r.proto)}</td><td>${esc(r.ext)}</td><td>${esc(r.int)}</td><td>${esc(r.ip)}</td></tr>`).join("");
    return `<form id="upnp">${card("UPnP", `
      ${check("upnp", cfg.nat.upnp, t("Ativar UPnP", "Enable UPnP"))}
      <p class="muted">${t("Aplicativos compatíveis pedem ao roteador para abrir portas sozinhos. Útil em jogos e chamadas. O UPnP vem ligado de fábrica neste modelo.", "Compatible applications ask the router to open ports on their own. Useful for games and calls. UPnP is on by default on this model.")}</p>
      <h3 style="font-size:14px;margin:12px 0 8px">${t("Mapeamentos atuais", "Current mappings")}</h3>
      ${table([t("Aplicativo", "Application"), t("Protocolo", "Protocol"), t("Porta externa", "External"), t("Porta interna", "Internal"), "IP"], cfg.nat.upnp ? rows : "")}`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#upnp");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("nat", { ...ctx.cfg.nat, upnp: !!d.upnp });
    });
  },
};

function accountTable(list) {
  return table([t("Usuário", "Username"), t("Senha", "Password"), ""], list.map((a) => `<tr><td>${esc(a.user)}</td><td>${esc(a.password)}</td><td><button class="btn-text danger" type="button" data-del="${esc(a.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join(""));
}

const openvpnPage = {
  titlePt: "OpenVPN", titleEn: "OpenVPN", groupPt: "Servidor VPN", groupEn: "VPN Server",
  render(cfg) {
    const v = cfg.vpn.openvpn;
    return `<form id="ovpn">${card("OpenVPN", `<div class="grid-2">
      ${check("enabled", v.enabled, t("Ativar servidor OpenVPN", "Enable OpenVPN server"))}
      ${field(t("Protocolo", "Service type"), sel("proto", v.proto, ["UDP", "TCP"]))}
      ${field(t("Tipo de interface", "Interface type"), sel("iface", v.iface, ["TUN", "TAP"]))}
      ${field(t("Porta de serviço", "Service port"), num("port", v.port, 'min="1024" max="65535"'))}
      ${field(t("Sub-rede VPN", "VPN subnet"), text("subnet", v.subnet))}
      ${field(t("Máscara", "Netmask"), text("netmask", v.netmask))}
      ${field(t("Acesso do cliente", "Client access"), sel("access", v.access, [["home", t("Somente a rede local", "Home network only")], ["all", t("Internet e rede local", "Internet and home network")]]))}
    </div>
    <p class="muted">${t("Antes de ativar, configure um DDNS ou um IP WAN fixo e acerte o relógio. Certificado:", "Before enabling, set up DDNS or a fixed WAN IP and sync the clock. Certificate:")} ${v.cert ? esc(v.certAt) : t("não gerado", "not generated")}</p>`,
    `<button class="btn" type="submit">${t("SALVAR", "SAVE")}</button>
     <button class="btn-ghost" type="button" data-cert>${t("GERAR", "GENERATE")}</button>
     <button class="btn-ghost" type="button" data-export>${t("EXPORTAR", "EXPORT")}</button>`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#ovpn");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
      Object.assign(vpn.openvpn, { enabled: !!d.enabled, proto: d.proto, iface: d.iface, port: Number(d.port) || 1194, subnet: d.subnet, netmask: d.netmask, access: d.access });
      await ctx.save("vpn", vpn);
    });
    root.querySelector("[data-cert]").onclick = () => guard(root.querySelector("[data-cert]"), async () => {
      await ctx.act({ action: "ovpn-cert" });
      toast(t("Certificado gerado", "Certificate generated"));
      ctx.refresh();
    });
    root.querySelector("[data-export]").onclick = () => guard(null, async () => {
      const { download } = await import("./api.js");
      await download("/api/openvpn", "archer-be550.ovpn");
    });
  },
};

function vpnAccountPage(key, title) {
  return {
    titlePt: title, titleEn: title, groupPt: "Servidor VPN", groupEn: "VPN Server",
    render(cfg) {
      const v = cfg.vpn[key];
      const extra = key === "l2tp"
        ? `${field(t("Chave pré-compartilhada", "IPSec pre-shared key"), pass("psk", v.psk))}${check("netbios", v.netbios, t("Permitir passagem NetBIOS", "Allow NetBIOS passthrough"))}`
        : `${check("samba", v.samba, t("Permitir acesso Samba", "Allow Samba access"))}${check("netbios", v.netbios, t("Permitir passagem NetBIOS", "Allow NetBIOS passthrough"))}${check("unencrypted", v.unencrypted, t("Permitir conexões sem criptografia", "Allow unencrypted connections"))}`;
      return `<form id="vpnacc">${card(title, `<div class="grid-2">
        ${check("enabled", v.enabled, t("Ativar", "Enable"))}
        ${field(t("IP inicial dos clientes", "Client start IP"), text("start", v.start))}
        ${field(t("IP final dos clientes", "Client end IP"), text("end", v.end))}
        ${extra}
      </div><p class="muted">${t("Até 16 contas. Combine com DDNS se o IP da WAN mudar.", "Up to 16 accounts. Pair it with DDNS if the WAN IP changes.")}</p>`, saveBtn())}
      ${card(t("Contas", "Accounts"), `<div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>${accountTable(v.accounts)}`)}</form>`;
    },
    mount(root, ctx) {
      const form = root.querySelector("#vpnacc");
      const current = () => ctx.cfg.vpn[key];
      const write = (row) => {
        const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
        vpn[key] = row;
        return ctx.save("vpn", vpn, { refresh: true });
      };
      form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
        e.preventDefault();
        const d = readForm(form);
        const next = { ...current(), enabled: !!d.enabled, start: d.start, end: d.end, netbios: !!d.netbios };
        if (key === "l2tp") next.psk = d.psk || "";
        else { next.samba = !!d.samba; next.unencrypted = !!d.unencrypted; }
        const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
        vpn[key] = next;
        await ctx.save("vpn", vpn);
      });
      root.querySelector("[data-add]").onclick = async () => {
        if (current().accounts.length >= 16) return toast(t("Limite de 16 contas.", "Limit of 16 accounts."), "err");
        const data = await modal({ title: t("Conta", "Account"), body: `<div class="grid-2">${field(t("Usuário", "Username"), text("user", ""))}${field(t("Senha", "Password"), pass("password", ""))}</div>` });
        if (!data?.user) return;
        await write({ ...current(), accounts: current().accounts.concat([{ id: uid(), user: data.user, password: data.password }]) });
      };
      root.querySelectorAll("[data-del]").forEach((b) => {
        b.onclick = () => write({ ...current(), accounts: current().accounts.filter((a) => a.id !== b.dataset.del) });
      });
    },
  };
}

function b64(bytes = 32) {
  const buf = new Uint8Array(bytes);
  crypto.getRandomValues(buf);
  let s = "";
  buf.forEach((b) => { s += String.fromCharCode(b); });
  return btoa(s);
}

const wireguardPage = {
  titlePt: "WireGuard", titleEn: "WireGuard", groupPt: "Servidor VPN", groupEn: "VPN Server",
  render(cfg) {
    const v = cfg.vpn.wireguard;
    const rows = v.accounts.map((a) => `<tr><td>${esc(a.user)}</td><td>${esc(a.address)}</td><td class="row-actions"><button class="btn-text" data-exp="${esc(a.id)}">${t("Exportar", "Export")}</button><button class="btn-text danger" data-del="${esc(a.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return `<form id="wg">${card("WireGuard", `<div class="grid-2">
      ${check("enabled", v.enabled, t("Ativar", "Enable"))}
      ${field(t("IP do túnel", "Tunnel IP"), text("tunnel", v.tunnel))}
      ${field(t("Porta", "Listen port"), num("port", v.port))}
      ${field(t("Acesso do cliente", "Client access"), sel("access", v.access, [["home", t("Somente a rede local", "Home network only")], ["all", t("Internet e rede local", "Internet and home network")]]))}
      ${check("dns", v.dns, t("DNS pelo túnel", "DNS through the tunnel"))}
      ${field(t("Keepalive (s)", "Persistent keepalive (s)"), num("keepalive", v.keepalive))}
      ${field(t("Chave pública", "Public key"), text("publicKey", v.publicKey, "readonly"))}
    </div>`, `<button class="btn" type="submit">${t("SALVAR", "SAVE")}</button><button class="btn-ghost" type="button" data-key>${t("RENOVAR CHAVE", "RENEW KEY")}</button>`)}
    ${card(t("Contas", "Account list"), `<div class="toolbar"><p class="muted">${t("Cada conta atende um cliente por vez.", "Each account serves one client at a time.")}</p><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>${table([t("Usuário", "Username"), t("Endereço", "Address"), ""], rows)}`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#wg");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
      Object.assign(vpn.wireguard, { enabled: !!d.enabled, tunnel: d.tunnel, port: Number(d.port) || 51820, access: d.access, dns: !!d.dns, keepalive: Number(d.keepalive) || 25 });
      await ctx.save("vpn", vpn);
    });
    root.querySelector("[data-key]").onclick = () => guard(root.querySelector("[data-key]"), async () => {
      await ctx.act({ action: "wg-key" });
      ctx.refresh();
    });
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: "WireGuard",
        body: `<div class="grid-2">
          ${field(t("Usuário", "Username"), text("user", ""))}
          ${field(t("Endereço", "Address"), text("address", `10.9.0.${ctx.cfg.vpn.wireguard.accounts.length + 2}/32`))}
          ${field(t("IPs permitidos no cliente", "Allowed IPs (client)"), text("allowedClient", "0.0.0.0/0, ::/0"))}
          ${check("pskOn", false, t("Chave pré-compartilhada", "Pre-shared key"))}
        </div>`,
      });
      if (!data?.user) return;
      const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
      if (!vpn.wireguard.publicKey) {
        vpn.wireguard.publicKey = b64();
        vpn.wireguard.privateKey = b64();
      }
      vpn.wireguard.accounts.push({
        id: uid(), user: data.user, address: data.address, allowedClient: data.allowedClient,
        psk: data.pskOn ? b64() : "", privateKey: b64(),
      });
      await ctx.save("vpn", vpn, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
        vpn.wireguard.accounts = vpn.wireguard.accounts.filter((a) => a.id !== b.dataset.del);
        await ctx.save("vpn", vpn, { refresh: true });
      };
    });
    root.querySelectorAll("[data-exp]").forEach((b) => {
      b.onclick = () => guard(null, async () => {
        const { download } = await import("./api.js");
        await download(`/api/wireguard/${b.dataset.exp}`, "wireguard.conf");
      });
    });
  },
};

const mergePage = {
  titlePt: "VPN Merge", titleEn: "VPN Merge", groupPt: "Servidor VPN", groupEn: "VPN Server",
  render(cfg) {
    const m = cfg.vpn.merge;
    const rows = m.servers.map((s) => `<tr><td>${esc(s.desc)}</td><td>${esc(s.type)}</td><td>${esc(s.server || "—")}</td><td>${s.enabled ? t("Ativo", "On") : t("Desativado", "Off")}</td><td><button class="btn-text danger" data-del="${esc(s.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    const clients = cfg.clients.map((c) => {
      const hit = m.clients.find((x) => x.id === c.id);
      return `<tr><td>${esc(c.name)}</td><td>${esc(hit?.server || "—")}</td></tr>`;
    }).join("");
    return `<form id="merge">${card("VPN Merge", `<div class="grid-2">
      ${check("enabled", m.enabled, t("Ativar VPN Merge", "Enable VPN Merge"))}
      ${field(t("Modo", "Mode"), sel("mode", m.mode, [["all", t("Todos os clientes", "All clients")], ["custom", t("Personalizado", "Custom")]]))}
      ${field(t("Servidor para todos", "Server for all clients"), sel("allServer", m.allServer, [["", "—"], ...m.servers.map((s) => [s.id, s.desc])]))}
    </div><p class="muted">${t("Os aparelhos da casa passam a sair por um ou mais VPN remotos, sem instalar cliente em cada um.", "Home devices exit through one or more remote VPNs, without a client on each device.")}</p>`, saveBtn())}
    ${card(t("Servidores", "Server list"), `<div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>${table([t("Descrição", "Description"), t("Tipo", "Type"), t("Servidor", "Server"), t("Status", "Status"), ""], rows)}`)}
    ${card(t("Clientes", "Client list"), table([t("Dispositivo", "Device"), "VPN"], m.mode === "custom" ? clients : `<tr><td colspan="2">${t("Modo todos os clientes.", "All clients mode.")} ${esc(m.servers.find((s) => s.id === m.allServer)?.desc || "—")}</td></tr>`))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#merge");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
      Object.assign(vpn.merge, { enabled: !!d.enabled, mode: d.mode, allServer: d.allServer });
      await ctx.save("vpn", vpn);
    });
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: t("Servidor VPN", "VPN server"),
        body: `<div class="grid-2">
          ${field(t("Descrição", "Description"), text("desc", ""))}
          ${field(t("Tipo", "VPN type"), sel("type", "wireguard", ["wireguard", "openvpn", "pptp", "l2tp"]))}
          ${field(t("Servidor", "Server address"), text("server", ""))}
          ${field(t("Usuário", "Username"), text("user", ""))}
          ${field(t("Senha", "Password"), pass("password", ""))}
          ${field(t("Chave pré-compartilhada", "Pre-shared key"), text("psk", ""))}
        </div>`,
      });
      if (!data?.desc) return;
      const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
      vpn.merge.servers.push({ id: uid(), desc: data.desc, type: data.type, server: data.server, user: data.user, password: data.password, psk: data.psk, enabled: true });
      await ctx.save("vpn", vpn, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        const vpn = JSON.parse(JSON.stringify(ctx.cfg.vpn));
        vpn.merge.servers = vpn.merge.servers.filter((s) => s.id !== b.dataset.del);
        await ctx.save("vpn", vpn, { refresh: true });
      };
    });
  },
};

export const pages = {
  "hs-check": checkPage,
  parental: parentalPage,
  qos: qosPage,
  "hs-more": morePage,
  firewall: firewallPage,
  access: accessPage,
  binding: bindingPage,
  alg: algPage,
  isolation: isolationPage,
  forward: forwardPage,
  trigger: triggerPage,
  dmz: dmzPage,
  upnp: upnpPage,
  openvpn: openvpnPage,
  pptp: vpnAccountPage("pptp", "PPTP"),
  l2tp: vpnAccountPage("l2tp", "L2TP/IPSec"),
  wireguard: wireguardPage,
  vpnmerge: mergePage,
};

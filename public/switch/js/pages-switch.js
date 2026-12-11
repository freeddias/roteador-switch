import { t } from "./i18n.js";
import { page, esc, field, opts, card, applyBtn, crumbs, table, tools, btn, modal, formObj, confirmBox, tagOf, selected } from "./ui.js";

function head(group, title) {
  return `${crumbs([group, title])}<h1>${esc(title)}</h1>`;
}
const PM = () => t("Gerenciamento de portas", "Port Management");
const VLAN = () => t("Gerenciamento de VLAN", "VLAN Management");

function speeds(port) {
  const all = [["auto", "Auto"], ["10", "10"], ["100", "100"], ["1000", "1000"], ["10000", "10G"]];
  return all.filter((item, i) => i === 0 || Number(item[0]) <= port.speedCap);
}

page("ports", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr>
    <td><input type="radio" name="sel" value="${esc(p.id)}"></td>
    <td>${esc(p.id)}</td><td>${esc(p.desc)}</td>
    <td>${p.admin ? "Up" : "Down"}</td>
    <td>${p.oper?.up ? `${p.oper.speed} / ${esc(p.oper.duplex)}` : esc(t("Inativo", "Down"))}</td>
    <td>${esc(p.speed)}</td><td>${esc(p.lag || "—")}</td><td>${esc(p.vlanMode)}/${p.pvid}</td>
  </tr>`);
  return `${head(PM(), t("Configurações de porta", "Port Settings"))}
    ${tools(`${btn("edit", t("Editar", "Edit"))}${btn("copy", t("Copiar configurações", "Copy Settings"))}`)}
    ${table(["", t("Porta", "Port"), t("Descrição", "Description"), "Admin", t("Operacional", "Operational"), t("Velocidade", "Speed"), "LAG", "VLAN"], rows)}`;
}, (root, ctx) => {
  const one = () => ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
  root.querySelector("#edit").onclick = () => {
    const port = one();
    if (!port || !ctx.can) return;
    modal(`${t("Editar", "Edit")} ${port.id}`, `
      ${field(t("Descrição", "Description"), `<input name="desc" value="${esc(port.desc)}">`)}
      ${field(t("Status administrativo", "Administrative status"), `<select name="admin">${opts([["up", "Up"], ["down", "Down"]], port.admin ? "up" : "down")}</select>`)}
      ${field(t("Cabo conectado", "Cable connected"), `<input type="checkbox" name="cable" ${port.cable ? "checked" : ""}> ${esc(t("Simulação de link físico", "Physical link simulation"))}`)}
      ${field(t("Velocidade", "Speed"), `<select name="speed">${opts(speeds(port), port.speed)}</select>`)}
      ${field("Duplex", `<select name="duplex">${opts([["auto", "Auto"], ["full", "Full"], ["half", "Half"]], port.duplex)}</select>`)}
      ${field(t("Controle de fluxo", "Flow control"), `<select name="flow">${opts([["off", "Off"], ["on", "On"], ["auto", "Auto"]], port.flow)}</select>`)}
      ${port.media === "copper" ? field("MDIX", `<select name="mdix">${opts([["auto", "Auto"], ["mdi", "MDI"], ["mdix", "MDIX"]], port.mdix)}</select>`) : ""}
      ${field(t("Porta protegida", "Protected port"), `<input type="checkbox" name="protected" ${port.protected ? "checked" : ""}>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("ports", [{
        id: port.id, desc: d.desc, admin: d.admin === "up", cable: !!d.cable, speed: d.speed,
        duplex: d.duplex, flow: d.flow, mdix: d.mdix || port.mdix, protected: !!d.protected,
      }]);
      return res !== false;
    });
  };
  root.querySelector("#copy").onclick = () => {
    const port = one();
    if (!port || !ctx.can) return;
    const boxes = ctx.state.ports.filter((p) => p.id !== port.id).map((p) => `<label><input type="checkbox" name="to" value="${esc(p.id)}"> ${esc(p.id)}</label>`).join("");
    modal(t("Copiar configurações", "Copy Settings"), `${field(t("Origem", "Source"), `<input value="${esc(port.id)}" disabled>`)}${field(t("Destino", "Destination"), `<span class="checks">${boxes}</span>`)}`, async (el) => {
      const to = [...el.querySelectorAll('input[name="to"]:checked')].map((n) => n.value);
      const res = await ctx.act({ op: "copy-ports", from: port.id, to });
      return !res.error;
    });
  };
});

page("err", (ctx) => {
  const e = ctx.state.errRecovery;
  const bad = ctx.state.ports.filter((p) => p.errDisable);
  return `${head(PM(), t("Recuperação de erro", "Error Recovery Settings"))}
    ${card(t("Recuperação automática", "Automatic recovery"), `<form id="f">
      ${field("Port security", `<input type="checkbox" name="psecure" ${e.psecure ? "checked" : ""}>`)}
      ${field("BPDU Guard", `<input type="checkbox" name="bpdu" ${e.bpdu ? "checked" : ""}>`)}
      ${field("Loopback", `<input type="checkbox" name="loopback" ${e.loopback ? "checked" : ""}>`)}
      ${field(t("Tempestade", "Storm"), `<input type="checkbox" name="storm" ${e.storm ? "checked" : ""}>`)}
      ${field("UDLD", `<input type="checkbox" name="udld" ${e.udld ? "checked" : ""}>`)}
      ${field(t("Intervalo (s)", "Interval (s)"), `<input name="interval" type="number" min="30" value="${e.interval}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card("Err-disable", `${tools(btn("clear", t("Reativar interfaces", "Reactivate interfaces")))}
      ${table([t("Porta", "Port"), t("Motivo", "Reason")], bad.map((p) => `<tr><td>${esc(p.id)}</td><td>${esc(p.errDisable)}</td></tr>`))}`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    d.interval = Number(d.interval);
    await ctx.save("errRecovery", d);
  };
  root.querySelector("#clear").onclick = async () => { if (ctx.can) await ctx.act({ op: "clear-err" }); };
});

page("lbd", (ctx) => {
  const l = ctx.state.loopback;
  const rows = ctx.state.ports.map((p) => `<tr><td>${esc(p.id)}</td><td><input type="checkbox" data-port="${esc(p.id)}" ${p.lbd ? "checked" : ""}></td><td>${esc(p.errDisable === "loopback" ? "Loop" : t("Normal", "Normal"))}</td></tr>`);
  return `${head(PM(), t("Detecção de loopback", "Loopback Detection"))}
    ${card(t("Global", "Global"), `<form id="f">
      ${field(t("Estado", "State"), `<input type="checkbox" name="enabled" ${l.enabled ? "checked" : ""}> ${esc(t("Ativar", "Enable"))}`)}
      ${field(t("Intervalo (s)", "Interval (s)"), `<input name="interval" type="number" value="${l.interval}">`)}
      ${field(t("Ação", "Action"), `<select name="action">${opts([["shutdown", "Shutdown"], ["log", "Log"]], l.action)}</select>`)}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Interfaces", "Interfaces"), `${tools(btn("sim", t("Simular loop na porta selecionada", "Simulate a loop on the selected port")))}
      ${table([t("Porta", "Port"), t("Ativa", "Enabled"), t("Estado", "Status")], rows)}`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const ports = [...root.querySelectorAll("[data-port]")].map((el) => ({ id: el.dataset.port, lbd: el.checked }));
    await ctx.save("loopback", { enabled: !!d.enabled, interval: Number(d.interval), action: d.action, ports });
  };
  root.querySelector("#sim").onclick = async () => {
    const port = root.querySelector("[data-port]:checked")?.dataset.port;
    if (!port || !ctx.can) return;
    await ctx.act({ op: "simulate-loop", port });
  };
});

page("lag", (ctx) => {
  const rows = ctx.state.lags.map((l) => `<tr><td><input type="checkbox" name="sel" value="${esc(l.id)}"></td><td>${esc(l.id)}</td><td>${esc(l.name)}</td><td>${esc(l.mode)}</td><td>${esc(l.members.join(", "))}</td><td>${l.up ? "Up" : "Down"}</td><td>${esc(l.vlanMode)}/${l.pvid}</td></tr>`);
  return `${head(PM(), t("Agregação de links", "Link Aggregation"))}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("edit", t("Editar", "Edit"))}${btn("del", t("Excluir", "Delete"))}`)}
    <p class="note">${esc(t("Até 8 LAGs. Membros precisam ter a mesma velocidade e não podem estar em outro LAG. LACP sobe se ao menos um membro tiver link.", "Up to 8 LAGs. Members must share the same speed and cannot belong to another LAG. LACP comes up when at least one member has link."))}</p>
    ${table(["", "LAG", t("Nome", "Name"), t("Modo", "Mode"), t("Membros", "Members"), "Link", "VLAN"], rows)}`;
}, (root, ctx) => {
  const free = () => ctx.state.ports.filter((p) => !p.lag);
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    const used = new Set(ctx.state.lags.map((l) => l.id));
    const ids = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => "LAG" + n).filter((id) => !used.has(id));
    const boxes = free().map((p) => `<label><input type="checkbox" name="members" value="${esc(p.id)}"> ${esc(p.id)}</label>`).join("");
    modal(t("Adicionar LAG", "Add LAG"), `
      ${field("LAG", `<select name="id">${opts(ids.map((id) => [id, id]), ids[0] || "")}</select>`)}
      ${field(t("Nome", "Name"), `<input name="name">`)}
      ${field(t("Modo", "Mode"), `<select name="mode">${opts([["lacp", "LACP"], ["static", t("Estático", "Static")]], "lacp")}</select>`)}
      ${field(t("Membros", "Members"), `<span class="checks">${boxes}</span>`)}
    `, async (el) => {
      const d = formObj(el);
      const members = [...el.querySelectorAll('input[name="members"]:checked')].map((n) => n.value);
      const res = await ctx.act({ op: "add-lag", id: d.id, name: d.name, mode: d.mode, members });
      return !res.error;
    });
  };
  root.querySelector("#edit").onclick = () => {
    const id = selected(root)[0];
    const lag = ctx.state.lags.find((l) => l.id === id);
    if (!lag || !ctx.can) return;
    const vlans = ctx.state.vlans.map((v) => [v.id, `${v.id} ${v.name}`]);
    modal(lag.id, `
      ${field(t("Nome", "Name"), `<input name="name" value="${esc(lag.name)}">`)}
      ${field(t("Modo", "Mode"), `<select name="mode">${opts([["lacp", "LACP"], ["static", t("Estático", "Static")]], lag.mode)}</select>`)}
      ${field("Admin", `<select name="admin">${opts([["up", "Up"], ["down", "Down"]], lag.admin ? "up" : "down")}</select>`)}
      ${field(t("Modo de VLAN", "VLAN mode"), `<select name="vlanMode">${opts([["access", "Access"], ["trunk", "Trunk"], ["general", "General"]], lag.vlanMode)}</select>`)}
      ${field("PVID", `<select name="pvid">${opts(vlans, lag.pvid)}</select>`)}
      ${field(t("Tronco: todas as VLANs", "Trunk: all VLANs"), `<input type="checkbox" name="trunkAll" ${lag.trunkAll ? "checked" : ""}>`)}
      ${field(t("VLANs permitidas", "Allowed VLANs"), `<input name="allowed" value="${esc((lag.allowed || []).join(","))}">`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({
        op: "edit-lag", id: lag.id, name: d.name, mode: d.mode, admin: d.admin === "up",
        vlanMode: d.vlanMode, pvid: Number(d.pvid), trunkAll: !!d.trunkAll,
        allowed: String(d.allowed || "").split(",").map((n) => Number(n.trim())).filter((n) => n > 0),
      });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const ids = selected(root);
    if (!ids.length || !ctx.can) return;
    if (!(await confirmBox(t("Excluir", "Delete"), ids.join(", ")))) return;
    await ctx.act({ op: "delete-lag", ids });
  };
});

page("poe", (ctx) => {
  const p = ctx.state.poe;
  const rows = ctx.state.ports.filter((port) => port.media === "copper").map((port) => `<tr>
    <td><input type="radio" name="sel" value="${esc(port.id)}"></td>
    <td>${esc(port.id)}</td><td>${port.poeAdmin ? t("Ativo", "Enabled") : t("Desativado", "Disabled")}</td>
    <td>${esc(port.poePriority)}</td><td>${port.poeLimit}</td>
    <td>${port.pd && port.cable ? port.pd.class : "—"}</td>
    <td>${port.oper?.poeMw ? (port.oper.poeMw / 1000).toFixed(1) : "0"}</td>
    <td>${esc(port.oper?.poe || "")}</td><td>${esc(port.pd?.name || "")}</td>
  </tr>`);
  return `${head(PM(), "PoE")}
    ${card(t("Propriedades", "Properties"), `<form id="f">
      ${field(t("Modo de energia", "Power mode"), `<select name="mode">${opts([["class", "Class Limit"], ["port", "Port Limit"]], p.mode)}</select>`)}
      ${field("Traps", `<input type="checkbox" name="traps" ${p.traps ? "checked" : ""}>`)}
      ${field(t("Limiar (%)", "Threshold (%)"), `<input name="threshold" type="number" min="1" max="100" value="${p.threshold}">`)}
      ${field(t("Orçamento", "Budget"), `<input value="195 W" disabled>`)}
      ${field(t("Em uso", "Used"), `<input value="${((p.oper?.used || 0) / 1000).toFixed(1)} W" disabled>`)}
      <p class="note">${esc(t("Ao mudar de Class Limit para Port Limit, desligue e religue as portas PoE, como no equipamento.", "When changing between Class Limit and Port Limit, disable and re-enable the PoE ports, as on the device."))}</p>
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Configurações e estatísticas", "Settings and statistics"), `
      ${tools(btn("edit", t("Editar", "Edit")))}
      ${table(["", t("Porta", "Port"), "Admin", t("Prioridade", "Priority"), t("Limite (mW)", "Limit (mW)"), t("Classe", "Class"), "W", t("Estado", "Status"), "PD"], rows)}
    `)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await ctx.save("poe", { mode: d.mode, traps: !!d.traps, threshold: Number(d.threshold) });
  };
  root.querySelector("#edit").onclick = () => {
    const port = ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
    if (!port || !ctx.can) return;
    modal(`PoE ${port.id}`, `
      ${field("Admin", `<select name="poeAdmin">${opts([["on", t("Ativar", "Enable")], ["off", t("Desativar", "Disable")]], port.poeAdmin ? "on" : "off")}</select>`)}
      ${field(t("Prioridade", "Priority"), `<select name="poePriority">${opts([["critical", "Critical"], ["high", "High"], ["low", "Low"]], port.poePriority)}</select>`)}
      ${field(t("Limite (mW)", "Limit (mW)"), `<input name="poeLimit" type="number" min="0" max="30000" value="${port.poeLimit}">`)}
      ${field("4-pair", `<input type="checkbox" name="poeForce4" ${port.poeForce4 ? "checked" : ""}>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("ports", [{ id: port.id, poeAdmin: d.poeAdmin === "on", poePriority: d.poePriority, poeLimit: Number(d.poeLimit), poeForce4: !!d.poeForce4 }]);
      return res !== false;
    });
  };
});

page("green", (ctx) => {
  const g = ctx.state.green;
  const rows = ctx.state.ports.filter((p) => p.media === "copper").map((p) => `<tr><td>${esc(p.id)}</td><td><input type="checkbox" data-eee="${esc(p.id)}" ${p.eee ? "checked" : ""}></td><td><input type="checkbox" data-short="${esc(p.id)}" ${p.shortReach ? "checked" : ""}></td><td>${p.oper?.up ? "Active" : "Low power"}</td></tr>`);
  return `${head(PM(), "Green Ethernet")}
    ${card("802.3az EEE", `<form id="f">
      ${field("EEE", `<input type="checkbox" name="eee" ${g.eee ? "checked" : ""}>`)}
      ${field("Short Reach", `<input type="checkbox" name="shortReach" ${g.shortReach ? "checked" : ""}>`)}
      ${field("Energy Detect", `<input type="checkbox" name="energyDetect" ${g.energyDetect ? "checked" : ""}>`)}
      ${applyBtn(ctx.can)}
      ${table([t("Porta", "Port"), "EEE", "Short Reach", t("Estado", "Status")], rows)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const ports = ctx.state.ports.filter((p) => p.media === "copper").map((p) => ({
      id: p.id,
      eee: root.querySelector(`[data-eee="${p.id}"]`).checked,
      shortReach: root.querySelector(`[data-short="${p.id}"]`).checked,
    }));
    await ctx.save("green", { eee: !!d.eee, shortReach: !!d.shortReach, energyDetect: !!d.energyDetect, ports });
  };
});

page("udld", (ctx) => {
  const u = ctx.state.udld;
  const rows = ctx.state.ports.map((p) => `<tr><td>${esc(p.id)}</td><td><select data-udld="${esc(p.id)}">${opts([["disable", t("Desativar", "Disable")], ["normal", "Normal"], ["aggressive", "Aggressive"]], p.udld)}</select></td><td>${p.oper?.up && p.udld !== "disable" && u.enabled ? "Bidirectional" : "—"}</td></tr>`);
  return `${head(PM(), "UDLD")}
    ${card(t("Global", "Global"), `<form id="f">
      ${field("UDLD", `<input type="checkbox" name="enabled" ${u.enabled ? "checked" : ""}>`)}
      ${field("Aggressive", `<input type="checkbox" name="aggressive" ${u.aggressive ? "checked" : ""}>`)}
      ${field(t("Mensagem (s)", "Message interval (s)"), `<input name="message" type="number" value="${u.message}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Interfaces", "Interfaces"), `<form id="if">${table([t("Porta", "Port"), t("Modo", "Mode"), t("Vizinho", "Neighbor")], rows)}${applyBtn(ctx.can)}</form>`)}`;
}, (root, ctx) => {
  const ports = () => ctx.state.ports.map((p) => ({ id: p.id, udld: root.querySelector(`[data-udld="${p.id}"]`).value }));
  const send = (extra) => ctx.save("udld", { ...extra, ports: ports() });
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await send({ enabled: !!d.enabled, aggressive: !!d.aggressive, message: Number(d.message) });
  };
  root.querySelector("#if").onsubmit = async (e) => {
    e.preventDefault();
    const u = ctx.state.udld;
    await send({ enabled: u.enabled, aggressive: u.aggressive, message: u.message });
  };
});

page("smartport", (ctx) => {
  const boxes = ctx.state.ports.map((p) => `<label><input type="checkbox" name="ports" value="${esc(p.id)}"> ${esc(p.id)} <small>(${esc(p.smartport)})</small></label>`).join("");
  return `${head("Smartport", "Smartport")}
    ${card(t("Global", "Global"), `<form id="g">
      ${field("Smartport", `<input type="checkbox" name="enabled" ${ctx.state.smartport.enabled ? "checked" : ""}> ${esc(t("Ativar", "Enable"))}`)}
      ${field(t("Automático", "Auto"), `<input type="checkbox" name="auto" ${ctx.state.smartport.auto ? "checked" : ""}>`, esc(t("Quando automático, o tipo ainda é aplicado manualmente neste simulador.", "When auto is on, the type is still applied manually in this simulator.")))}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Aplicar macro", "Apply macro"), `<form id="f">
      ${field(t("Tipo", "Type"), `<select name="type">${opts([
        ["desktop", "Desktop"], ["phone", t("Telefone + Desktop", "Phone + Desktop")], ["ap", "Access Point"],
        ["switch", "Switch"], ["router", t("Roteador", "Router")], ["printer", t("Impressora", "Printer")], ["default", t("Padrão", "Default")],
      ], "desktop")}</select>`)}
      ${field(t("VLAN de dados", "Data VLAN"), `<select name="dataVlan">${opts(ctx.state.vlans.map((v) => [v.id, `${v.id} ${v.name}`]), 1)}</select>`)}
      ${field(t("VLAN de voz", "Voice VLAN"), `<select name="voiceVlan">${opts([[0, "—"], ...ctx.state.vlans.map((v) => [v.id, `${v.id} ${v.name}`])], 0)}</select>`)}
      ${field(t("Portas", "Ports"), `<span class="checks">${boxes}</span>`)}
      <p class="note">${esc(t("Telefone marca a VLAN de voz e liga PortFast. Switch e roteador viram tronco de todas as VLANs. AP liga PoE.", "Phone enables the voice VLAN and PortFast. Switch and router become trunks of all VLANs. AP enables PoE."))}</p>
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#g").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await ctx.save("smartport", { enabled: !!d.enabled, auto: !!d.auto });
  };
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const ports = [...e.target.querySelectorAll('input[name="ports"]:checked')].map((n) => n.value);
    await ctx.act({ op: "smartport", ports, type: d.type, dataVlan: Number(d.dataVlan), voiceVlan: Number(d.voiceVlan) });
  };
});

page("vlans", (ctx) => {
  const rows = ctx.state.vlans.map((v) => `<tr><td>${v.id === 1 ? "" : `<input type="checkbox" name="sel" value="${v.id}">`}</td><td>${v.id}</td><td>${esc(v.name)}</td><td>${v.state ? "Enabled" : "Disabled"}</td></tr>`);
  return `${head(VLAN(), t("Configurações de VLAN", "VLAN Settings"))}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}`)}
    ${table(["", "VLAN ID", t("Nome", "Name"), t("Estado", "State")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal(t("Adicionar VLAN", "Add VLAN"), `
      ${field(t("Tipo", "Type"), `<select name="kind">${opts([["one", t("VLAN única", "Single VLAN")], ["range", t("Intervalo", "Range")]], "one")}</select>`)}
      ${field("VLAN ID", `<input name="id" placeholder="10">`)}
      ${field(t("Nome", "Name"), `<input name="name" placeholder="Dados">`)}
      ${field(t("Intervalo", "Range"), `<input name="spec" placeholder="10-20,30">`, "2–4094")}
    `, async (el) => {
      const d = formObj(el);
      const res = d.kind === "range"
        ? await ctx.act({ op: "add-vlan", range: true, spec: d.spec })
        : await ctx.act({ op: "add-vlan", id: Number(d.id), name: d.name });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const ids = selected(root).map(Number);
    if (!ids.length || !ctx.can) return;
    if (!(await confirmBox(t("Excluir VLAN", "Delete VLAN"), ids.join(", ")))) return;
    await ctx.act({ op: "delete-vlan", ids });
  };
});

page("vlanif", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr>
    <td><input type="radio" name="sel" value="${esc(p.id)}"></td>
    <td>${esc(p.id)}</td><td>${esc(p.vlanMode)}</td><td>${p.pvid}</td>
    <td>${p.trunkAll ? t("todas", "all") : esc((p.allowed || []).join(",") || "—")}</td>
    <td>${esc(p.frame)}</td><td>${p.lag ? esc(p.lag) : "—"}</td>
  </tr>`);
  return `${head(VLAN(), t("Configurações de interface", "Interface Settings"))}
    ${tools(btn("edit", t("Editar", "Edit")))}
    <p class="note">${esc(t("Access: uma VLAN sem tag. Trunk: nativa sem tag e as demais com tag. General: 802.1Q livre. Customer: QinQ.", "Access: one untagged VLAN. Trunk: native untagged and the rest tagged. General: full 802.1Q. Customer: QinQ."))}</p>
    ${table(["", t("Interface", "Interface"), t("Modo", "Mode"), "PVID", t("Permitidas", "Allowed"), t("Quadro", "Frame"), "LAG"], rows)}`;
}, (root, ctx) => {
  root.querySelector("#edit").onclick = () => {
    const port = ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
    if (!port || !ctx.can || port.lag) return;
    const vlans = ctx.state.vlans.map((v) => [v.id, `${v.id} ${v.name}`]);
    modal(port.id, `
      ${field(t("Modo", "Mode"), `<select name="vlanMode">${opts([["access", "Access"], ["trunk", "Trunk"], ["general", "General"], ["customer", "Customer"]], port.vlanMode)}</select>`)}
      ${field(t("VLAN nativa / PVID", "Native VLAN / PVID"), `<select name="pvid">${opts(vlans, port.pvid)}</select>`)}
      ${field(t("Todas as VLANs no tronco", "All VLANs on trunk"), `<input type="checkbox" name="trunkAll" ${port.trunkAll ? "checked" : ""}>`)}
      ${field(t("VLANs com tag", "Tagged VLANs"), `<input name="allowed" value="${esc((port.allowed || []).join(","))}">`)}
      ${field(t("Tipo de quadro", "Frame type"), `<select name="frame">${opts([["all", "Admit All"], ["tagged", "Admit Tagged Only"], ["untagged", "Admit Untagged Only"]], port.frame)}</select>`)}
      ${field(t("Filtro de ingresso", "Ingress filtering"), `<input type="checkbox" name="ingress" ${port.ingress ? "checked" : ""}>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("ports", [{
        id: port.id,
        vlanMode: d.vlanMode,
        pvid: Number(d.pvid),
        trunkAll: !!d.trunkAll,
        allowed: String(d.allowed || "").split(",").map((n) => Number(n.trim())).filter((n) => n > 1),
        frame: d.frame,
        ingress: !!d.ingress,
      }]);
      return res !== false;
    });
  };
});

page("portvlan", (ctx) => {
  const vlans = ctx.state.vlans.map((v) => [v.id, `${v.id} ${v.name}`]);
  return `${head(VLAN(), t("Porta para VLAN", "Port to VLAN"))}
    <form id="go" class="tools">
      <select name="vlan">${opts(vlans, 1)}</select>
      <button class="primary" type="submit">${esc(t("Ir", "Go"))}</button>
    </form>
    <form id="f"><div id="matrix"></div>${applyBtn(ctx.can)}</form>`;
}, (root, ctx) => {
  const draw = (vlan) => {
    const rows = ctx.state.ports.map((p) => {
      const tag = tagOf(p, vlan, ctx.state.voice);
      const radio = (value) => `<input type="radio" name="m-${p.id}" value="${value}" ${tag === value ? "checked" : ""} ${p.lag ? "disabled" : ""}>`;
      return `<tr><td>${esc(p.id)}</td><td>${esc(p.vlanMode)}</td><td>${radio("U")} U</td><td>${radio("T")} T</td><td>${radio("E")} E</td></tr>`;
    });
    root.querySelector("#matrix").innerHTML = table([t("Interface", "Interface"), t("Modo", "Mode"), "Untagged", "Tagged", "Excluded"], rows);
  };
  draw(ctx.state.vlans[0].id);
  root.querySelector("#go").onsubmit = (e) => {
    e.preventDefault();
    draw(Number(formObj(e.target).vlan));
  };
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const vlan = Number(formObj(root.querySelector("#go")).vlan);
    const rows = ctx.state.ports.filter((p) => !p.lag).map((p) => ({
      port: p.id,
      tag: root.querySelector(`input[name="m-${p.id}"]:checked`)?.value || "E",
    }));
    await ctx.act({ op: "port-vlan", vlan, rows });
  };
});

page("voice", (ctx) => {
  const v = ctx.state.voice;
  const rows = ctx.state.ports.filter((p) => p.media === "copper").map((p) => `<tr><td>${esc(p.id)}</td><td><input type="checkbox" data-voice="${esc(p.id)}" ${p.voice ? "checked" : ""}></td><td>${p.vlanMode}</td></tr>`);
  return `${head(VLAN(), t("VLAN de voz", "Voice VLAN"))}
    ${card(t("Propriedades", "Properties"), `<form id="f">
      ${field(t("Estado", "State"), `<input type="checkbox" name="enabled" ${v.enabled ? "checked" : ""}>`)}
      ${field("VLAN", `<select name="vlan">${opts(ctx.state.vlans.map((n) => [n.id, `${n.id} ${n.name}`]), v.vlan)}</select>`)}
      ${field("CoS", `<input name="cos" type="number" min="0" max="7" value="${v.cos}">`)}
      ${field("DSCP", `<input name="dscp" type="number" min="0" max="63" value="${v.dscp}">`)}
      ${field("Remark", `<input type="checkbox" name="remark" ${v.remark ? "checked" : ""}>`)}
      ${table([t("Porta", "Port"), t("Voz", "Voice"), t("Modo", "Mode")], rows)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const ports = [...root.querySelectorAll("[data-voice]")].map((el) => ({ id: el.dataset.voice, voice: el.checked }));
    await ctx.save("voice", { enabled: !!d.enabled, vlan: Number(d.vlan), cos: Number(d.cos), dscp: Number(d.dscp), remark: !!d.remark, ports });
  };
});

page("gvrp", (ctx) => {
  const g = ctx.state.gvrp;
  const rows = ctx.state.ports.map((p) => `<tr><td>${esc(p.id)}</td><td><input type="checkbox" data-gvrp="${esc(p.id)}" ${p.gvrp ? "checked" : ""} ${p.vlanMode === "general" ? "" : "disabled"}></td><td>${esc(p.vlanMode)}</td></tr>`);
  return `${head(VLAN(), "GVRP")}
    ${card("GVRP", `<form id="f">
      ${field("GVRP", `<input type="checkbox" name="enabled" ${g.enabled ? "checked" : ""}>`)}
      ${field("Join (ms)", `<input name="join" type="number" value="${g.join}">`)}
      ${field("Leave (ms)", `<input name="leave" type="number" value="${g.leave}">`)}
      ${field("Leave All (ms)", `<input name="leaveAll" type="number" value="${g.leaveAll}">`)}
      <p class="note">${esc(t("O GVRP só é marcado em portas no modo General.", "GVRP can be enabled on General mode ports."))}</p>
      ${table([t("Porta", "Port"), "GVRP", t("Modo", "Mode")], rows)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const ports = [...root.querySelectorAll("[data-gvrp]")].map((el) => ({ id: el.dataset.gvrp, gvrp: el.checked }));
    await ctx.save("gvrp", { enabled: !!d.enabled, join: Number(d.join), leave: Number(d.leave), leaveAll: Number(d.leaveAll), ports });
  };
});

function stpGlobals(ctx) {
  const s = ctx.state.stp;
  const pri = [];
  for (let n = 0; n <= 61440; n += 4096) pri.push([n, String(n)]);
  return { s, pri };
}

page("stp", (ctx) => {
  const { s, pri } = stpGlobals(ctx);
  return `${head("Spanning Tree", t("Status e configurações globais", "STP Status & Global Settings"))}
    ${card(t("Status", "Status"), `
      <div class="row"><span class="lbl">Bridge ID</span><span class="ctrl">${esc(s.oper?.bridgeId || "")}</span></div>
      <div class="row"><span class="lbl">Root ID</span><span class="ctrl">${esc(s.oper?.rootId || "")}</span></div>
      <div class="row"><span class="lbl">${esc(t("Porta raiz", "Root port"))}</span><span class="ctrl">${esc(s.oper?.rootPort || "—")}</span></div>
      <div class="row"><span class="lbl">${esc(t("Este switch é a raiz", "This switch is root"))}</span><span class="ctrl">${s.oper?.root ? t("Sim", "Yes") : t("Não", "No")}</span></div>
      <p class="note">${esc(t("No laboratório, TE1 e GE24 chegam ao mesmo roteador (prioridade 32768, MAC 00:0A:F4:11:00:01). Se este switch não for a raiz, GE24 fica Alternate/Discarding.", "In this lab, TE1 and GE24 both reach the same router (priority 32768, MAC 00:0A:F4:11:00:01). If this switch is not root, GE24 stays Alternate/Discarding."))}</p>
    `)}
    ${card(t("Global", "Global"), `<form id="f">
      ${field("STP", `<input type="checkbox" name="enabled" ${s.enabled ? "checked" : ""}>`)}
      ${field(t("Modo", "Mode"), `<select name="mode">${opts([["stp", "STP"], ["rstp", "RSTP"], ["mstp", "MSTP"]], s.mode)}</select>`)}
      ${field(t("Prioridade", "Priority"), `<select name="priority">${opts(pri, s.priority)}</select>`)}
      ${field("Hello", `<input name="hello" type="number" min="1" max="10" value="${s.hello}">`)}
      ${field("Max Age", `<input name="maxAge" type="number" min="6" max="40" value="${s.maxAge}">`)}
      ${field("Forward Delay", `<input name="forwardDelay" type="number" min="4" max="30" value="${s.forwardDelay}">`)}
      ${field("BPDU", `<select name="bpdu">${opts([["flooding", "Flooding"], ["filtering", "Filtering"]], s.bpdu)}</select>`)}
      ${field("Path cost", `<select name="pathCost">${opts([["long", "Long"], ["short", "Short"]], s.pathCost)}</select>`)}
      ${field(t("Região MSTP", "MSTP region"), `<input name="region" value="${esc(s.region)}">`)}
      ${field(t("Revisão", "Revision"), `<input name="revision" type="number" value="${s.revision}">`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await ctx.save("stp", {
      enabled: !!d.enabled, mode: d.mode, priority: Number(d.priority), hello: Number(d.hello),
      maxAge: Number(d.maxAge), forwardDelay: Number(d.forwardDelay), bpdu: d.bpdu, pathCost: d.pathCost,
      region: d.region, revision: Number(d.revision),
    });
  };
});

function stpPayload(ctx, ports) {
  const s = ctx.state.stp;
  return {
    enabled: s.enabled, mode: s.mode, priority: s.priority, hello: s.hello, maxAge: s.maxAge,
    forwardDelay: s.forwardDelay, bpdu: s.bpdu, pathCost: s.pathCost, region: s.region, revision: s.revision,
    ports,
  };
}

page("stpif", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr>
    <td><input type="radio" name="sel" value="${esc(p.id)}"></td>
    <td>${esc(p.id)}</td><td>${p.stp ? t("Sim", "Yes") : t("Não", "No")}</td>
    <td>${p.pathCost || t("auto", "auto")} (${p.oper?.cost || ""})</td>
    <td>${p.stpPriority}</td><td>${esc(p.oper?.stpRole || "")}</td><td>${esc(p.oper?.stpState || "")}</td>
  </tr>`);
  return `${head("Spanning Tree", t("Interface STP", "STP Interface Settings"))}
    ${tools(btn("edit", t("Editar", "Edit")))}
    ${table(["", t("Porta", "Port"), "STP", t("Custo", "Cost"), t("Prioridade", "Priority"), t("Papel", "Role"), t("Estado", "State")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#edit").onclick = () => {
    const port = ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
    if (!port || !ctx.can) return;
    const pri = [];
    for (let n = 0; n <= 240; n += 16) pri.push([n, String(n)]);
    modal(port.id, `
      ${field("STP", `<input type="checkbox" name="stp" ${port.stp ? "checked" : ""}>`)}
      ${field(t("Custo (0 = auto)", "Cost (0 = auto)"), `<input name="pathCost" type="number" min="0" value="${port.pathCost}">`)}
      ${field(t("Prioridade", "Priority"), `<select name="stpPriority">${opts(pri, port.stpPriority)}</select>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("stp", stpPayload(ctx, [{ id: port.id, stp: !!d.stp, pathCost: Number(d.pathCost), stpPriority: Number(d.stpPriority) }]));
      return res !== false;
    });
  };
});

page("rstp", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr>
    <td><input type="radio" name="sel" value="${esc(p.id)}"></td>
    <td>${esc(p.id)}</td><td>${esc(p.p2p)}</td><td>${p.edge ? t("Sim", "Yes") : t("Não", "No")}</td>
    <td>${p.bpduGuard ? "Guard" : "—"}</td><td>${esc(p.guard)}</td>
  </tr>`);
  return `${head("Spanning Tree", t("Interface RSTP", "RSTP Interface Settings"))}
    <p class="note">${esc(t("Edge é o PortFast. Root Guard bloqueia a porta se ela for eleita raiz.", "Edge is PortFast. Root Guard blocks the port if it is elected root."))}</p>
    ${tools(btn("edit", t("Editar", "Edit")))}
    ${table(["", t("Porta", "Port"), "Point-to-point", "Edge", "BPDU Guard", "Guard"], rows)}`;
}, (root, ctx) => {
  root.querySelector("#edit").onclick = () => {
    const port = ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
    if (!port || !ctx.can) return;
    modal(port.id, `
      ${field("Point-to-point", `<select name="p2p">${opts([["auto", "Auto"], ["yes", "Yes"], ["no", "No"]], port.p2p)}</select>`)}
      ${field("Edge / PortFast", `<input type="checkbox" name="edge" ${port.edge ? "checked" : ""}>`)}
      ${field("BPDU Guard", `<input type="checkbox" name="bpduGuard" ${port.bpduGuard ? "checked" : ""}>`)}
      ${field("BPDU Filter", `<input type="checkbox" name="bpduFilter" ${port.bpduFilter ? "checked" : ""}>`)}
      ${field("Guard", `<select name="guard">${opts([["none", "None"], ["root", "Root"], ["loop", "Loop"]], port.guard)}</select>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("stp", stpPayload(ctx, [{
        id: port.id, p2p: d.p2p, edge: !!d.edge, bpduGuard: !!d.bpduGuard, bpduFilter: !!d.bpduFilter, guard: d.guard,
      }]));
      return res !== false;
    });
  };
});

page("macs", (ctx) => {
  const rows = (ctx.state.mac.static || []).map((m) => `<tr><td><input type="checkbox" name="sel" value="${esc(m.vlan + "|" + m.mac)}"></td><td>${m.vlan}</td><td>${esc(m.mac)}</td><td>${esc(m.port)}</td><td>Static</td></tr>`);
  return `${head(t("Tabelas de endereços MAC", "MAC Address Tables"), t("Endereços estáticos", "Static Addresses"))}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}`)}
    ${table(["", "VLAN", "MAC", t("Porta", "Port"), t("Tipo", "Type")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal(t("Endereço estático", "Static address"), `
      ${field("VLAN", `<select name="vlan">${opts(ctx.state.vlans.map((v) => [v.id, v.id]), 1)}</select>`)}
      ${field("MAC", `<input name="mac" placeholder="AA:BB:CC:DD:EE:FF">`)}
      ${field(t("Porta", "Port"), `<select name="port">${opts(ctx.state.ports.map((p) => [p.id, p.id]), "GE1")}</select>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({ op: "add-static-mac", vlan: Number(d.vlan), mac: d.mac, port: d.port });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const macs = selected(root).map((key) => { const [vlan, mac] = key.split("|"); return { vlan: Number(vlan), mac }; });
    if (!macs.length || !ctx.can) return;
    await ctx.act({ op: "delete-static-mac", macs });
  };
});

page("macd", (ctx) => {
  const rows = (ctx.state.operMacs || []).filter((m) => m.type === "dynamic").map((m) => `<tr><td>${m.vlan}</td><td>${esc(m.mac)}</td><td>${esc(m.port)}</td><td>Dynamic</td></tr>`);
  return `${head(t("Tabelas de endereços MAC", "MAC Address Tables"), t("Endereços dinâmicos", "Dynamic Addresses"))}
    ${card(t("Envelhecimento", "Aging"), `<form id="f">
      ${field(t("Segundos", "Seconds"), `<input name="aging" type="number" min="10" value="${ctx.state.mac.aging}">`, "10–1000000")}
      ${applyBtn(ctx.can)}
    </form>`)}
    ${tools(btn("clr", t("Limpar tabela", "Clear table")))}
    ${table(["VLAN", "MAC", t("Porta", "Port"), t("Tipo", "Type")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    await ctx.save("mac", { aging: Number(formObj(e.target).aging) });
  };
  root.querySelector("#clr").onclick = async () => { if (ctx.can) await ctx.act({ op: "clear-mac" }); };
});

page("mcast", (ctx) => {
  const m = ctx.state.multicast;
  return `${head("Multicast", t("Propriedades", "Properties"))}
    ${card(t("Propriedades", "Properties"), `<form id="f">
      ${field(t("Filtragem", "Bridge multicast filtering"), `<input type="checkbox" name="filtering" ${m.filtering ? "checked" : ""}>`)}
      ${field(t("Método", "Forwarding method"), `<select name="forward">${opts([["ip", "IP Group"], ["mac", "MAC Group"]], m.forward)}</select>`)}
      ${field(t("Não registrado", "Unregistered"), `<select name="unregistered">${opts([["forward", "Forward"], ["filter", "Filter"]], m.unregistered)}</select>`)}
      ${field("IGMP Snooping", `<input type="checkbox" name="igmp" ${m.igmp ? "checked" : ""}>`)}
      ${field("MLD Snooping", `<input type="checkbox" name="mld" ${m.mld ? "checked" : ""}>`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await ctx.save("multicast", { ...d, filtering: !!d.filtering, igmp: !!d.igmp, mld: !!d.mld, vlans: ctx.state.multicast.vlans });
  };
});

page("igmp", (ctx) => {
  const rows = ctx.state.multicast.vlans.map((v) => `<tr>
    <td>${v.id}</td>
    <td><input type="checkbox" data-igmp="${v.id}" ${v.igmp ? "checked" : ""}></td>
    <td><input type="checkbox" data-mld="${v.id}" ${v.mld ? "checked" : ""}></td>
    <td><input type="checkbox" data-q="${v.id}" ${v.querier ? "checked" : ""}></td>
    <td><select data-ver="${v.id}">${opts([[2, "IGMPv2"], [3, "IGMPv3"]], v.version)}</select></td>
    <td><input data-int="${v.id}" type="number" value="${v.interval}"></td>
  </tr>`);
  return `${head("Multicast", "IGMP Snooping")}
    ${card("IGMP / MLD", `<form id="f">
      ${table(["VLAN", "IGMP", "MLD", "Querier", t("Versão", "Version"), t("Intervalo", "Interval")], rows)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const m = ctx.state.multicast;
    const vlans = m.vlans.map((v) => ({
      id: v.id,
      igmp: root.querySelector(`[data-igmp="${v.id}"]`).checked,
      mld: root.querySelector(`[data-mld="${v.id}"]`).checked,
      querier: root.querySelector(`[data-q="${v.id}"]`).checked,
      version: Number(root.querySelector(`[data-ver="${v.id}"]`).value),
      interval: Number(root.querySelector(`[data-int="${v.id}"]`).value),
      mrouter: v.mrouter,
    }));
    await ctx.save("multicast", { filtering: m.filtering, forward: m.forward, unregistered: m.unregistered, igmp: m.igmp, mld: m.mld, vlans });
  };
});

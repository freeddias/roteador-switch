import { t } from "./i18n.js";
import { page, esc, field, opts, card, applyBtn, crumbs, table, tools, btn, modal, formObj, confirmBox } from "./ui.js";

function head(group, title) {
  return `${crumbs([group, title])}<h1>${esc(title)}</h1>`;
}

function net(ip, mask) {
  const a = String(ip).split(".").map(Number);
  const m = String(mask).split(".").map(Number);
  if (a.length !== 4 || m.length !== 4) return "";
  return a.map((n, i) => n & m[i]).join(".");
}

page("ipv4", (ctx) => {
  const ip = ctx.state.ipv4;
  return `${head(t("Configuração IPv4", "IPv4 Configuration"), t("Interface IPv4", "IPv4 Interface"))}
    ${card(t("Interface de gerenciamento", "Management interface"), `<form id="f">
      ${field("VLAN", `<select name="vlan">${opts(ctx.state.vlans.map((v) => [v.id, `${v.id} ${v.name}`]), ip.vlan)}</select>`)}
      ${field(t("Tipo", "Type"), `<select name="type">${opts([["static", t("Estático", "Static")], ["dhcp", "DHCP"]], ip.type)}</select>`)}
      ${field("IPv4", `<input name="ip" value="${esc(ip.ip)}">`)}
      ${field(t("Máscara", "Mask"), `<input name="mask" value="${esc(ip.mask)}">`)}
      ${field("Gateway", `<input name="gateway" value="${esc(ip.gateway)}">`)}
      ${field("DNS", `<input type="checkbox" name="dns" ${ip.dns ? "checked" : ""}>`)}
      ${field(t("Domínio", "Domain"), `<input name="domain" value="${esc(ip.domain)}">`)}
      ${field("DNS 1", `<input name="dns1" value="${esc(ip.servers?.[0] || "")}">`)}
      ${field("DNS 2", `<input name="dns2" value="${esc(ip.servers?.[1] || "")}">`)}
      <p class="note">${esc(t("Em DHCP, o laboratório entrega 192.168.1.80. A rota conectada é calculada a partir do IP e da máscara.", "In DHCP, this lab hands out 192.168.1.80. The connected route is derived from the IP and mask."))}</p>
      ${applyBtn(ctx.can)}
    </form>`)}
    ${card(t("Rota conectada", "Connected route"), `<p>${esc(net(ip.ip, ip.mask))} ${esc(ip.mask)} → VLAN ${ip.vlan}</p>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    d.vlan = Number(d.vlan);
    d.dns = !!d.dns;
    await ctx.save("ipv4", d);
  };
});

page("routes", (ctx) => {
  const rows = ctx.state.ipv4.routes.map((r) => `<tr><td><input type="checkbox" name="sel" value="${esc(`${r.dest}|${r.mask}|${r.next}`)}"></td><td>${esc(r.dest)}</td><td>${esc(r.mask)}</td><td>${esc(r.next)}</td><td>${r.metric}</td><td>Static</td></tr>`);
  const ip = ctx.state.ipv4;
  const connected = `<tr><td></td><td>${esc(net(ip.ip, ip.mask))}</td><td>${esc(ip.mask)}</td><td>VLAN ${ip.vlan}</td><td>0</td><td>Connected</td></tr>`;
  return `${head(t("Configuração IPv4", "IPv4 Configuration"), t("Rotas estáticas", "IPv4 Static Routes"))}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}`)}
    ${table(["", t("Destino", "Destination"), t("Máscara", "Mask"), t("Próximo salto", "Next hop"), t("Métrica", "Metric"), t("Tipo", "Type")], [connected, ...rows])}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal(t("Rota estática", "Static route"), `
      ${field(t("Destino", "Destination"), `<input name="dest" placeholder="10.0.0.0">`)}
      ${field(t("Máscara", "Mask"), `<input name="mask" value="255.255.255.0">`)}
      ${field(t("Próximo salto", "Next hop"), `<input name="next" placeholder="192.168.1.1">`)}
      ${field(t("Métrica", "Metric"), `<input name="metric" type="number" value="1">`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({ op: "add-route", dest: d.dest, mask: d.mask, next: d.next, metric: Number(d.metric) });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const key = root.querySelector('input[name="sel"]:checked')?.value;
    if (!key || !ctx.can) return;
    const [dest, mask, next] = key.split("|");
    await ctx.act({ op: "delete-route", dest, mask, next });
  };
});

page("arp", (ctx) => {
  const rows = ctx.state.ipv4.arp.map((a) => `<tr><td>${a.type === "static" ? `<input type="checkbox" name="sel" value="${esc(a.ip)}">` : ""}</td><td>${esc(a.ip)}</td><td>${esc(a.mac)}</td><td>${esc(a.port)}</td><td>${esc(a.type)}</td></tr>`);
  return `${head(t("Configuração IPv4", "IPv4 Configuration"), "ARP")}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}${btn("clr", t("Limpar dinâmicos", "Clear dynamic"))}`)}
    ${table(["", "IP", "MAC", t("Porta", "Port"), t("Tipo", "Type")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal("ARP", `
      ${field("IP", `<input name="ip">`)}
      ${field("MAC", `<input name="mac" placeholder="AA:BB:CC:DD:EE:FF">`)}
      ${field(t("Porta", "Port"), `<select name="port">${opts(ctx.state.ports.map((p) => [p.id, p.id]), "GE1")}</select>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({ op: "add-arp", ...d });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const ips = [...root.querySelectorAll('input[name="sel"]:checked')].map((n) => n.value);
    if (ips.length && ctx.can) await ctx.act({ op: "delete-arp", ips });
  };
  root.querySelector("#clr").onclick = async () => { if (ctx.can) await ctx.act({ op: "clear-arp" }); };
});

function secBase(ctx, extra = {}) {
  const s = ctx.state.security;
  return {
    dot1x: s.dot1x, dot1xMethod: s.dot1xMethod, guestVlan: s.guestVlan,
    dosEnabled: s.dos.enabled, martian: s.dos.martian, syn: s.dos.syn, icmp: s.dos.icmp, smurf: s.dos.smurf, synRate: s.dos.synRate,
    ...extra,
  };
}

page("psec", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr>
    <td><input type="radio" name="sel" value="${esc(p.id)}"></td>
    <td>${esc(p.id)}</td><td>${p.psec ? t("Sim", "Yes") : t("Não", "No")}</td>
    <td>${p.psecMax}</td><td>${esc(p.psecViolation)}</td><td>${p.psecSticky ? t("Sim", "Yes") : t("Não", "No")}</td>
    <td>${p.oper?.psecCount || 0}</td><td>${esc(p.oper?.psec || "")}</td>
  </tr>`);
  return `${head(t("Segurança", "Security"), t("Segurança de porta", "Port Security"))}
    ${tools(btn("edit", t("Editar", "Edit")))}
    ${table(["", t("Porta", "Port"), t("Ativa", "Enabled"), t("Máximo", "Max"), t("Violação", "Violation"), "Sticky", t("Aprendidos", "Learned"), t("Estado", "Status")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#edit").onclick = () => {
    const port = ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
    if (!port || !ctx.can) return;
    modal(port.id, `
      ${field(t("Ativar", "Enable"), `<input type="checkbox" name="psec" ${port.psec ? "checked" : ""}>`)}
      ${field(t("Máximo de MACs", "Max MACs"), `<input name="psecMax" type="number" min="1" max="128" value="${port.psecMax}">`)}
      ${field(t("Violação", "Violation"), `<select name="psecViolation">${opts([["shutdown", "Shutdown"], ["restrict", "Restrict"], ["protect", "Protect"]], port.psecViolation)}</select>`)}
      ${field("Sticky", `<input type="checkbox" name="psecSticky" ${port.psecSticky ? "checked" : ""}>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("security", secBase(ctx, {
        ports: [{ id: port.id, psec: !!d.psec, psecMax: Number(d.psecMax), psecViolation: d.psecViolation, psecSticky: !!d.psecSticky }],
      }));
      return res !== false;
    });
  };
});

page("storm", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr>
    <td><input type="radio" name="sel" value="${esc(p.id)}"></td><td>${esc(p.id)}</td>
    <td>${p.stormBc ? p.stormBcRate : "—"}</td><td>${p.stormMc ? p.stormMcRate : "—"}</td><td>${p.stormUc ? p.stormUcRate : "—"}</td><td>${esc(p.stormAction)}</td>
  </tr>`);
  return `${head(t("Segurança", "Security"), t("Controle de tempestade", "Storm Control"))}
    <p class="note">${esc(t("Limiares em kbit/s. A ação drop descarta o excesso; shutdown coloca a porta em err-disable quando a recuperação está ligada.", "Thresholds are in kbit/s. Drop discards the excess; shutdown err-disables the port when recovery is enabled."))}</p>
    ${tools(btn("edit", t("Editar", "Edit")))}
    ${table(["", t("Porta", "Port"), "Broadcast", "Multicast", t("Unicast desconhecido", "Unknown unicast"), t("Ação", "Action")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#edit").onclick = () => {
    const port = ctx.state.ports.find((p) => p.id === root.querySelector('input[name="sel"]:checked')?.value);
    if (!port || !ctx.can) return;
    modal(port.id, `
      ${field("Broadcast", `<input type="checkbox" name="stormBc" ${port.stormBc ? "checked" : ""}>`)}
      ${field("Broadcast kbit/s", `<input name="stormBcRate" type="number" value="${port.stormBcRate}">`)}
      ${field("Multicast", `<input type="checkbox" name="stormMc" ${port.stormMc ? "checked" : ""}>`)}
      ${field("Multicast kbit/s", `<input name="stormMcRate" type="number" value="${port.stormMcRate}">`)}
      ${field(t("Unicast", "Unicast"), `<input type="checkbox" name="stormUc" ${port.stormUc ? "checked" : ""}>`)}
      ${field("Unicast kbit/s", `<input name="stormUcRate" type="number" value="${port.stormUcRate}">`)}
      ${field(t("Ação", "Action"), `<select name="stormAction">${opts([["drop", "Drop"], ["shutdown", "Shutdown"]], port.stormAction)}</select>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.save("security", secBase(ctx, { ports: [{
        id: port.id, stormBc: !!d.stormBc, stormBcRate: Number(d.stormBcRate), stormMc: !!d.stormMc, stormMcRate: Number(d.stormMcRate),
        stormUc: !!d.stormUc, stormUcRate: Number(d.stormUcRate), stormAction: d.stormAction,
      }] }));
      return res !== false;
    });
  };
});

page("dot1x", (ctx) => {
  const s = ctx.state.security;
  const rows = ctx.state.ports.map((p) => `<tr><td>${esc(p.id)}</td><td><select data-mode="${esc(p.id)}">${opts([["force-auth", "Force Authorized"], ["auto", "Auto"], ["force-unauth", "Force Unauthorized"]], p.dot1x)}</select></td><td><select data-host="${esc(p.id)}">${opts([["single", "Single-host"], ["multi", "Multi-host"]], p.dot1xHost)}</select></td><td>${esc(p.oper?.dot1x || "")}</td></tr>`);
  return `${head(t("Segurança", "Security"), "802.1X")}
    ${card(t("Global", "Global"), `<form id="f">
      ${field("802.1X", `<input type="checkbox" name="dot1x" ${s.dot1x ? "checked" : ""}>`)}
      ${field(t("Método", "Method"), `<select name="dot1xMethod">${opts([["radius", "RADIUS"], ["radius-local", "RADIUS, then local"]], s.dot1xMethod)}</select>`)}
      ${field(t("VLAN de convidado", "Guest VLAN"), `<input name="guestVlan" type="number" value="${s.guestVlan}">`, "0 = " + esc(t("nenhuma", "none")))}
      ${table([t("Porta", "Port"), t("Controle", "Port control"), t("Host", "Host mode"), t("Estado", "Status")], rows)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    const ports = ctx.state.ports.map((p) => ({
      id: p.id,
      dot1x: root.querySelector(`[data-mode="${p.id}"]`).value,
      dot1xHost: root.querySelector(`[data-host="${p.id}"]`).value,
    }));
    await ctx.save("security", secBase(ctx, { dot1x: !!d.dot1x, dot1xMethod: d.dot1xMethod, guestVlan: Number(d.guestVlan), ports }));
  };
});

page("radius", (ctx) => {
  const rows = ctx.state.security.radius.map((r) => `<tr><td><input type="checkbox" name="sel" value="${esc(r.ip)}"></td><td>${esc(r.ip)}</td><td>${r.port}</td><td>${r.priority}</td><td>802.1X</td></tr>`);
  return `${head(t("Segurança", "Security"), "RADIUS")}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}`)}
    ${table(["", t("Servidor", "Server"), "UDP", t("Prioridade", "Priority"), t("Uso", "Usage")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal("RADIUS", `
      ${field("IP", `<input name="ip">`)}
      ${field("UDP", `<input name="port" type="number" value="1812">`)}
      ${field(t("Chave", "Key"), `<input name="key" type="password">`)}
      ${field(t("Prioridade", "Priority"), `<input name="priority" type="number" value="1">`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({ op: "add-radius", ip: d.ip, port: Number(d.port), key: d.key, priority: Number(d.priority) });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const ip = root.querySelector('input[name="sel"]:checked')?.value;
    if (ip && ctx.can) await ctx.act({ op: "delete-radius", ip });
  };
});

page("dos", (ctx) => {
  const d = ctx.state.security.dos;
  return `${head(t("Segurança", "Security"), t("Prevenção de DoS", "DoS Prevention"))}
    ${card("DoS", `<form id="f">
      ${field(t("Prevenção", "Prevention"), `<input type="checkbox" name="dosEnabled" ${d.enabled ? "checked" : ""}>`)}
      ${field("Martian addresses", `<input type="checkbox" name="martian" ${d.martian ? "checked" : ""}>`)}
      ${field("SYN flood", `<input type="checkbox" name="syn" ${d.syn ? "checked" : ""}>`)}
      ${field("SYN / s", `<input name="synRate" type="number" value="${d.synRate}">`)}
      ${field("ICMP", `<input type="checkbox" name="icmp" ${d.icmp ? "checked" : ""}>`)}
      ${field("Smurf", `<input type="checkbox" name="smurf" ${d.smurf ? "checked" : ""}>`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await ctx.save("security", secBase(ctx, { ...d, dosEnabled: !!d.dosEnabled, martian: !!d.martian, syn: !!d.syn, icmp: !!d.icmp, smurf: !!d.smurf, synRate: Number(d.synRate) }));
  };
});

function aclPage(kind, title) {
  page(kind === "mac" ? "macacl" : "ipacl", (ctx) => {
    const list = ctx.state.acl[kind];
    const blocks = list.map((acl) => {
      const rows = acl.rules.map((rule, index) => kind === "mac"
        ? `<tr><td>${index + 1}</td><td>${esc(rule.action)}</td><td>${esc(rule.src)}</td><td>${esc(rule.dst)}</td><td>${esc(rule.vlan || "any")}</td><td><button type="button" data-del="${esc(acl.name)}" data-i="${index}">${esc(t("Excluir", "Delete"))}</button></td></tr>`
        : `<tr><td>${index + 1}</td><td>${esc(rule.action)}</td><td>${esc(rule.proto)}</td><td>${esc(rule.src)}</td><td>${esc(rule.dst)}</td><td>${esc(rule.dstPort || "any")}</td><td><button type="button" data-del="${esc(acl.name)}" data-i="${index}">${esc(t("Excluir", "Delete"))}</button></td></tr>`);
      const cols = kind === "mac" ? ["#", t("Ação", "Action"), t("Origem", "Source"), t("Destino", "Destination"), "VLAN", ""] : ["#", t("Ação", "Action"), t("Protocolo", "Protocol"), t("Origem", "Source"), t("Destino", "Destination"), t("Porta", "Port"), ""];
      return card(acl.name, `${tools(`${btn("", t("Adicionar regra", "Add rule"), `data-rule="${esc(acl.name)}"`)}${btn("", t("Excluir ACL", "Delete ACL"), `data-acldel="${esc(acl.name)}"`)}`)}${table(cols, rows)}`);
    }).join("");
    return `${head(t("Controle de acesso", "Access Control"), title)}
      ${tools(`${btn("add", t("Adicionar ACL", "Add ACL"))}`)}
      ${blocks || `<p class="note">${esc(t("Nenhuma ACL criada.", "No ACL has been created."))}</p>`}`;
  }, (root, ctx) => {
    const addBtn = root.querySelector("#add");
    if (addBtn) addBtn.onclick = () => {
      if (!ctx.can) return;
      modal(t("Nova ACL", "New ACL"), field(t("Nome", "Name"), `<input name="name" placeholder="ACESSO">`), async (el) => {
        const res = await ctx.act({ op: "add-acl", kind, name: formObj(el).name });
        return !res.error;
      });
    };
    root.querySelectorAll("[data-rule]").forEach((button) => {
      button.onclick = () => {
        if (!ctx.can) return;
        const body = kind === "mac"
          ? `${field(t("Ação", "Action"), `<select name="action">${opts([["permit", "Permit"], ["deny", "Deny"]], "permit")}</select>`)}
             ${field(t("Origem", "Source"), `<input name="src" value="any">`)}
             ${field(t("Destino", "Destination"), `<input name="dst" value="any">`)}
             ${field("VLAN", `<input name="vlan" placeholder="any">`)}`
          : `${field(t("Ação", "Action"), `<select name="action">${opts([["permit", "Permit"], ["deny", "Deny"]], "permit")}</select>`)}
             ${field(t("Protocolo", "Protocol"), `<select name="proto">${opts([["any", "Any"], ["ip", "IP"], ["tcp", "TCP"], ["udp", "UDP"], ["icmp", "ICMP"]], "any")}</select>`)}
             ${field(t("Origem", "Source"), `<input name="src" value="any">`)}
             ${field(t("Destino", "Destination"), `<input name="dst" value="any">`)}
             ${field(t("Porta de destino", "Destination port"), `<input name="dstPort">`)}`;
        modal(button.dataset.rule, body, async (el) => {
          const d = formObj(el);
          const res = await ctx.act({ op: "add-rule", kind, name: button.dataset.rule, ...d });
          return !res.error;
        });
      };
    });
    root.querySelectorAll("[data-acldel]").forEach((button) => {
      button.onclick = async () => {
        if (!ctx.can) return;
        await ctx.act({ op: "delete-acl", kind, name: button.dataset.acldel });
      };
    });
    root.querySelectorAll("[data-del]").forEach((button) => {
      button.onclick = async () => {
        if (!ctx.can) return;
        await ctx.act({ op: "delete-rule", kind, name: button.dataset.del, index: Number(button.dataset.i) });
      };
    });
  });
}
aclPage("mac", "ACL MAC");
aclPage("ipv4", t("ACL IPv4", "IPv4 ACL"));

page("bind", (ctx) => {
  const macs = [["", "—"], ...ctx.state.acl.mac.map((a) => [a.name, a.name])];
  const ips = [["", "—"], ...ctx.state.acl.ipv4.map((a) => [a.name, a.name])];
  const bound = Object.fromEntries(ctx.state.acl.bindings.map((b) => [b.port, b]));
  const rows = ctx.state.ports.map((p) => {
    const b = bound[p.id] || {};
    return `<tr><td>${esc(p.id)}</td><td><select data-mac="${esc(p.id)}">${opts(macs, b.macAcl || "")}</select></td><td><select data-ip="${esc(p.id)}">${opts(ips, b.ipv4Acl || "")}</select></td></tr>`;
  });
  return `${head(t("Controle de acesso", "Access Control"), t("Associação de ACL", "ACL Binding"))}
    ${card(t("Porta", "Port"), `<form id="f">${table([t("Porta", "Port"), "MAC ACL", "IPv4 ACL"], rows)}
      <p class="note">${esc(t("Escolha a porta e aplique. Uma associação vazia remove o vínculo.", "Pick a port and apply. An empty binding removes it."))}</p>
      ${field(t("Porta", "Port"), `<select name="port">${opts(ctx.state.ports.map((p) => [p.id, p.id]), "GE1")}</select>`)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const port = formObj(e.target).port;
    await ctx.act({
      op: "bind-acl",
      port,
      macAcl: root.querySelector(`[data-mac="${port}"]`).value,
      ipv4Acl: root.querySelector(`[data-ip="${port}"]`).value,
    });
  };
});

function qosBase(ctx, extra = {}) {
  const q = ctx.state.qos;
  return { mode: q.mode, trust: q.trust, defaultCos: q.defaultCos, schedule: q.schedule, weights: q.weights, strict: q.strict, cosMap: q.cosMap, dscpMap: q.dscpMap, ...extra };
}

page("qos", (ctx) => {
  const q = ctx.state.qos;
  return `${head(t("Qualidade de serviço", "Quality of Service"), t("Propriedades", "Properties"))}
    ${card("QoS", `<form id="f">
      ${field(t("Modo", "Mode"), `<select name="mode">${opts([["basic", "Basic"], ["advanced", "Advanced"]], q.mode)}</select>`)}
      ${field("Trust", `<select name="trust">${opts([["cos", "CoS"], ["dscp", "DSCP"], ["cos-dscp", "CoS-DSCP"]], q.trust)}</select>`)}
      ${field(t("CoS padrão", "Default CoS"), `<input name="defaultCos" type="number" min="0" max="7" value="${q.defaultCos}">`)}
      <p class="note">${esc(t("Basic classifica por CoS. Advanced libera o mapa de DSCP.", "Basic classifies by CoS. Advanced unlocks the DSCP map."))}</p>
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const d = formObj(e.target);
    await ctx.save("qos", qosBase(ctx, { mode: d.mode, trust: d.trust, defaultCos: Number(d.defaultCos) }));
  };
});

page("queue", (ctx) => {
  const q = ctx.state.qos;
  const rows = q.weights.map((w, i) => `<tr><td>${i + 1}</td><td><input data-w="${i}" type="number" min="0" max="100" value="${w}"></td><td><input type="checkbox" data-s="${i}" ${q.strict[i] ? "checked" : ""}></td></tr>`);
  return `${head(t("Qualidade de serviço", "Quality of Service"), t("Fila", "Queue"))}
    ${card(t("Agendamento", "Scheduling"), `<form id="f">
      ${field(t("Modo", "Mode"), `<select name="schedule">${opts([["wrr", "WRR"], ["strict", "Strict Priority"], ["hybrid", "WRR + Strict"]], q.schedule)}</select>`)}
      ${table([t("Fila", "Queue"), t("Peso WRR", "WRR weight"), "Strict"], rows)}
      ${applyBtn(ctx.can)}
    </form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const weights = ctx.state.qos.weights.map((_, i) => Number(root.querySelector(`[data-w="${i}"]`).value));
    const strict = ctx.state.qos.strict.map((_, i) => root.querySelector(`[data-s="${i}"]`).checked);
    await ctx.save("qos", qosBase(ctx, { schedule: formObj(e.target).schedule, weights, strict }));
  };
});

page("cos", (ctx) => {
  const rows = ctx.state.qos.cosMap.map((queue, cos) => `<tr><td>${cos}</td><td><select data-cos="${cos}">${opts([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, "Q" + n]), queue)}</select></td></tr>`);
  return `${head(t("Qualidade de serviço", "Quality of Service"), t("CoS para fila", "CoS to Queue"))}
    ${card("CoS", `<form id="f">${table(["CoS", t("Fila", "Queue")], rows)}${applyBtn(ctx.can)}</form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const cosMap = ctx.state.qos.cosMap.map((_, i) => Number(root.querySelector(`[data-cos="${i}"]`).value));
    await ctx.save("qos", qosBase(ctx, { cosMap }));
  };
});

page("dscp", (ctx) => {
  const cells = ctx.state.qos.dscpMap.map((queue, dscp) => `<label>${dscp}<select data-dscp="${dscp}">${opts([1, 2, 3, 4, 5, 6, 7, 8].map((n) => [n, "Q" + n]), queue)}</select></label>`).join("");
  return `${head(t("Qualidade de serviço", "Quality of Service"), t("DSCP para fila", "DSCP to Queue"))}
    ${card("DSCP", `<form id="f"><div class="dscp">${cells}</div>${applyBtn(ctx.can)}</form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const dscpMap = ctx.state.qos.dscpMap.map((_, i) => Number(root.querySelector(`[data-dscp="${i}"]`).value));
    await ctx.save("qos", qosBase(ctx, { dscpMap }));
  };
});

page("bw", (ctx) => {
  const rows = ctx.state.ports.map((p) => `<tr><td>${esc(p.id)}</td><td><input data-in="${esc(p.id)}" type="number" min="0" value="${p.ingressRate}"></td><td><input data-out="${esc(p.id)}" type="number" min="0" value="${p.egressRate}"></td><td><select data-trust="${esc(p.id)}">${opts([["inherit", t("Global", "Global")], ["cos", "CoS"], ["dscp", "DSCP"], ["none", t("Nenhum", "None")]], p.trust)}</select></td></tr>`);
  return `${head(t("Qualidade de serviço", "Quality of Service"), t("Largura de banda", "Bandwidth"))}
    <p class="note">${esc(t("0 significa sem limite. Valores em kbit/s.", "0 means no limit. Values are in kbit/s."))}</p>
    ${card(t("Por porta", "Per port"), `<form id="f">${table([t("Porta", "Port"), t("Ingresso", "Ingress"), t("Egresso", "Egress"), "Trust"], rows)}${applyBtn(ctx.can)}</form>`)}`;
}, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    const ports = ctx.state.ports.map((p) => ({
      id: p.id,
      ingressRate: Number(root.querySelector(`[data-in="${p.id}"]`).value),
      egressRate: Number(root.querySelector(`[data-out="${p.id}"]`).value),
      trust: root.querySelector(`[data-trust="${p.id}"]`).value,
    }));
    await ctx.save("qos", qosBase(ctx, { ports }));
  };
});

page("snmp", (ctx) => `${head("SNMP", t("Propriedades", "Properties"))}
  ${card("SNMP", `<form id="f">
    ${field("SNMP", `<input type="checkbox" name="enabled" ${ctx.state.snmp.enabled ? "checked" : ""}>`)}
    ${field("Engine ID", `<input value="${esc(ctx.state.snmp.engine)}" disabled>`)}
    ${applyBtn(ctx.can)}
  </form>`)}`, (root, ctx) => {
  root.querySelector("#f").onsubmit = async (e) => {
    e.preventDefault();
    await ctx.save("snmp", { enabled: !!formObj(e.target).enabled });
  };
});

page("community", (ctx) => {
  const rows = ctx.state.snmp.communities.map((c) => `<tr><td><input type="checkbox" name="sel" value="${esc(c.name)}"></td><td>${esc(c.name)}</td><td>${c.access === "rw" ? "Read/Write" : "Read Only"}</td></tr>`);
  return `${head("SNMP", t("Comunidades", "Communities"))}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}`)}
    ${table(["", t("Comunidade", "Community"), t("Acesso", "Access")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal(t("Comunidade", "Community"), `
      ${field(t("Nome", "Name"), `<input name="name">`)}
      ${field(t("Acesso", "Access"), `<select name="access">${opts([["ro", "Read Only"], ["rw", "Read/Write"]], "ro")}</select>`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({ op: "add-community", name: d.name, access: d.access });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const name = root.querySelector('input[name="sel"]:checked')?.value;
    if (name && ctx.can) await ctx.act({ op: "delete-community", name });
  };
});

page("traps", (ctx) => {
  const rows = ctx.state.snmp.traps.map((tr) => `<tr><td><input type="checkbox" name="sel" value="${esc(tr.ip)}"></td><td>${esc(tr.ip)}</td><td>${esc(tr.version)}</td><td>${esc(tr.community)}</td></tr>`);
  return `${head("SNMP", t("Destinatários de trap", "Trap Receivers"))}
    ${tools(`${btn("add", t("Adicionar", "Add"))}${btn("del", t("Excluir", "Delete"))}`)}
    ${table(["", t("Destino", "Destination"), t("Versão", "Version"), t("Comunidade", "Community")], rows)}`;
}, (root, ctx) => {
  root.querySelector("#add").onclick = () => {
    if (!ctx.can) return;
    modal("Trap", `
      ${field("IP", `<input name="ip">`)}
      ${field(t("Versão", "Version"), `<select name="version">${opts([["v2c", "SNMPv2c"], ["v1", "SNMPv1"]], "v2c")}</select>`)}
      ${field(t("Comunidade", "Community"), `<input name="community" value="public">`)}
    `, async (el) => {
      const d = formObj(el);
      const res = await ctx.act({ op: "add-trap", ...d });
      return !res.error;
    });
  };
  root.querySelector("#del").onclick = async () => {
    const ip = root.querySelector('input[name="sel"]:checked')?.value;
    if (ip && ctx.can) await ctx.act({ op: "delete-trap", ip });
  };
});

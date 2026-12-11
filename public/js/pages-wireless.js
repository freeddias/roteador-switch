import {
  t, esc, field, text, pass, num, sel, check, card, saveBtn, table,
  readForm, bindEyes, modal, confirm, toast, guard, uid, connName,
} from "./util.js";

const clone = (v) => JSON.parse(JSON.stringify(v));
const CHANNELS = {
  "2.4": ["auto", ...Array.from({ length: 13 }, (_, i) => String(i + 1))],
  "5": ["auto", "36", "40", "44", "48", "52", "56", "60", "64", "100", "104", "108", "112", "116", "120", "124", "128", "132", "136", "140", "149", "153", "157", "161", "165"],
  "6": ["auto", "5", "21", "37", "53", "69", "85", "101", "117", "133", "149", "165", "181", "197", "213", "229"],
};
const DFS = new Set(["52", "56", "60", "64", "100", "104", "108", "112", "116", "120", "124", "128", "132", "136", "140"]);
const MODES = {
  "2.4": ["802.11b/g/n/ax/be", "802.11b/g/n/ax", "802.11n/ax/be", "802.11b/g/n", "802.11b/g"],
  "5": ["802.11a/n/ac/ax/be", "802.11a/n/ac/ax", "802.11n/ac/ax/be", "802.11a/n/ac"],
  "6": ["802.11ax/be", "802.11be"],
};

function channelOptions(band, current) {
  return CHANNELS[band].map((ch) => {
    const label = ch === "auto" ? "Auto" : `${ch}${DFS.has(ch) ? " (DFS)" : ""}`;
    return `<option value="${ch}" ${ch === current ? "selected" : ""}>${label}</option>`;
  }).join("");
}
function secOptions(band, current) {
  const list = band === "6"
    ? [["wpa3", "WPA3-Personal"], ["owe", "WPA3-OWE"]]
    : [["wpa3", "WPA3-Personal"], ["wpa2wpa3", "WPA2/WPA3-Personal"], ["wpa2", "WPA2-Personal"], ["wpawpa2", "WPA/WPA2-Personal"], ["open", t("Aberta", "Open")]];
  return sel("security", current, list);
}

function bandPanel(id, band, basic) {
  const adv = basic === "basic" ? "hidden" : "";
  return `<div data-panel="${id}" ${id === "2.4" ? "" : "hidden"}>
    <div class="grid-2">
      ${check("enabled", band.enabled, t("Ativar rádio", "Enable wireless"))}
      ${field(t("Nome da rede (SSID)", "Network name (SSID)"), text("ssid", band.ssid))}
      ${field(t("Segurança", "Security"), secOptions(id, band.security))}
      ${field(t("Senha", "Password"), pass("password", band.password))}
      ${check("hide", band.hide, t("Ocultar SSID", "Hide SSID"))}
      <div ${adv}><label class="field"><span>${t("Canal", "Channel")}</span><select name="channel">${channelOptions(id, band.channel)}</select></label></div>
      <div ${adv}>${field(t("Largura do canal", "Channel width"), sel("width", band.width, band.widths.map((w) => [w, w === "auto" ? "Auto" : `${w} MHz`])))}</div>
      <div ${adv}>${field(t("Modo", "Mode"), sel("mode", band.mode, MODES[id]))}</div>
      <div ${adv}>${field(t("Potência de transmissão", "Transmit power"), sel("power", band.power, [["high", t("Alta", "High")], ["middle", t("Média", "Middle")], ["low", t("Baixa", "Low")]]))}</div>
      ${id === "6" ? `<div ${adv}>${check("psc", band.psc, t("Ativar PSC (Preferred Scanning Channel)", "Enable PSC (Preferred Scanning Channel)"))}</div>` : ""}
    </div>
  </div>`;
}

const wirelessPage = {
  titlePt: "Configurações Wireless", titleEn: "Wireless Settings", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg, mode) {
    const w = cfg.wireless;
    const basic = mode === "basic";
    return `<form id="wifi">
      ${card("Smart Connect", `<div class="grid-2">
        ${check("smartConnect", w.smartConnect, t("Unir 2.4 GHz e 5 GHz no mesmo SSID", "Combine 2.4 GHz and 5 GHz under one SSID"))}
        ${field("SSID", text("smartSsid", w.smartSsid))}
        ${field(t("Senha", "Password"), pass("smartPassword", w.smartPassword))}
        ${field(t("Segurança", "Security"), sel("smartSecurity", w.smartSecurity, [["wpa2wpa3", "WPA2/WPA3-Personal"], ["wpa3", "WPA3-Personal"], ["wpa2", "WPA2-Personal"]]))}
        ${check("smartHide", w.smartHide, t("Ocultar SSID", "Hide SSID"))}
      </div><p class="muted">${t("O 6 GHz permanece exclusivo para clientes Wi-Fi 6E/7. Desative para configurar 2.4 e 5 GHz separados.", "6 GHz stays exclusive for Wi-Fi 6E/7 clients. Turn this off to configure 2.4 and 5 GHz separately.")}</p>`)}
      ${basic ? "" : card(t("Recursos Wi-Fi 7", "Wi-Fi 7 features"), `<div class="grid-2">
        ${check("twt", w.twt, "TWT (Target Wake Time)")}
        ${field("OFDMA / MU-MIMO", sel("ofdma", w.ofdma, [["off", t("Desativado", "Disabled")], ["ofdma", t("Somente OFDMA", "OFDMA only")], ["both", "OFDMA + MU-MIMO"]]))}
      </div><p class="muted">${t("TWT negocia janelas de transmissão para economizar bateria dos clientes. OFDMA atende vários clientes ao mesmo tempo; o ganho depende do suporte do aparelho.", "TWT negotiates transmit windows to save client battery. OFDMA serves several clients at once; the gain depends on client support.")}</p>`)}
      ${card(t("Redes", "Networks"), `
        <div class="tabs">
          <button type="button" data-tab="2.4" class="on">2.4 GHz</button>
          <button type="button" data-tab="5">5 GHz</button>
          <button type="button" data-tab="6">6 GHz</button>
          <button type="button" data-tab="mlo">MLO</button>
        </div>
        ${bandPanel("2.4", w.bands["2.4"], mode)}
        ${bandPanel("5", w.bands["5"], mode)}
        ${bandPanel("6", w.bands["6"], mode)}
        <div data-panel="mlo" hidden>
          <p class="muted" style="margin-bottom:10px">${t("Multi-Link Operation: clientes Wi-Fi 7 enviam e recebem ao mesmo tempo em mais de uma faixa.", "Multi-Link Operation: Wi-Fi 7 clients send and receive across bands at the same time.")}</p>
          <div class="grid-2">
            ${check("mloEnabled", w.mlo.enabled, t("Ativar rede MLO", "Enable MLO network"))}
            ${field("SSID", text("mloSsid", w.mlo.ssid))}
            ${field(t("Segurança", "Security"), sel("mloSecurity", w.mlo.security, [["wpa3", "WPA3-Personal"], ["owe", "WPA3-OWE"]]))}
            ${field(t("Senha", "Password"), pass("mloPassword", w.mlo.password))}
            ${check("mloHide", w.mlo.hide, t("Ocultar SSID", "Hide SSID"))}
            <div class="span-2">${t("Faixas", "Bands")}</div>
            ${check("mloBand", w.mlo.bands.includes("2.4"), "2.4 GHz", "2.4")}
            ${check("mloBand", w.mlo.bands.includes("5"), "5 GHz", "5")}
            ${check("mloBand", w.mlo.bands.includes("6"), "6 GHz", "6")}
          </div>
        </div>`, saveBtn())}
    </form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#wifi");
    root.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        root.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b === btn));
        root.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== btn.dataset.tab; });
      };
    });
    bindEyes(form);
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const w = clone(ctx.cfg.wireless);
      const readBand = (id) => {
        const panel = form.querySelector(`[data-panel="${id}"]`);
        const d = readForm(panel);
        w.bands[id].enabled = !!d.enabled;
        w.bands[id].ssid = d.ssid;
        w.bands[id].security = d.security;
        w.bands[id].password = d.password || "";
        w.bands[id].hide = !!d.hide;
        if (d.channel) w.bands[id].channel = d.channel;
        if (d.width) w.bands[id].width = d.width;
        if (d.mode) w.bands[id].mode = d.mode;
        if (d.power) w.bands[id].power = d.power;
        if ("psc" in d) w.bands[id].psc = !!d.psc;
      };
      ["2.4", "5", "6"].forEach(readBand);
      const top = readForm(form);
      w.smartConnect = !!top.smartConnect;
      w.smartSsid = top.smartSsid;
      w.smartPassword = top.smartPassword;
      w.smartSecurity = top.smartSecurity;
      w.smartHide = !!top.smartHide;
      if ("twt" in top) w.twt = !!top.twt;
      if (top.ofdma) w.ofdma = top.ofdma;
      if (w.smartConnect) {
        ["2.4", "5"].forEach((id) => {
          w.bands[id].ssid = w.smartSsid;
          w.bands[id].password = w.smartPassword;
          w.bands[id].security = w.smartSecurity;
          w.bands[id].hide = w.smartHide;
        });
      }
      const mlo = form.querySelector('[data-panel="mlo"]');
      const md = readForm(mlo);
      w.mlo.enabled = !!md.mloEnabled;
      w.mlo.ssid = md.mloSsid;
      w.mlo.security = md.mloSecurity;
      w.mlo.password = md.mloPassword || "";
      w.mlo.hide = !!md.mloHide;
      w.mlo.bands = Array.isArray(md.mloBand) ? md.mloBand : (md.mloBand ? [md.mloBand] : []);
      await ctx.save("wireless", w);
    });
  },
};

const multiPage = {
  titlePt: "Multi-Rede", titleEn: "Multi-Network", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg) {
    const rows = cfg.multiNetworks.map((n) => `<tr class="${n.enabled ? "" : "is-off"}"><td>${esc(n.desc)}</td><td>${esc(n.band)} GHz</td><td>${esc(n.ssid)}</td><td>${esc(n.security)}</td><td>${n.enabled ? t("Ativa", "On") : t("Desativada", "Off")}</td>
      <td class="row-actions"><button class="btn-text" data-toggle="${esc(n.id)}">${n.enabled ? t("Desativar", "Disable") : t("Ativar", "Enable")}</button><button class="btn-text danger" data-del="${esc(n.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return card(t("Redes adicionais", "Additional networks"), `<div class="toolbar"><p class="muted">${t("Crie SSIDs extras com horário, limite de banda e permissão de acesso.", "Create extra SSIDs with a schedule, bandwidth limit and access permissions.")}</p><button class="btn" data-add type="button">${t("ADICIONAR", "ADD")}</button></div>${table([t("Descrição", "Description"), t("Faixa", "Band"), "SSID", t("Segurança", "Security"), t("Status", "Status"), ""], rows)}`);
  },
  mount(root, ctx) {
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: t("Nova rede", "New network"),
        wide: true,
        body: `<div class="grid-2">
          ${field(t("Descrição", "Description"), text("desc", ""))}
          ${field(t("Faixa", "Band"), sel("band", "2.4", [["2.4", "2.4 GHz"], ["5", "5 GHz"], ["6", "6 GHz"]]))}
          ${field("SSID", text("ssid", ""))}
          ${field(t("Segurança", "Security"), sel("security", "wpa2wpa3", [["wpa3", "WPA3-Personal"], ["wpa2wpa3", "WPA2/WPA3-Personal"], ["wpa2", "WPA2-Personal"], ["open", "Open"]]))}
          ${field(t("Senha", "Password"), pass("password", ""))}
          ${check("bandwidth", false, t("Limitar banda", "Bandwidth control"))}
          ${field(t("Download (Mbps)", "Download (Mbps)"), num("down", 20))}
          ${field(t("Upload (Mbps)", "Upload (Mbps)"), num("up", 10))}
          ${field(t("Horário", "Effective time"), sel("time", "always", [["always", t("Sempre", "Always")], ["4h", t("4 horas", "4 hours")], ["1d", t("1 dia", "1 day")]]))}
          ${check("same", false, t("Ver clientes desta rede", "Reach current multi-network clients"))}
          ${check("other", false, t("Ver outras multi-redes", "Reach other multi-network clients"))}
          ${check("lan", false, t("Ver a rede local", "Reach local network clients"))}
        </div>`,
      });
      if (!data || !data.ssid) return;
      const list = ctx.cfg.multiNetworks.concat([{ id: uid(), enabled: true, desc: data.desc || data.ssid, band: data.band, ssid: data.ssid, security: data.security, password: data.password || "", bandwidth: !!data.bandwidth, down: Number(data.down) || 0, up: Number(data.up) || 0, time: data.time, same: !!data.same, other: !!data.other, lan: !!data.lan }]);
      await ctx.save("multiNetworks", list, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        if (!await confirm(t("Excluir esta rede?", "Delete this network?"))) return;
        await ctx.save("multiNetworks", ctx.cfg.multiNetworks.filter((n) => n.id !== b.dataset.del), { refresh: true });
      };
    });
    root.querySelectorAll("[data-toggle]").forEach((b) => {
      b.onclick = async () => {
        const list = ctx.cfg.multiNetworks.map((n) => n.id === b.dataset.toggle ? { ...n, enabled: !n.enabled } : n);
        await ctx.save("multiNetworks", list, { refresh: true });
      };
    });
  },
};

const schedulePage = {
  titlePt: "Agenda Wireless", titleEn: "Wireless Schedule", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg) {
    const days = [t("Seg", "Mon"), t("Ter", "Tue"), t("Qua", "Wed"), t("Qui", "Thu"), t("Sex", "Fri"), t("Sáb", "Sat"), t("Dom", "Sun")];
    const rows = cfg.schedules.map((r) => `<tr><td>${esc(r.band)} GHz</td><td>${esc(r.start)} – ${esc(r.end)}</td><td>${r.days.map((d) => days[d]).join(", ")}</td><td>${r.enabled ? t("Ativa", "On") : t("Desativada", "Off")}</td>
      <td><button class="btn-text danger" data-del="${esc(r.id)}">${t("Excluir", "Delete")}</button></td></tr>`).join("");
    return card(t("Desligar o Wi-Fi automaticamente", "Turn Wi-Fi off automatically"), `
      <p class="muted">${t("A agenda usa o relógio do roteador (Sistema > Hora e Idioma). Fora do período, o rádio volta a transmitir. Evite desligar 2.4 GHz se houver dispositivos IoT.", "The schedule uses the router clock (System > Time & Language). Outside the period the radio turns back on. Avoid turning off 2.4 GHz if you have IoT devices.")}</p>
      <div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR", "ADD")}</button></div>
      ${table([t("Faixa desligada", "Off band"), t("Período", "Period"), t("Dias", "Days"), t("Status", "Status"), ""], rows)}`);
  },
  mount(root, ctx) {
    root.querySelector("[data-add]").onclick = async () => {
      const dayBoxes = [0, 1, 2, 3, 4, 5, 6].map((d) => check("days", d < 5, [t("Seg", "Mon"), t("Ter", "Tue"), t("Qua", "Wed"), t("Qui", "Thu"), t("Sex", "Fri"), t("Sáb", "Sat"), t("Dom", "Sun")][d], String(d))).join("");
      const data = await modal({
        title: t("Período desligado", "Off period"),
        body: `<div class="grid-2">
          ${field(t("Faixa", "Band"), sel("band", "2.4", [["2.4", "2.4 GHz"], ["5", "5 GHz"], ["6", "6 GHz"], ["all", t("Todas", "All")]]))}
          ${field(t("Início", "Start"), `<input type="time" name="start" value="00:00">`)}
          ${field(t("Fim", "End"), `<input type="time" name="end" value="06:00">`)}
          ${check("enabled", true, t("Ativar", "Enable"))}
          <div class="span-2 cats">${dayBoxes}</div>
        </div>`,
      });
      if (!data) return;
      const days = (Array.isArray(data.days) ? data.days : (data.days ? [data.days] : [])).map(Number);
      const schedules = ctx.cfg.schedules.concat([{ id: uid(), band: data.band, start: data.start, end: data.end, days, enabled: !!data.enabled }]);
      await ctx.save("schedules", schedules, { refresh: true });
    };
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        await ctx.save("schedules", ctx.cfg.schedules.filter((r) => r.id !== b.dataset.del), { refresh: true });
      };
    });
  },
};

const wpsPage = {
  titlePt: "WPS", titleEn: "WPS", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg) {
    return `<form id="wps">${card("WPS", `<div class="grid-2">
      ${check("enabled", cfg.wps.enabled, t("Ativar WPS", "Enable WPS"))}
      ${check("routerPin", cfg.wps.routerPin, t("PIN do roteador", "Router PIN"))}
      ${field(t("PIN do roteador", "Router PIN"), text("pin", cfg.wps.pin, "readonly"))}
      ${field(t("PIN do cliente", "Client PIN"), text("clientPin", "", 'inputmode="numeric" maxlength="8" placeholder="12345670"'))}
    </div>
    <p class="muted">${t("O PIN tem 8 dígitos. O botão WPS fica disponível por dois minutos. WPS não é oferecido na faixa de 6 GHz.", "The PIN has 8 digits. The WPS button stays available for two minutes. WPS is not offered on the 6 GHz band.")}</p>`,
    `<button class="btn" type="submit">${t("SALVAR", "SAVE")}</button>
     <button class="btn-ghost" type="button" data-new>${t("GERAR PIN", "GENERATE PIN")}</button>
     <button class="btn-ghost" type="button" data-pin>${t("CONECTAR PELO PIN", "CONNECT VIA PIN")}</button>
     <button class="btn" type="button" data-push>${t("PRESSIONAR WPS", "PUSH WPS")}</button>`)}
    <p id="wps-status" class="muted"></p></form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#wps");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("wps", { ...ctx.cfg.wps, enabled: !!d.enabled, routerPin: !!d.routerPin });
    });
    root.querySelector("[data-new]").onclick = () => guard(null, async () => {
      await ctx.act({ action: "wps", method: "new-pin" });
      toast(t("Novo PIN gerado", "New PIN generated"));
      ctx.refresh();
    });
    root.querySelector("[data-pin]").onclick = () => guard(root.querySelector("[data-pin]"), async () => {
      const pin = form.querySelector("[name=clientPin]").value;
      await ctx.act({ action: "wps", method: "pin", pin });
      toast(t("Cliente conectado via WPS", "Client connected via WPS"));
      ctx.refresh();
    });
    let alive = true;
    root.querySelector("[data-push]").onclick = async () => {
      const status = root.querySelector("#wps-status");
      let left = 120;
      status.textContent = `${t("Procurando cliente WPS…", "Looking for a WPS client…")} 2:00`;
      const timer = setInterval(() => {
        left -= 1;
        const m = Math.floor(left / 60);
        const s = String(left % 60).padStart(2, "0");
        if (status.isConnected) status.textContent = `${t("Procurando cliente WPS…", "Looking for a WPS client…")} ${m}:${s}`;
        if (left <= 0) clearInterval(timer);
      }, 1000);
      setTimeout(async () => {
        clearInterval(timer);
        if (!alive) return;
        await ctx.act({ action: "wps", method: "pbc" });
        if (!alive) return;
        toast(t("WPS concluído", "WPS succeeded"));
        ctx.refresh();
      }, 2500);
    };
    return () => { alive = false; };
  },
};

const radioPage = {
  titlePt: "Configurações Adicionais", titleEn: "Additional Settings", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg) {
    const r = cfg.radio;
    return `<form id="radio">${card(t("Avançado do rádio", "Advanced radio"), `<div class="grid-2">
      ${check("wmm", r.wmm, "WMM")}
      ${check("apIsolation", r.apIsolation, t("Isolamento de AP", "AP Isolation"))}
      ${check("airtime", r.airtime, "Airtime Fairness")}
      ${check("beamforming", r.beamforming, "Beamforming")}
      ${check("shortGi", r.shortGi, "Short GI")}
      ${field(t("Intervalo de beacon (ms)", "Beacon interval (ms)"), num("beacon", r.beacon, 'min="40" max="1000"'))}
      ${field(t("Limite RTS", "RTS threshold"), num("rts", r.rts, 'min="1" max="2346"'))}
      ${field(t("Intervalo DTIM", "DTIM interval"), num("dtim", r.dtim, 'min="1" max="15"'))}
      ${field(t("Renovação da chave de grupo (s)", "Group key update period (s)"), num("groupKey", r.groupKey, 'min="0"'))}
    </div>
    <p class="muted">WMM ${t("prioriza o tráfego marcado. Isolamento de AP impede que estações Wi-Fi se enxerguem. Airtime Fairness reduz o tempo gasto com clientes lentos. Beacon padrão: 100 ms. RTS padrão: 2346. DTIM padrão: 1. Chave de grupo 0 desativa a renovação (mínimo 30 se ativar).", "prioritizes tagged traffic. AP Isolation stops Wi-Fi stations from reaching each other. Airtime Fairness spends less time on slow clients. Default beacon: 100 ms. Default RTS: 2346. Default DTIM: 1. Group key 0 disables renewal (minimum 30 when enabled).")}</p>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#radio");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("radio", {
        wmm: !!d.wmm, apIsolation: !!d.apIsolation, airtime: !!d.airtime, beamforming: !!d.beamforming, shortGi: !!d.shortGi,
        beacon: Number(d.beacon), rts: Number(d.rts), dtim: Number(d.dtim), groupKey: Number(d.groupKey),
      });
    });
  },
};

function guestBandFields(id, band) {
  return `<div data-panel="${id}" ${id === "2.4" ? "" : "hidden"}><div class="grid-2">
    ${check("enabled", band.enabled, t("Ativar", "Enable"))}
    ${field("SSID", text("ssid", band.ssid))}
    ${field(t("Segurança", "Security"), sel("security", band.security, [["wpa2wpa3", "WPA2/WPA3-Personal"], ["wpa3", "WPA3-Personal"], ["wpa2", "WPA2-Personal"], ["open", t("Aberta", "Open")]]))}
    ${field(t("Senha", "Password"), pass("password", band.password))}
    ${check("hide", band.hide, t("Ocultar SSID", "Hide SSID"))}
    ${check("bandwidth", band.bandwidth, t("Limitar banda", "Bandwidth control"))}
    ${field(t("Download (Mbps)", "Download (Mbps)"), num("down", band.down))}
    ${field(t("Upload (Mbps)", "Upload (Mbps)"), num("up", band.up))}
    ${field(t("Tempo ativo", "Effective time"), sel("time", band.time, [["always", t("Sempre", "Always")], ["4h", t("4 horas", "4 hours")], ["1d", t("1 dia", "1 day")]]))}
  </div></div>`;
}

const guestPage = {
  titlePt: "Rede de Convidados", titleEn: "Guest Network", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg) {
    const g = cfg.guest;
    return `<form id="guest">${card(t("Rede para visitas", "Network for guests"), `
      <div class="tabs"><button type="button" class="on" data-tab="2.4">2.4 GHz</button><button type="button" data-tab="5">5 GHz</button><button type="button" data-tab="6">6 GHz</button></div>
      ${guestBandFields("2.4", g.bands["2.4"])}
      ${guestBandFields("5", g.bands["5"])}
      ${guestBandFields("6", g.bands["6"])}`, saveBtn())}
      ${card(t("Permissões", "Guest permissions"), `<div class="grid-2">
        ${check("seeEachOther", g.seeEachOther, t("Convidados podem se ver", "Allow guests to see each other"))}
        ${check("accessLan", g.accessLan, t("Convidados podem acessar a rede local", "Allow guests to access your local network"))}
      </div>`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#guest");
    root.querySelectorAll("[data-tab]").forEach((btn) => {
      btn.onclick = () => {
        root.querySelectorAll("[data-tab]").forEach((b) => b.classList.toggle("on", b === btn));
        root.querySelectorAll("[data-panel]").forEach((p) => { p.hidden = p.dataset.panel !== btn.dataset.tab; });
      };
    });
    bindEyes(form);
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const g = clone(ctx.cfg.guest);
      ["2.4", "5", "6"].forEach((id) => {
        const d = readForm(form.querySelector(`[data-panel="${id}"]`));
        Object.assign(g.bands[id], {
          enabled: !!d.enabled, ssid: d.ssid, security: d.security, password: d.password || "", hide: !!d.hide,
          bandwidth: !!d.bandwidth, down: Number(d.down) || 0, up: Number(d.up) || 0, time: d.time,
        });
      });
      const top = readForm(form);
      g.seeEachOther = !!top.seeEachOther;
      g.accessLan = !!top.accessLan;
      await ctx.save("guest", g);
    });
  },
};

const iotPage = {
  titlePt: "Rede IoT", titleEn: "IoT Network", groupPt: "Wireless", groupEn: "Wireless",
  render(cfg) {
    const block = (id, band) => `<div class="card" style="margin-bottom:12px"><header class="card-h">${id} GHz</header><div class="card-b grid-2">
      ${check(`en-${id}`, band.enabled, t("Ativar", "Enable"))}
      ${field("SSID", text(`ssid-${id}`, band.ssid))}
      ${field(t("Segurança", "Security"), sel(`sec-${id}`, band.security, [["wpa2", "WPA2-Personal"], ["wpa2wpa3", "WPA2/WPA3-Personal"], ["wpa3", "WPA3-Personal"], ["open", "Open"]]))}
      ${field(t("Senha", "Password"), pass(`pw-${id}`, band.password))}
      ${check(`hide-${id}`, band.hide, t("Ocultar SSID", "Hide SSID"))}
    </div></div>`;
    return `<form id="iot"><p class="muted" style="margin-bottom:12px">${t("Rede separada para lâmpadas, câmeras e alto-falantes. O 6 GHz não entra aqui.", "A separate network for lights, cameras and speakers. 6 GHz is not included.")}</p>
      ${block("2.4", cfg.iot.bands["2.4"])}${block("5", cfg.iot.bands["5"])}${saveBtn()}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#iot");
    bindEyes(form);
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const iot = clone(ctx.cfg.iot);
      ["2.4", "5"].forEach((id) => {
        iot.bands[id] = { enabled: !!d[`en-${id}`], ssid: d[`ssid-${id}`], security: d[`sec-${id}`], password: d[`pw-${id}`] || "", hide: !!d[`hide-${id}`] };
      });
      await ctx.save("iot", iot);
    });
  },
};

const usbPage = {
  titlePt: "Armazenamento USB", titleEn: "USB Storage", groupPt: "USB", groupEn: "USB",
  render(cfg) {
    const u = cfg.usb;
    if (!u.inserted) {
      return card("USB", `<p>${t("Nenhum dispositivo na porta USB 3.0.", "No device in the USB 3.0 port.")}</p><button class="btn" type="button" data-insert>${t("SIMULAR PENDRIVE", "SIMULATE DRIVE")}</button>`);
    }
    const folders = u.folders.map((f, i) => check("folder", f.share, esc(f.name), String(i))).join("");
    const accounts = u.accounts.map((a) => `<tr><td>${esc(a.user)}</td><td>${a.access === "rw" ? t("Leitura e escrita", "Read and write") : t("Somente leitura", "Read only")}</td><td>${esc(a.password)}</td></tr>`).join("");
    const pct = Math.round((u.used / u.capacity) * 100);
    return `<form id="usb">${card(esc(u.name), `
      <div class="kv"><span>${t("Sistema", "File system")}</span><b>${esc(u.fs)}</b><span>${t("Capacidade", "Capacity")}</span><b>${u.used} / ${u.capacity} GB</b></div>
      <div class="gauge" style="margin:10px 0"><span style="width:${pct}%"></span></div>
      <p class="muted">${t("Acesso local", "Local access")}: \\\\${esc(u.serverName)} · smb://${esc(u.serverName)} · ftp://tplinkwifi.net</p>
      <div class="grid-2" style="margin-top:12px">
        ${check("sambaWin", u.sambaWin, t("Samba para Windows", "Samba for Windows"))}
        ${check("sambaMac", u.sambaMac, t("Samba para macOS/Linux", "Samba for macOS/Linux"))}
        ${check("ftp", u.ftp, t("FTP local", "Local FTP"))}
        ${check("ftpInternet", u.ftpInternet, t("FTP pela Internet", "Internet FTP"))}
        ${field(t("Porta FTP", "FTP port"), num("ftpPort", u.ftpPort))}
        ${field(t("Nome do servidor", "Network/Media server name"), text("serverName", u.serverName))}
        ${check("media", u.media, t("Compartilhamento de mídia (DLNA)", "Media sharing (DLNA)"))}
        ${check("secure", u.secure, t("Compartilhamento seguro", "Secure sharing"))}
      </div>
      <h3 style="font-size:14px;margin:12px 0 8px">${t("Pastas", "Folders")}</h3>
      <div class="cats">${folders}</div>`, saveBtn(`<button class="btn-danger" type="button" data-eject>${t("REMOVER COM SEGURANÇA", "SAFELY REMOVE")}</button>`))}
      ${card(t("Contas de acesso", "Access accounts"), `<p class="muted">${t("O administrador lê e altera. O visitante só lê. Não use o mesmo usuário do Windows.", "The administrator can read and modify. Visitors can only read. Do not reuse your Windows username.")}</p>${table([t("Usuário", "Username"), t("Acesso", "Access"), t("Senha", "Password")], accounts)}`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#usb");
    if (!form) {
      const btn = root.querySelector("[data-insert]");
      if (btn) btn.onclick = () => guard(btn, async () => { await ctx.act({ action: "insert-usb" }); ctx.refresh(); });
      return;
    }
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const usb = clone(ctx.cfg.usb);
      ["sambaWin", "sambaMac", "ftp", "ftpInternet", "media", "secure"].forEach((k) => { usb[k] = !!d[k]; });
      usb.ftpPort = Number(d.ftpPort) || 21;
      usb.serverName = d.serverName || "TP-SHARE";
      const selected = new Set((Array.isArray(d.folder) ? d.folder : d.folder ? [d.folder] : []).map(String));
      usb.folders = usb.folders.map((f, i) => ({ ...f, share: selected.has(String(i)) }));
      await ctx.save("usb", usb);
    });
    root.querySelector("[data-eject]").onclick = () => guard(root.querySelector("[data-eject]"), async () => {
      if (!await confirm(t("Remover o USB com segurança?", "Safely remove the USB device?"))) return;
      await ctx.act({ action: "eject-usb" });
      toast(t("Dispositivo removido", "Device removed"));
      ctx.refresh();
    });
  },
};

const timeMachinePage = {
  titlePt: "Time Machine", titleEn: "Time Machine", groupPt: "USB", groupEn: "USB",
  render(cfg) {
    const tm = cfg.usb.timeMachine;
    const volumes = cfg.usb.folders.map((f) => [f.name, f.name]);
    return `<form id="tm">${card("Time Machine", `<p class="muted">${t("O Mac envia o backup para a pasta escolhida no USB do roteador.", "The Mac sends backups to the folder you select on the router's USB storage.")}</p>
      <div class="grid-2" style="margin-top:12px">
        ${check("enabled", tm.enabled, t("Ativar Time Machine", "Enable Time Machine"))}
        ${field(t("Local", "Location"), sel("volume", tm.volume, volumes.length ? volumes : [["TimeMachine", "TimeMachine"]]))}
        ${field(t("Limite (GB, 0 = sem limite)", "Size limit (GB, 0 = no limit)"), num("limit", tm.limit, 'min="0"'))}
      </div>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#tm");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const usb = clone(ctx.cfg.usb);
      usb.timeMachine = { enabled: !!d.enabled, volume: d.volume, limit: Number(d.limit) || 0 };
      await ctx.save("usb", usb);
    });
  },
};

const meshPage = {
  titlePt: "EasyMesh", titleEn: "EasyMesh", groupPt: "", groupEn: "",
  render(cfg) {
    const rows = cfg.meshDevices.map((d) => `<tr>
      <td><b>${esc(d.name)}</b><div class="muted">${esc(d.model)} · ${esc(d.mac)}</div></td>
      <td>${esc(d.location)}</td>
      <td>${d.role === "controller" ? t("Controlador", "Controller") : t("Satélite", "Satellite")}</td>
      <td>${esc(d.ip)}</td>
      <td>${d.signal}%</td>
      <td>${d.clients}</td>
      <td class="row-actions">
        <button class="btn-text" data-edit="${esc(d.id)}">${t("Editar", "Edit")}</button>
        ${d.role === "controller" ? "" : `<button class="btn-text danger" data-del="${esc(d.id)}">${t("Remover", "Remove")}</button>`}
      </td></tr>`).join("");
    return `<form id="mesh">${card("EasyMesh", `<div class="grid-2">
      ${check("enabled", cfg.easymesh.enabled, t("Ativar EasyMesh", "Enable EasyMesh"))}
      ${check("k", cfg.easymesh.k, "802.11k")}
      ${check("v", cfg.easymesh.v, "802.11v")}
      ${check("r", cfg.easymesh.r, "802.11r")}
    </div><p class="muted">${t("802.11k/v/r permitem a troca de ponto de acesso sem derrubar a chamada ou o vídeo. Roteadores e repetidores precisam ser compatíveis com EasyMesh ou OneMesh.", "802.11k/v/r let clients roam without dropping a call or a video. Routers and extenders must support EasyMesh or OneMesh.")}</p>`, saveBtn())}
    ${card(t("Dispositivos mesh", "Mesh devices"), `<div class="toolbar"><span></span><button class="btn" type="button" data-add>${t("ADICIONAR SATÉLITE", "ADD SATELLITE")}</button></div>${table([t("Dispositivo", "Device"), t("Local", "Location"), t("Função", "Role"), "IP", t("Sinal", "Signal"), t("Clientes", "Clients"), ""], rows)}`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#mesh");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("easymesh", { enabled: !!d.enabled, k: !!d.k, v: !!d.v, r: !!d.r });
    });
    root.querySelector("[data-add]").onclick = async () => {
      const data = await modal({
        title: t("Adicionar satélite", "Add satellite"),
        body: `<p class="muted">${t("Deixe o satélite perto deste roteador, confirme que o LED está pronto e pressione o WPS nos dois em até 2 minutos. Aqui o pareamento é simulado.", "Place the satellite next to this router, wait until its LED is ready, and press WPS on both within 2 minutes. Pairing is simulated here.")}</p>
          <div class="grid-2" style="margin-top:10px">
            ${field(t("Tipo", "Type"), sel("kind", "extender", [["extender", t("Repetidor TP-Link", "TP-Link extender")], ["router", t("Roteador TP-Link", "TP-Link router")]]))}
            ${field(t("Nome", "Name"), text("name", "RE700X"))}
            ${field(t("Local", "Location"), text("location", t("Quarto", "Bedroom")))}
            ${field(t("Modelo", "Model"), text("model", "RE700X"))}
          </div>`,
      });
      if (!data) return;
      const mac = `B0:4E:26:${Math.floor(Math.random() * 255).toString(16).padStart(2, "0")}:${Math.floor(Math.random() * 255).toString(16).padStart(2, "0")}:${Math.floor(Math.random() * 255).toString(16).padStart(2, "0")}`.toUpperCase();
      const list = ctx.cfg.meshDevices.concat([{ id: uid(), name: data.name, location: data.location, role: "agent", mac, ip: `192.168.0.${10 + ctx.cfg.meshDevices.length}`, model: data.model, clients: 0, online: true, signal: 68 }]);
      await ctx.save("meshDevices", list, { refresh: true });
    };
    root.querySelectorAll("[data-edit]").forEach((b) => {
      b.onclick = async () => {
        const d = ctx.cfg.meshDevices.find((x) => x.id === b.dataset.edit);
        const data = await modal({
          title: t("Editar dispositivo", "Edit device"),
          body: `<div class="grid-2">${field(t("Nome", "Name"), text("name", d.name))}${field(t("Local", "Location"), text("location", d.location))}</div>`,
        });
        if (!data) return;
        await ctx.save("meshDevices", ctx.cfg.meshDevices.map((x) => x.id === d.id ? { ...x, name: data.name, location: data.location } : x), { refresh: true });
      };
    });
    root.querySelectorAll("[data-del]").forEach((b) => {
      b.onclick = async () => {
        if (!await confirm(t("Remover este satélite da malha?", "Remove this satellite from the mesh?"))) return;
        await ctx.save("meshDevices", ctx.cfg.meshDevices.filter((d) => d.id !== b.dataset.del), { refresh: true });
      };
    });
  },
};

export const pages = {
  wireless: wirelessPage,
  multi: multiPage,
  schedule: schedulePage,
  wps: wpsPage,
  radio: radioPage,
  guest: guestPage,
  iot: iotPage,
  usb: usbPage,
  "time-machine": timeMachinePage,
  easymesh: meshPage,
};

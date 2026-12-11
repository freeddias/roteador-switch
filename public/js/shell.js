import { t, esc } from "./util.js";
import { icon } from "./icons.js";

const LOGO = `<svg class="logo-svg" viewBox="0 0 148 32" height="26" aria-label="tp-link">
  <path d="M18 8c4-6 10-7 14-1" fill="none" stroke="#4acbd6" stroke-width="2.4" stroke-linecap="round"/>
  <text x="0" y="26" font-family="Segoe UI, Arial, sans-serif" font-size="24" font-weight="700" fill="#222">tp-link</text>
</svg>`;

export const AP_BLOCK = new Set([
  "dhcp", "ddns", "routing", "forward", "trigger", "dmz", "upnp",
  "openvpn", "pptp", "l2tp", "wireguard", "vpnmerge", "parental", "qos", "ipv6", "iptv",
]);

const basic = [
  ["map", "map", "Mapa da Rede", "Network Map"],
  ["internet", "globe", "Internet", "Internet"],
  ["wireless", "wifi", "Wireless", "Wireless"],
  ["guest", "users", "Rede de Convidados", "Guest Network"],
  ["usb", "usb", "USB", "USB"],
  ["hs-check", "shield", "HomeShield", "HomeShield"],
  ["cloud", "cloud", "TP-Link ID", "TP-Link ID"],
];

const advanced = [
  ["map", "map", "Status", "Status"],
  ["quick", "wand", "Configuração Rápida", "Quick Setup"],
  ["mode", "mode", "Modo de Operação", "Operation Mode"],
  { id: "net", icon: "net", pt: "Rede", en: "Network", children: [
    ["internet", "Internet", "Internet"],
    ["lan", "LAN", "LAN"],
    ["iptv", "IPTV/VLAN", "IPTV/VLAN"],
    ["dhcp", "Servidor DHCP", "DHCP Server"],
    ["ddns", "DNS Dinâmico", "Dynamic DNS"],
    ["routing", "Roteamento", "Static Routing"],
  ] },
  { id: "wifi", icon: "wifi", pt: "Wireless", en: "Wireless", children: [
    ["wireless", "Configurações Wireless", "Wireless Settings"],
    ["multi", "Multi-Rede", "Multi-Network"],
    ["schedule", "Agenda Wireless", "Wireless Schedule"],
    ["wps", "WPS", "WPS"],
    ["radio", "Configurações Adicionais", "Additional Settings"],
  ] },
  ["guest", "users", "Rede de Convidados", "Guest Network"],
  ["iot", "wifi", "Rede IoT", "IoT Network"],
  { id: "usb", icon: "usb", pt: "USB", en: "USB", children: [
    ["usb", "Armazenamento USB", "USB Storage"],
    ["time-machine", "Time Machine", "Time Machine"],
  ] },
  ["easymesh", "mesh", "EasyMesh", "EasyMesh"],
  { id: "hs", icon: "shield", pt: "HomeShield", en: "HomeShield", children: [
    ["hs-check", "Verificação de Rede", "Network Check"],
    ["parental", "Controle dos Pais", "Parental Controls"],
    ["qos", "QoS", "QoS"],
    ["hs-more", "Mais Recursos", "More Features"],
  ] },
  { id: "sec", icon: "lock", pt: "Segurança", en: "Security", children: [
    ["firewall", "Firewall", "Firewall"],
    ["access", "Controle de Acesso", "Access Control"],
    ["binding", "Vinculação IP e MAC", "IP & MAC Binding"],
    ["alg", "ALG", "ALG"],
    ["isolation", "Isolamento de Dispositivos", "Device Isolation"],
  ] },
  { id: "nat", icon: "nat", pt: "Encaminhamento NAT", en: "NAT Forwarding", children: [
    ["forward", "Encaminhamento de Porta", "Port Forwarding"],
    ["trigger", "Disparo de Porta", "Port Triggering"],
    ["dmz", "DMZ", "DMZ"],
    ["upnp", "UPnP", "UPnP"],
  ] },
  { id: "vpn", icon: "vpn", pt: "Servidor VPN", en: "VPN Server", children: [
    ["openvpn", "OpenVPN", "OpenVPN"],
    ["pptp", "PPTP", "PPTP"],
    ["l2tp", "L2TP/IPSec", "L2TP/IPSec"],
    ["wireguard", "WireGuard", "WireGuard"],
    ["vpnmerge", "VPN Merge", "VPN Merge"],
  ] },
  ["ipv6", "ipv6", "IPv6", "IPv6"],
  { id: "sys", icon: "gear", pt: "Sistema", en: "System", children: [
    ["time", "Hora e Idioma", "Time & Language"],
    ["firmware", "Atualização de Firmware", "Firmware Update"],
    ["backup", "Backup e Restauração", "Backup & Restore"],
    ["reboot", "Reiniciar", "Reboot"],
    ["admin", "Administração", "Administration"],
    ["syslog", "Log do Sistema", "System Log"],
    ["diag", "Diagnóstico", "Diagnostics"],
    ["led", "Controle de LED", "LED Control"],
    ["eco", "Modo ECO", "ECO Mode"],
    ["about", "Sobre", "About"],
  ] },
  ["cloud", "cloud", "TP-Link ID", "TP-Link ID"],
];

function item(id, ic, pt, en, route, ap) {
  const blocked = ap && AP_BLOCK.has(id);
  const on = route === id ? " on" : "";
  return `<button class="nav-item${on}${blocked ? " blocked" : ""}" data-route="${id}" ${blocked ? 'data-disabled="1"' : ""}>${ic ? icon(ic) : ""}<span>${t(pt, en)}</span></button>`;
}

function nav(mode, route, ap) {
  const list = mode === "basic" ? basic : advanced;
  return list.map((entry) => {
    if (Array.isArray(entry)) return item(entry[0], entry[1], entry[2], entry[3], route, ap);
    const open = entry.children.some((c) => c[0] === route);
    const kids = entry.children.map((c) => item(c[0], "", c[1], c[2], route, ap)).join("");
    return `<div class="group${open ? " open" : ""}">
      <button class="grow" type="button" data-toggle>${icon(entry.icon)}<span>${t(entry.pt, entry.en)}</span>${icon("chev").replace("svg ", 'svg class="chev" ')}</button>
      <div class="sub">${kids}</div>
    </div>`;
  }).join("");
}

export function renderLogin() {
  return `<div class="login-page"><div class="login-card">
    ${LOGO}
    <h1>${t("Entrar", "Log In")}</h1>
    <p class="model">Archer BE550 · BE9300 Wi-Fi 7</p>
    <form id="login-form">
      <label class="field"><span>${t("Senha", "Password")}</span>
        <div class="pass"><input type="password" name="password" autofocus autocomplete="current-password"><button type="button" class="eye" data-eye>◕</button></div>
        <small>${t("Senha inicial do simulador: admin", "Simulator default password: admin")}</small>
      </label>
      <div class="form-actions" style="padding:16px 0 0"><button class="btn" type="submit" style="width:100%">${t("ENTRAR", "LOG IN")}</button></div>
    </form>
    <p style="margin-top:12px"><button class="btn-text" type="button" data-forgot>${t("Esqueceu a senha?", "Forgot password?")}</button></p>
    <div class="lang-mini">
      <button class="btn-ghost" type="button" data-setlang="pt">Português</button>
      <button class="btn-ghost" type="button" data-setlang="en">English</button>
    </div>
    <p class="foot">${t(
      "Simulador local da interface web dos roteadores TP-Link Archer (Wi-Fi 7). Não é um produto TP-Link e não altera a rede do computador.",
      "Local simulator of the TP-Link Archer (Wi-Fi 7) web interface. Not a TP-Link product and it does not change the computer's network."
    )}</p>
  </div></div>`;
}

export function renderShell(state, mode, route, page) {
  const ap = state.operationMode === "ap";
  const group = page.groupPt ? `${t(page.groupPt, page.groupEn)} / ` : "";
  const root = mode === "basic" ? t("Básico", "Basic") : t("Avançado", "Advanced");
  return `<div class="shell">
    <header class="top">
      <button class="burger" type="button" data-burger aria-label="menu">${icon("map")}</button>
      <div class="brand">${LOGO}<span class="model">${esc(state.meta.model)}</span></div>
      <div class="top-actions">
        <button class="icon-btn lang-btn" type="button" data-lang title="Language">${state.meta.language === "en" ? "EN" : "PT"}</button>
        <button class="icon-btn" type="button" data-go="cloud" title="TP-Link ID">${icon("cloud")}</button>
        <button class="icon-btn" type="button" data-reboot title="${t("Reiniciar", "Reboot")}">${icon("power")}</button>
        <button class="icon-btn" type="button" data-logout title="${t("Sair", "Log Out")}">${icon("out")}</button>
      </div>
    </header>
    <aside>
      <div class="mode-switch">
        <button type="button" data-uimode="basic" class="${mode === "basic" ? "on" : ""}">${t("Básico", "Basic")}</button>
        <button type="button" data-uimode="advanced" class="${mode === "advanced" ? "on" : ""}">${t("Avançado", "Advanced")}</button>
      </div>
      <nav>${nav(mode, route, ap)}</nav>
    </aside>
    <main>
      <div class="crumb">${root} / ${group}<b>${t(page.titlePt, page.titleEn)}</b></div>
      <h1>${t(page.titlePt, page.titleEn)}</h1>
      ${ap ? `<div class="banner">${t(
        "Modo Ponto de Acesso. Controle dos Pais, QoS, NAT, VPN, DHCP, IPTV e IPv6 ficam indisponíveis, como no firmware original.",
        "Access Point mode. Parental Controls, QoS, NAT, VPN, DHCP, IPTV and IPv6 are unavailable, as on the original firmware."
      )}</div>` : ""}
      <div id="view"></div>
    </main>
  </div>`;
}

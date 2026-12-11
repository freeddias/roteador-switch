import { t, getLang, setLang } from "./i18n.js";
import { esc } from "./ui.js";

export function bars(fill) {
  const heights = [8, 12, 16, 20, 16, 11, 18, 24, 18, 13, 9];
  return heights.map((h, i) => `<rect x="${i * 6}" y="${24 - h}" width="4" height="${h}" fill="${fill}"/>`).join("");
}

export function brand(dark) {
  const fill = dark ? "#049fd9" : "#7ad7f0";
  return `<span class="brand${dark ? " dark" : ""}"><svg width="68" height="26" viewBox="0 0 66 26" aria-hidden="true">${bars(fill)}</svg><span>cisco</span></span>`;
}

const MENU = () => [
  ["dashboard", t("Painel", "Dashboard"), true],
  ["wizard", t("Assistente de configuração", "Configuration Wizards"), true],
  [t("Status e estatísticas", "Status and Statistics"), [
    ["summary", t("Resumo do sistema", "System Summary")],
    ["health", t("Integridade e energia", "Health and Power")],
    ["util", t("Utilização da porta", "Port Utilization")],
    ["iface", t("Interface", "Interface")],
    ["rmon", t("RMON", "RMON")],
    ["span", t("SPAN", "SPAN")],
    ["sflow", t("sFlow", "sFlow")],
    ["log", t("Exibir log", "View Log")],
  ]],
  [t("Administração", "Administration"), [
    ["sys", t("Configurações do sistema", "System Settings")],
    ["users", t("Contas de usuário", "User Accounts")],
    ["timeout", t("Tempo ocioso da sessão", "Idle Session Timeout")],
    ["time", t("Hora do sistema", "System Time")],
    ["syslog", t("Configurações de log", "Log Settings")],
    ["files", t("Operações de arquivo", "File Operations")],
    ["reboot", t("Reiniciar", "Reboot")],
    ["console", t("Console", "Console Settings")],
    ["stack", t("Empilhamento", "Stack Management")],
    ["cdp", t("Descoberta - CDP", "Discovery - CDP")],
    ["lldp", t("Descoberta - LLDP", "Discovery - LLDP")],
    ["ping", t("Ping", "Ping")],
    ["trace", t("Traceroute", "Traceroute")],
  ]],
  [t("Gerenciamento de portas", "Port Management"), [
    ["ports", t("Configurações de porta", "Port Settings")],
    ["err", t("Recuperação de erro", "Error Recovery Settings")],
    ["lbd", t("Detecção de loopback", "Loopback Detection")],
    ["lag", t("Agregação de links", "Link Aggregation")],
    ["poe", t("PoE", "PoE")],
    ["green", t("Green Ethernet", "Green Ethernet")],
    ["udld", t("UDLD", "UDLD")],
  ]],
  ["smartport", t("Smartport", "Smartport"), true],
  [t("Gerenciamento de VLAN", "VLAN Management"), [
    ["vlans", t("Configurações de VLAN", "VLAN Settings")],
    ["vlanif", t("Configurações de interface", "Interface Settings")],
    ["portvlan", t("Porta para VLAN", "Port to VLAN")],
    ["voice", t("VLAN de voz", "Voice VLAN")],
    ["gvrp", t("GVRP", "GVRP")],
  ]],
  [t("Spanning Tree", "Spanning Tree"), [
    ["stp", t("Status e configurações globais", "STP Status & Global Settings")],
    ["stpif", t("Interface STP", "STP Interface Settings")],
    ["rstp", t("Interface RSTP", "RSTP Interface Settings")],
  ]],
  [t("Tabelas de endereços MAC", "MAC Address Tables"), [
    ["macs", t("Endereços estáticos", "Static Addresses")],
    ["macd", t("Endereços dinâmicos", "Dynamic Addresses")],
  ]],
  [t("Multicast", "Multicast"), [
    ["mcast", t("Propriedades", "Properties")],
    ["igmp", t("IGMP Snooping", "IGMP Snooping")],
  ]],
  [t("Configuração IPv4", "IPv4 Configuration"), [
    ["ipv4", t("Interface IPv4", "IPv4 Interface")],
    ["routes", t("Rotas estáticas", "IPv4 Static Routes")],
    ["arp", t("ARP", "ARP")],
  ]],
  [t("Segurança", "Security"), [
    ["psec", t("Segurança de porta", "Port Security")],
    ["storm", t("Controle de tempestade", "Storm Control")],
    ["dot1x", t("802.1X", "802.1X")],
    ["radius", t("RADIUS", "RADIUS")],
    ["dos", t("Prevenção de DoS", "DoS Prevention")],
  ]],
  [t("Controle de acesso", "Access Control"), [
    ["macacl", t("ACL MAC", "MAC ACL")],
    ["ipacl", t("ACL IPv4", "IPv4 ACL")],
    ["bind", t("Associação de ACL", "ACL Binding")],
  ]],
  [t("Qualidade de serviço", "Quality of Service"), [
    ["qos", t("Propriedades", "Properties")],
    ["queue", t("Fila", "Queue")],
    ["cos", t("CoS para fila", "CoS to Queue")],
    ["dscp", t("DSCP para fila", "DSCP to Queue")],
    ["bw", t("Largura de banda", "Bandwidth")],
  ]],
  [t("SNMP", "SNMP"), [
    ["snmp", t("Propriedades", "Properties")],
    ["community", t("Comunidades", "Communities")],
    ["traps", t("Destinatários de trap", "Trap Receivers")],
  ]],
];

function floppy() {
  return `<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7"><path d="M5 3h11l3 3v15H5z"/><path d="M8 3v6h8V3M8 21v-7h8v7"/></svg>`;
}

export function renderLogin(error = "") {
  return `<div class="login-page"><form class="login-card" id="login">
    ${brand(true)}
    <h1>Cisco Business 350</h1>
    <p class="sub">CBS350-24P-4X · ${esc(t("Switch gerenciável", "Managed Switch"))}</p>
    <label for="user">${esc(t("Nome de usuário", "Username"))}</label>
    <input id="user" name="username" autocomplete="username" value="cisco">
    <label for="pass">${esc(t("Senha", "Password"))}</label>
    <input id="pass" name="password" type="password" autocomplete="current-password" value="cisco">
    <p class="err">${esc(error)}</p>
    <button class="primary" type="submit">${esc(t("Entrar", "Log In"))}</button>
    <div class="hint">${esc(t("Padrão de fábrica deste modelo: usuário cisco, senha cisco.", "Factory default for this model: username cisco, password cisco."))}</div>
    <p class="disclaimer">${esc(t("Simulador local da interface Cisco Business. Não altera a rede nem qualquer switch físico.", "Local simulator of the Cisco Business web interface. It does not change this computer's network or any physical switch."))}</p>
  </form></div>`;
}

export function renderShell(state, active) {
  const menu = MENU().map((entry) => {
    if (entry[2] === true) {
      const [id, label] = entry;
      return `<button type="button" class="nav-link top-link${id === active ? " active" : ""}" data-go="${id}" data-label="${esc(label)}">${esc(label)}</button>`;
    }
    const [title, items] = entry;
    const open = items.some(([id]) => id === active);
    const kids = items.map(([id, label]) => `<button type="button" class="nav-link${id === active ? " active" : ""}" data-go="${id}" data-label="${esc(label)}">${esc(label)}</button>`).join("");
    return `<div class="group${open ? " open" : ""}"><button type="button" class="group-h">${esc(title)} <span class="chev">▸</span></button><div class="kids">${kids}</div></div>`;
  }).join("");
  const user = state.session?.user || "cisco";
  return `<div class="shell">
    <header>
      <button type="button" id="menu-btn" class="icon" aria-label="menu">☰</button>
      ${brand(false)}
      <span class="product">${esc(state.meta.pid)}</span>
      <span class="host">${esc(state.meta.hostname)}</span>
      <span class="tools-h">
        <button type="button" id="save-cfg" class="icon${state.unsaved ? " dirty" : ""}" title="${esc(t("Salvar configuração", "Save configuration"))}"${state.session?.priv < 15 ? " disabled" : ""}>${floppy()}</button>
        <button type="button" id="lang">${getLang() === "en" ? "EN" : "PT"}</button>
        <span>${esc(user)}</span>
        <button type="button" id="logout">${esc(t("Sair", "Log Out"))}</button>
      </span>
    </header>
    <aside>
      <div class="nav-q"><input id="nav-q" placeholder="${esc(t("Pesquisar", "Search"))}" aria-label="${esc(t("Pesquisar", "Search"))}"></div>
      <nav>${menu}</nav>
    </aside>
    <main>
      <div id="banner" class="banner" hidden></div>
      ${state.session?.priv < 15 ? `<div class="ro">${esc(t("Sessão somente leitura (privilégio 1). Aplicar e Salvar ficam indisponíveis.", "Read-only session (privilege 1). Apply and Save are unavailable."))}</div>` : ""}
      ${state.unsaved ? `<div class="banner warn">${esc(t("A configuração em execução foi alterada. Salve na configuração de inicialização para mantê-la após o reinício.", "The running configuration has changed. Save it to the startup configuration to keep it after reboot."))}</div>` : ""}
      <div id="view"></div>
    </main>
  </div>`;
}

export function bindChrome(handlers) {
  const q = document.getElementById("nav-q");
  if (q) q.oninput = () => {
    const term = q.value.trim().toLowerCase();
    document.querySelectorAll(".nav-link").forEach((el) => {
      el.hidden = term && !el.dataset.label.toLowerCase().includes(term);
    });
    document.querySelectorAll(".group").forEach((group) => {
      const any = [...group.querySelectorAll(".nav-link")].some((el) => !el.hidden);
      group.hidden = term && !any;
      if (term && any) group.classList.add("open");
    });
  };
  document.querySelectorAll("[data-go]").forEach((btn) => {
    btn.onclick = () => {
      document.querySelector("aside")?.classList.remove("open");
      handlers.go(btn.dataset.go);
    };
  });
  document.querySelectorAll(".group-h").forEach((btn) => {
    btn.onclick = () => btn.parentElement.classList.toggle("open");
  });
  const menu = document.getElementById("menu-btn");
  if (menu) menu.onclick = () => document.querySelector("aside").classList.toggle("open");
  document.getElementById("save-cfg").onclick = handlers.saveCfg;
  document.getElementById("logout").onclick = handlers.logout;
  document.getElementById("lang").onclick = handlers.lang;
}

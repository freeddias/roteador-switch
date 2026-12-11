import * as api from "./api.js";
import {
  t, esc, field, text, pass, num, sel, check, card, saveBtn, table,
  readForm, bindEyes, modal, confirm, toast, guard, fmtDate, weekGrid, bindWeek, slotsOf, QUESTIONS, questionLabel,
} from "./util.js";

const ZONES = [
  ["America/Sao_Paulo", "Brasília (GMT-03:00)"],
  ["America/Manaus", "Manaus (GMT-04:00)"],
  ["America/Rio_Branco", "Rio Branco (GMT-05:00)"],
  ["America/Noronha", "Fernando de Noronha (GMT-02:00)"],
  ["Europe/Lisbon", "Lisboa (GMT+00:00)"],
  ["Europe/London", "Londres (GMT+00:00)"],
  ["America/New_York", "Nova York (GMT-05:00)"],
  ["UTC", "UTC"],
];
const DAYS = () => [t("Seg", "Mon"), t("Ter", "Tue"), t("Qua", "Wed"), t("Qui", "Thu"), t("Sex", "Fri"), t("Sáb", "Sat"), t("Dom", "Sun")];

const timePage = {
  titlePt: "Hora e Idioma", titleEn: "Time & Language", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    const s = cfg.system;
    return `<form id="time">${card(t("Hora do sistema", "System time"), `<div class="grid-2">
      ${check("hours24", s.hours24, t("Formato 24 horas", "24-hour time"))}
      ${field(t("Obter hora", "Set time"), sel("timeMode", s.timeMode, [["internet", t("Da Internet", "Get from Internet")], ["device", t("Deste dispositivo", "Get from managing device")], ["manual", t("Manual", "Manually")]]))}
      ${field(t("Fuso horário", "Time zone"), sel("timezone", s.timezone, ZONES))}
      ${field("NTP I", text("ntp1", s.ntp1))}
      ${field("NTP II", text("ntp2", s.ntp2))}
      <div data-manual>${field(t("Data", "Date"), `<input type="date" name="manualDate" value="${esc(s.manualDate)}">`)}</div>
      <div data-manual>${field(t("Hora", "Time"), `<input type="time" name="manualTime" value="${esc(s.manualTime)}" step="1">`)}</div>
      ${check("dst", s.dst, t("Horário de verão", "Daylight saving time"))}
      ${field(t("Início (MM-DD HH:mm)", "Start (MM-DD HH:mm)"), text("dstStart", s.dstStart))}
      ${field(t("Fim (MM-DD HH:mm)", "End (MM-DD HH:mm)"), text("dstEnd", s.dstEnd))}
    </div>
    <p class="muted">${t("Horário deste navegador", "This browser's time")}: ${fmtDate(new Date().toISOString())}. ${t("A agenda Wi-Fi, o controle dos pais e o reinício usam este relógio.", "Wireless schedule, parental controls and reboot use this clock.")}</p>`, saveBtn())}
    ${card(t("Idioma", "Language"), `<div class="inline">
      <button class="btn${cfg.meta.language === "pt" ? "" : " btn-ghost"}" type="button" data-lang="pt">Português</button>
      <button class="btn${cfg.meta.language === "en" ? "" : " btn-ghost"}" type="button" data-lang="en">English</button>
    </div>`)}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#time");
    const apply = () => {
      const manual = form.querySelector("[name=timeMode]").value === "manual";
      form.querySelectorAll("[data-manual]").forEach((el) => { el.hidden = !manual; });
    };
    form.querySelector("[name=timeMode]").onchange = () => {
      if (form.querySelector("[name=timeMode]").value === "device") {
        const now = new Date();
        const p = (n) => String(n).padStart(2, "0");
        form.querySelector("[name=manualDate]").value = `${now.getFullYear()}-${p(now.getMonth() + 1)}-${p(now.getDate())}`;
        form.querySelector("[name=manualTime]").value = `${p(now.getHours())}:${p(now.getMinutes())}:${p(now.getSeconds())}`;
      }
      apply();
    };
    apply();
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("system", {
        ...ctx.cfg.system,
        hours24: !!d.hours24,
        timeMode: d.timeMode,
        timezone: d.timezone,
        ntp1: d.ntp1,
        ntp2: d.ntp2,
        manualDate: d.manualDate,
        manualTime: d.manualTime,
        dst: !!d.dst,
        dstStart: d.dstStart,
        dstEnd: d.dstEnd,
      });
    });
    root.querySelectorAll("[data-lang]").forEach((b) => {
      b.onclick = () => ctx.save("meta", { language: b.dataset.lang, quickSetupDone: ctx.cfg.meta.quickSetupDone }, { refresh: true });
    });
  },
};

const firmwarePage = {
  titlePt: "Atualização de Firmware", titleEn: "Firmware Update", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    const sats = cfg.meshDevices.filter((d) => d.role !== "controller").map((d) => `<tr><td>${esc(d.name)}</td><td>${esc(d.model)}</td><td>${esc(cfg.meta.firmware)}</td><td>${t("Atualizado", "Up to date")}</td></tr>`).join("");
    return `<form id="fwup">${card(t("Atualização automática", "Auto update"), `<div class="grid-2">
      ${check("firmwareAuto", cfg.system.firmwareAuto, t("Atualizar automaticamente", "Auto update"))}
      ${field(t("Horário", "Update time"), `<input type="time" name="firmwareTime" value="${esc(cfg.system.firmwareTime)}">`)}
    </div><p class="muted">${t("Faça backup antes de atualizar. Não desligue o roteador durante o processo.", "Back up before updating. Do not power off the router during the process.")}</p>`, saveBtn())}
    ${card(t("Atualização online", "Online update"), `<div class="kv"><span>${t("Versão atual", "Current version")}</span><b>${esc(cfg.meta.firmware)}</b><span>${t("Versão mais recente", "Latest version")}</span><b id="latest">${esc(cfg.meta.latestFirmware)}</b></div>
      <div class="form-actions"><button class="btn-ghost" type="button" data-check>${t("PROCURAR ATUALIZAÇÕES", "CHECK FOR UPDATES")}</button><button class="btn" type="button" data-online>${t("ATUALIZAR", "UPDATE")}</button></div>`)}
    ${card(t("Atualização local", "Local update"), `<label class="field"><span>${t("Arquivo de firmware", "Firmware file")}</span><input type="file" name="bin" accept=".bin"></label>
      <div class="form-actions"><button class="btn" type="button" data-local>${t("ATUALIZAR", "UPDATE")}</button></div>`)}
    ${card(t("Satélites EasyMesh", "EasyMesh satellite update"), table([t("Dispositivo", "Device"), t("Modelo", "Model"), "Firmware", t("Status", "Status")], sats))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#fwup");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("system", { ...ctx.cfg.system, firmwareAuto: !!d.firmwareAuto, firmwareTime: d.firmwareTime });
    });
    root.querySelector("[data-check]").onclick = () => guard(root.querySelector("[data-check]"), async () => {
      const res = await ctx.act({ action: "firmware-check" });
      root.querySelector("#latest").textContent = res.latest;
      toast(res.update ? t("Há uma atualização.", "An update is available.") : t("O firmware está atualizado.", "The firmware is up to date."));
    });
    root.querySelector("[data-online]").onclick = () => guard(root.querySelector("[data-online]"), async () => {
      if (!await confirm(t("Atualizar e reiniciar agora?", "Update and reboot now?"))) return;
      await ctx.act({ action: "firmware-update" });
      toast(t("Firmware atualizado", "Firmware updated"));
      ctx.refresh();
    });
    root.querySelector("[data-local]").onclick = () => guard(root.querySelector("[data-local]"), async () => {
      const file = form.querySelector("[name=bin]").files[0];
      if (!file) throw new Error(t("Escolha um arquivo .bin.", "Choose a .bin file."));
      await ctx.act({ action: "firmware-update", version: `1.1.3 Build ${new Date().toISOString().slice(0, 10).replace(/-/g, "")} rel.local` });
      toast(t(`Arquivo ${file.name} aplicado (simulação).`, `File ${file.name} applied (simulation).`));
      ctx.refresh();
    });
  },
};

const backupPage = {
  titlePt: "Backup e Restauração", titleEn: "Backup & Restore", groupPt: "Sistema", groupEn: "System",
  render: () => `${card(t("Backup", "Backup"), `<p class="muted">${t("O arquivo guarda a configuração deste simulador, inclusive segredos locais. Guarde-o com cuidado.", "The file stores this simulator's configuration, including local secrets. Keep it private.")}</p><button class="btn" type="button" data-backup>${t("FAZER BACKUP", "BACK UP")}</button>`)}
    ${card(t("Restaurar", "Restore"), `<label class="field"><span>${t("Arquivo de backup", "Backup file")}</span><input type="file" id="restore-file" accept="application/json,.json"></label><button class="btn" type="button" data-restore>${t("RESTAURAR", "RESTORE")}</button>`)}
    ${card(t("Restaurar padrão", "Factory defaults"), `<p class="muted">${t("A restauração parcial mantém a senha de acesso. A restauração de fábrica volta a senha admin.", "The partial restore keeps the login password. Factory restore returns the password to admin.")}</p>
      <div class="form-actions" style="padding-left:0"><button class="btn-ghost" type="button" data-keep>${t("RESTAURAR (MANTER SENHA)", "RESTORE (KEEP PASSWORD)")}</button><button class="btn-danger" type="button" data-factory>${t("RESTAURAÇÃO DE FÁBRICA", "FACTORY RESTORE")}</button></div>`)}`,
  mount(root, ctx) {
    root.querySelector("[data-backup]").onclick = () => guard(root.querySelector("[data-backup]"), () => api.download("/api/backup", "archer-be550-backup.json"));
    root.querySelector("[data-restore]").onclick = () => guard(root.querySelector("[data-restore]"), async () => {
      const file = root.querySelector("#restore-file").files[0];
      if (!file) throw new Error(t("Escolha o arquivo de backup.", "Choose the backup file."));
      const config = JSON.parse(await file.text());
      if (!await confirm(t("Restaurar este backup e entrar de novo?", "Restore this backup and log in again?"))) return;
      const res = await fetch("/api/restore", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ config }) });
      if (!res.ok) throw new Error(t("Arquivo inválido.", "Invalid file."));
      toast(t("Configuração restaurada", "Configuration restored"));
      location.reload();
    });
    root.querySelector("[data-keep]").onclick = async () => {
      if (!await confirm(t("Restaurar o padrão mantendo a senha?", "Restore defaults and keep the password?"))) return;
      await ctx.act({ action: "factory", keepPassword: true });
    };
    root.querySelector("[data-factory]").onclick = async () => {
      if (!await confirm(t("Apagar toda a configuração? A senha volta a ser admin.", "Erase the whole configuration? The password returns to admin."))) return;
      await ctx.act({ action: "factory", keepPassword: false });
    };
  },
};

const rebootPage = {
  titlePt: "Reiniciar", titleEn: "Reboot", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    const boxes = DAYS().map((label, i) => check("rebootDays", cfg.system.rebootDays.includes(i), label, String(i))).join("");
    return `<form id="reboot">${card(t("Agenda de reinício", "Reboot schedule"), `<div class="grid-2">
      ${check("rebootEnabled", cfg.system.rebootEnabled, t("Reiniciar automaticamente", "Enable reboot schedule"))}
      ${field(t("Horário", "Reboot time"), `<input type="time" name="rebootTime" value="${esc(cfg.system.rebootTime)}">`)}
      <div class="span-2 cats">${boxes}</div>
    </div><p class="muted">${t("O reinício programado limpa o cache e melhora a estabilidade.", "A scheduled reboot clears the cache and improves stability.")}</p>`, saveBtn(`<button class="btn-danger" type="button" data-now>${t("REINICIAR AGORA", "REBOOT NOW")}</button>`))}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#reboot");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      const days = (Array.isArray(d.rebootDays) ? d.rebootDays : d.rebootDays ? [d.rebootDays] : []).map(Number);
      await ctx.save("system", { ...ctx.cfg.system, rebootEnabled: !!d.rebootEnabled, rebootTime: d.rebootTime, rebootDays: days });
    });
    root.querySelector("[data-now]").onclick = async () => {
      if (!await confirm(t("Reiniciar o roteador agora?", "Reboot the router now?"))) return;
      await ctx.act({ action: "reboot" });
    };
  },
};

const adminPage = {
  titlePt: "Administração", titleEn: "Administration", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    const a = cfg.auth;
    const q = QUESTIONS.map((row) => `<option value="${row[0]}">${t(row[1], row[2])}</option>`).join("");
    const devs = a.localDevices.map((d) => `<tr><td>${esc(d.mac)}</td><td>${esc(d.desc)}</td></tr>`).join("");
    return `<form id="pwd">${card(t("Alterar senha", "Change password"), `<div class="grid-2">
      ${field(t("Verificação", "Verification"), sel("via", "local", [["local", t("Senha atual", "Local password")], ["questions", t("Perguntas de segurança", "Security questions")]]))}
      ${field(t("Senha atual", "Old password"), pass("oldPassword", ""))}
      ${field(t("Nova senha", "New password"), pass("password", ""))}
      ${field(t("Confirmar senha", "Confirm password"), pass("password2", ""))}
    </div><p class="muted">${t("De 6 a 32 caracteres. Se entrar com TP-Link ID, a senha local continua valendo para o acesso sem a nuvem.", "6 to 32 characters. If you sign in with a TP-Link ID, the local password still works for access without the cloud.")}</p>
    <button class="btn" type="submit">${t("SALVAR", "SAVE")}</button>`)}</form>
    <form id="questions">${card(t("Perguntas de segurança", "Security questions"), `<p class="muted">${cfg.auth.hasQuestions ? t("Perguntas já definidas.", "Questions are already set.") : t("Defina pelo menos duas.", "Set at least two.")}</p>
      <div class="grid-2">
        ${field(t("Senha de administrador", "Admin password"), pass("password", ""))}
        ${field(t("Pergunta 1", "Question 1"), `<select name="q1">${q}</select>`)}
        ${field(t("Resposta 1", "Answer 1"), text("a1", ""))}
        ${field(t("Pergunta 2", "Question 2"), `<select name="q2">${q}</select>`)}
        ${field(t("Resposta 2", "Answer 2"), text("a2", ""))}
      </div><button class="btn" type="submit">${t("SALVAR", "SAVE")}</button>`)}</form>
    <form id="recover">${card(t("Recuperação de senha", "Password recovery"), `<div class="grid-2">
      ${check("recoveryEnabled", a.recoveryEnabled, t("Ativar recuperação", "Enable password recovery"))}
      ${field(t("De", "Email from"), text("from", a.smtp.from))}
      ${field(t("Para", "Email to"), text("to", a.smtp.to))}
      ${field(t("Servidor SMTP", "SMTP server"), text("server", a.smtp.server, 'placeholder="smtp.gmail.com"'))}
      ${field(t("Porta", "Port"), num("port", a.smtp.port))}
      ${check("auth", a.smtp.auth, t("Exigir autenticação", "Enable authentication"))}
      ${field(t("Usuário", "Username"), text("user", a.smtp.user))}
      ${field(t("Senha do e-mail", "Email password"), pass("password", a.smtp.password))}
    </div><p class="muted">${t("Neste simulador o e-mail não sai da máquina. O código aparece na própria tela de recuperação.", "In this simulator the email never leaves the machine. The code is shown on the recovery screen.")}</p>`, saveBtn())}</form>
    <form id="local">${card(t("Gerenciamento local", "Local management"), `<div class="grid-2">
      ${check("localHttps", a.localHttps, t("Permitir também HTTPS", "Local management via HTTPS"))}
      ${field(t("Quem gerencia", "Local managers"), sel("localScope", a.localScope, [["all", t("Todos os dispositivos", "All devices")], ["specified", t("Dispositivos específicos", "Specified devices")]]))}
      ${field("MAC", text("mac", ""))}
      ${field(t("Descrição", "Description"), text("desc", ""))}
    </div>${table(["MAC", t("Descrição", "Description")], devs)}
    <p class="muted">${t("O simulador continua em HTTP. A opção apenas registra a preferência, como o item da página real.", "The simulator stays on HTTP. The option only stores the preference, like the real page.")}</p>`, saveBtn(`<button class="btn-ghost" type="button" data-add-local>${t("ADICIONAR", "ADD")}</button>`))}</form>
    <form id="remote">${card(t("Gerenciamento remoto", "Remote management"), `<div class="grid-2">
      ${check("remoteEnabled", a.remoteEnabled, t("Ativar gerenciamento remoto", "Enable remote management"))}
      ${field(t("Porta HTTPS", "HTTPS port"), num("remoteHttps", a.remoteHttps, 'min="1" max="65535"'))}
      ${field(t("Porta HTTP", "HTTP port"), num("remoteHttp", a.remoteHttp, 'min="1" max="65535"'))}
      ${field(t("Dispositivos remotos", "Remote managers"), sel("remoteScope", a.remoteScope, [["all", t("Todos", "All devices")], ["specified", t("Somente este IP", "Specified device")]]))}
      ${field(t("Somente este IP", "Only this IP address"), text("remoteIp", a.remoteIp))}
    </div><p class="muted">${t("No aparelho real o acesso seria https://IP-WAN:porta. Aqui a opção não abre a porta do computador.", "On a real device access would be https://WAN-IP:port. Here the option does not open a port on the computer.")}</p>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    bindEyes(root);
    root.querySelector("#pwd").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      if (d.password !== d.password2) throw new Error(t("A confirmação não confere.", "Confirmation does not match."));
      let answers = [];
      if (d.via === "questions") {
        const qs = ctx.cfg.auth.questions || [];
        if (!qs.length) throw new Error(t("Defina as perguntas primeiro.", "Set the security questions first."));
        const data = await modal({
          title: t("Perguntas", "Questions"),
          body: qs.map((q, i) => field(questionLabel(q.q), text(`ans${i}`, ""))).join(""),
        });
        if (!data) return;
        answers = qs.map((_, i) => data[`ans${i}`]);
      }
      await api.password({ via: d.via, oldPassword: d.oldPassword, password: d.password, answers });
      toast(t("Senha alterada", "Password changed"));
      e.target.reset();
    });
    root.querySelector("#questions").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await api.questions({
        password: d.password,
        questions: [{ q: d.q1, a: d.a1 }, { q: d.q2, a: d.a2 }],
      });
      toast(t("Perguntas salvas", "Questions saved"));
      ctx.refresh();
    });
    root.querySelector("#recover").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await ctx.save("auth", {
        ...ctx.cfg.auth,
        recoveryEnabled: !!d.recoveryEnabled,
        smtp: { from: d.from, to: d.to, server: d.server, port: Number(d.port) || 587, auth: !!d.auth, user: d.user, password: d.password },
      });
    });
    root.querySelector("#local").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await ctx.save("auth", { ...ctx.cfg.auth, localHttps: !!d.localHttps, localScope: d.localScope });
    });
    root.querySelector("[data-add-local]").onclick = async () => {
      const d = readForm(root.querySelector("#local"));
      if (!d.mac) return toast(t("Informe o MAC.", "Enter the MAC."), "err");
      const localDevices = ctx.cfg.auth.localDevices.concat([{ mac: d.mac, desc: d.desc || "" }]);
      await ctx.save("auth", { ...ctx.cfg.auth, localScope: "specified", localDevices }, { refresh: true });
    };
    root.querySelector("#remote").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await ctx.save("auth", {
        ...ctx.cfg.auth,
        remoteEnabled: !!d.remoteEnabled,
        remoteHttps: Number(d.remoteHttps) || 443,
        remoteHttp: Number(d.remoteHttp) || 80,
        remoteScope: d.remoteScope,
        remoteIp: d.remoteIp,
      });
    });
  },
};

const logPage = {
  titlePt: "Log do Sistema", titleEn: "System Log", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    const m = cfg.system.logMail;
    return `<div class="toolbar">
      <div class="inline">${sel("type", "ALL", [["ALL", t("Todos os tipos", "All types")], ["System", t("Sistema", "System")], ["DHCP", "DHCP"], ["Wireless", "Wireless"], ["NAT", "NAT"]])}
      ${sel("level", "ALL", [["ALL", t("Todos os níveis", "All levels")], ["INFO", "INFO"], ["WARNING", "WARNING"], ["ERROR", "ERROR"]])}</div>
      <button class="btn-ghost" type="button" data-save>${t("SALVAR NO COMPUTADOR", "SAVE TO LOCAL")}</button>
    </div>
    <div id="logtable"></div>
    <form id="mail" style="margin-top:16px">${card(t("Enviar log por e-mail", "Mail log"), `<div class="grid-2">
      ${field(t("De", "Email from"), text("from", m.from))}
      ${field(t("Para", "Email to"), text("to", m.to))}
      ${field(t("Usuário", "Username"), text("user", m.user))}
      ${field(t("Senha", "Password"), pass("password", m.password))}
      ${field("SMTP", text("server", m.server))}
      ${check("auth", m.auth, t("Exigir senha", "Require password"))}
      ${check("auto", m.auto, t("Enviar automaticamente", "Mail log automatically"))}
      ${field(t("Frequência", "Frequency"), sel("frequency", m.frequency, [["daily", t("Diária", "Daily")], ["weekly", t("Semanal", "Weekly")]]))}
    </div>`, saveBtn(`<button class="btn-ghost" type="button" data-send>${t("ENVIAR AGORA", "SEND NOW")}</button>`))}</form>`;
  },
  mount(root, ctx) {
    const draw = () => {
      const type = root.querySelector("[name=type]").value;
      const level = root.querySelector("[name=level]").value;
      const rows = ctx.cfg.system.logs.filter((l) => (type === "ALL" || l.type === type) && (level === "ALL" || l.level === level))
        .map((l) => `<tr><td>${fmtDate(l.time)}</td><td>${esc(l.type)}</td><td>${esc(l.level)}</td><td>${esc(l.content)}</td></tr>`).join("");
      root.querySelector("#logtable").innerHTML = table([t("Hora", "Time"), t("Tipo", "Type"), t("Nível", "Level"), t("Conteúdo", "Content")], rows);
    };
    root.querySelector("[name=type]").onchange = draw;
    root.querySelector("[name=level]").onchange = draw;
    draw();
    bindEyes(root);
    root.querySelector("[data-save]").onclick = () => {
      const text = ctx.cfg.system.logs.map((l) => `${fmtDate(l.time)}\t${l.type}\t${l.level}\t${l.content}`).join("\n");
      const a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "text/plain" }));
      a.download = "archer-be550-log.txt";
      a.click();
    };
    root.querySelector("#mail").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await ctx.save("system", { ...ctx.cfg.system, logMail: { from: d.from, to: d.to, user: d.user, password: d.password, server: d.server, auth: !!d.auth, auto: !!d.auto, frequency: d.frequency } });
    });
    root.querySelector("[data-send]").onclick = () => guard(root.querySelector("[data-send]"), async () => {
      const d = readForm(root.querySelector("#mail"));
      await ctx.save("system", { ...ctx.cfg.system, logMail: { ...ctx.cfg.system.logMail, to: d.to, from: d.from, server: d.server } });
      await ctx.act({ action: "mail-log" });
      toast(t("Envio simulado registrado no log.", "Simulated delivery recorded in the log."));
      ctx.refresh();
    });
  },
};

const diagPage = {
  titlePt: "Diagnóstico", titleEn: "Diagnostics", groupPt: "Sistema", groupEn: "System",
  render: () => `<form id="diag">${card(t("Testar conectividade", "Test connectivity"), `<div class="grid-2">
    ${field(t("Ferramenta", "Diagnostic tool"), sel("tool", "ping", [["ping", "Ping"], ["traceroute", "Traceroute"]]))}
    ${field(t("IP ou domínio", "IP address or domain name"), text("host", "1.1.1.1"))}
    ${field(t("Contagem do ping", "Ping count"), num("count", 4, 'min="1" max="10"'))}
    ${field(t("Tamanho do pacote", "Ping packet size"), num("size", 64, 'min="1" max="1472"'))}
    ${field("TTL", num("ttl", 8, 'min="1" max="20"'))}
  </div><p class="muted">${t("O teste sai por este computador, no lugar do roteador.", "The test runs from this computer, in place of the router.")}</p>`,
  `<button class="btn" type="submit">${t("INICIAR", "START")}</button>`)}
  <pre class="term" id="term">${t("Aguardando.", "Waiting.")}</pre></form>`,
  mount(root, ctx) {
    const form = root.querySelector("#diag");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      root.querySelector("#term").textContent = t("Executando…", "Running…");
      const res = await ctx.act({ action: "diag", tool: d.tool, host: d.host, count: Number(d.count), size: Number(d.size), ttl: Number(d.ttl) });
      root.querySelector("#term").textContent = res.output || "—";
    });
  },
};

const ledPage = {
  titlePt: "Controle de LED", titleEn: "LED Control", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    return `<form id="led">${card(t("Modo noturno", "Night mode"), `<div class="grid-2">
      ${check("ledNight", cfg.system.ledNight, t("Apagar o LED em um horário", "Enable night mode"))}
      ${field(t("Apagar às", "LED off"), `<input type="time" name="ledOff" value="${esc(cfg.system.ledOff)}">`)}
      ${field(t("Acender às", "LED on"), `<input type="time" name="ledOn" value="${esc(cfg.system.ledOn)}">`)}
    </div><p class="muted">${t("Fora desse intervalo o LED volta a indicar a atividade do roteador.", "Outside this period the LED shows router activity again.")}</p>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#led");
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("system", { ...ctx.cfg.system, ledNight: !!d.ledNight, ledOff: d.ledOff, ledOn: d.ledOn });
    });
  },
};

const ecoPage = {
  titlePt: "Modo ECO", titleEn: "ECO Mode", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    const s = cfg.system;
    return `<form id="eco">${card(t("Economia de energia", "Power saving"), `
      ${check("eco", s.eco, t("Ativar modo ECO", "Enable ECO mode"))}
      <div class="grid-2" style="margin-top:12px">
        ${check("ecoSmart", s.ecoSmart, t("ECO inteligente", "Smart ECO"))}
        ${field(t("Modo manual", "Power-saving mode"), sel("ecoMode", s.ecoMode, [
          ["balance", t("Equilíbrio", "Balance")],
          ["efficient", t("Eficiente (desliga 6 GHz)", "Efficient (turns off 6 GHz)")],
          ["standby", t("Espera (só 2.4 GHz, LED apagado)", "Standby (2.4 GHz only, LED off)")],
        ]))}
        ${field(t("Quando", "Effective time"), sel("ecoWhen", s.ecoWhen, [["always", t("Sempre", "Always")], ["schedule", t("Somente no horário", "Only during a time period")]]))}
      </div>
      <p class="muted">${t("Equilíbrio reduz um pouco o sinal. Eficiente economiza mais e desliga 6 GHz. Espera deixa só 2.4 GHz e apaga o LED.", "Balance lowers the signal a little. Efficient saves more and turns 6 GHz off. Standby keeps only 2.4 GHz and turns the LED off.")}</p>
      <div data-sched style="margin-top:12px">${weekGrid(s.ecoSlots, DAYS())}</div>`, saveBtn())}</form>`;
  },
  mount(root, ctx) {
    const form = root.querySelector("#eco");
    const unbind = bindWeek(form);
    const apply = () => { form.querySelector("[data-sched]").hidden = form.querySelector("[name=ecoWhen]").value !== "schedule"; };
    form.querySelector("[name=ecoWhen]").onchange = apply;
    apply();
    form.onsubmit = (e) => guard(form.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(form);
      await ctx.save("system", { ...ctx.cfg.system, eco: !!d.eco, ecoSmart: !!d.ecoSmart, ecoMode: d.ecoMode, ecoWhen: d.ecoWhen, ecoSlots: slotsOf(form) });
    });
    return unbind;
  },
};

const aboutPage = {
  titlePt: "Sobre", titleEn: "About", groupPt: "Sistema", groupEn: "System",
  render(cfg) {
    return `<form id="about">${card(esc(cfg.meta.model), `<div class="kv">
      <span>${t("Versão de hardware", "Hardware version")}</span><b>${esc(cfg.meta.hardware)}</b>
      <span>Firmware</span><b>${esc(cfg.meta.firmware)}</b>
      <span>MAC LAN</span><b>${esc(cfg.meta.mac)}</b>
      <span>MAC WAN</span><b>${esc(cfg.meta.wanMac)}</b>
      <span>${t("Número de série", "Serial number")}</span><b>${esc(cfg.meta.serial)}</b>
      <span>LAN</span><b>${esc(cfg.lan.ip)}</b>
      <span>IPv6</span><b>fe80::b24e:26ff:fea1:5c80</b>
    </div>
    <div style="margin-top:14px">${check("thirdParty", cfg.auth.thirdParty, t("Identificação de clientes por serviço de terceiros", "Client identification via third-party services"))}</div>
    <div>${check("uxProgram", cfg.auth.uxProgram, t("Participar do programa de melhoria", "Join the User Experience Improvement Program"))}</div>
    <p class="muted">${t("O programa envia, no produto real, dados anônimos de uso. Este simulador não envia nada.", "On the real product the program sends anonymous usage data. This simulator sends nothing.")}</p>`, saveBtn())}
    <p class="muted">${t("Interface de demonstração inspirada no gerenciamento web público dos roteadores TP-Link Archer Wi-Fi 7 (manual Archer BE550). Não é firmware TP-Link e não configura o hardware de rede.", "Demonstration interface inspired by the public web management of TP-Link Archer Wi-Fi 7 routers (Archer BE550 user guide). It is not TP-Link firmware and it does not configure network hardware.")}</p></form>`;
  },
  mount(root, ctx) {
    root.querySelector("#about").onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await ctx.save("auth", { ...ctx.cfg.auth, thirdParty: !!d.thirdParty, uxProgram: !!d.uxProgram });
    });
  },
};

const cloudPage = {
  titlePt: "TP-Link ID", titleEn: "TP-Link ID", groupPt: "", groupEn: "",
  render(cfg) {
    if (!cfg.cloud.loggedIn) {
      return `<div class="grid-2">
        <form id="in">${card(t("Entrar", "Log in"), `<div class="grid-2">
          ${field("TP-Link ID", text("email", "", 'type="email"'))}
          ${field(t("Senha", "Password"), pass("password", ""))}
        </div><button class="btn" type="submit">${t("ENTRAR", "LOG IN")}</button>`)}</form>
        <form id="up">${card(t("Criar ID", "Sign up"), `<div class="grid-2">
          ${field("E-mail", text("email", "", 'type="email"'))}
          ${field(t("Senha", "Password"), pass("password", ""))}
        </div><p class="muted">${t("O primeiro ID vira administrador deste roteador. A conta existe só neste simulador.", "The first ID becomes the admin of this router. The account exists only in this simulator.")}</p><button class="btn" type="submit">${t("CADASTRAR", "SIGN UP")}</button>`)}</form>
      </div>`;
    }
    const me = cfg.cloud.users.find((u) => u.email === cfg.cloud.email);
    const rows = cfg.cloud.users.map((u) => `<tr><td>${esc(u.email)}</td><td>${u.role === "admin" ? t("Administrador", "Admin") : t("Usuário", "User")}</td><td>${u.role === "user" && me?.role === "admin" ? `<button class="btn-text danger" data-rm="${esc(u.email)}">${t("Desvincular", "Unbind")}</button>` : ""}</td></tr>`).join("");
    return `${card(t("Conta", "Account"), `<div class="kv"><span>TP-Link ID</span><b>${esc(cfg.cloud.email)}</b><span>${t("Papel", "Role")}</span><b>${me?.role === "admin" ? t("Administrador", "Admin") : t("Usuário", "User")}</b><span>${t("Dispositivo", "Device")}</span><b>${esc(cfg.meta.model)}</b></div>
      <div class="form-actions"><button class="btn-ghost" type="button" data-out>${t("SAIR DO ID", "LOG OUT")}</button>${me?.role === "admin" ? `<button class="btn-danger" type="button" data-unbind>${t("DESVINCULAR ROTEADOR", "UNBIND")}</button>` : ""}</div>`)}
      ${card(t("Contas vinculadas", "Bound accounts"), `${me?.role === "admin" ? `<form id="add" class="inline" style="margin-bottom:10px">${text("email", "", 'type="email" placeholder="email"')}<button class="btn" type="submit">${t("ADICIONAR", "ADD")}</button></form>` : ""}
      <p class="muted">${t("Usuários gerenciam o roteador, mas não restauram o padrão de fábrica nem adicionam outros IDs.", "Users can manage the router, but they cannot factory reset it or add other IDs.")}</p>
      ${table(["TP-Link ID", t("Papel", "Role"), ""], rows)}`)}`;
  },
  mount(root, ctx) {
    bindEyes(root);
    const done = async (path, body) => {
      const cfg = await api.cloud(path, body);
      Object.assign(ctx.cfg, cfg);
      toast(t("Operação bem-sucedida", "Operation succeeded"));
      ctx.refresh();
    };
    const inform = root.querySelector("#in");
    if (inform) inform.onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      const d = readForm(e.target);
      await done("login", d);
    });
    const up = root.querySelector("#up");
    if (up) up.onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      await done("signup", readForm(e.target));
    });
    const out = root.querySelector("[data-out]");
    if (out) out.onclick = () => done("logout", {});
    const unbind = root.querySelector("[data-unbind]");
    if (unbind) unbind.onclick = async () => {
      if (!await confirm(t("Desvincular todos os TP-Link IDs deste roteador?", "Unbind every TP-Link ID from this router?"))) return;
      await done("unbind", {});
    };
    const add = root.querySelector("#add");
    if (add) add.onsubmit = (e) => guard(e.target.querySelector("[type=submit]"), async () => {
      e.preventDefault();
      await done("add-user", readForm(e.target));
    });
    root.querySelectorAll("[data-rm]").forEach((b) => {
      b.onclick = () => done("remove-user", { email: b.dataset.rm });
    });
  },
};

export const pages = {
  time: timePage,
  firmware: firmwarePage,
  backup: backupPage,
  reboot: rebootPage,
  admin: adminPage,
  syslog: logPage,
  diag: diagPage,
  led: ledPage,
  eco: ecoPage,
  about: aboutPage,
  cloud: cloudPage,
};

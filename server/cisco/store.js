const fs = require("fs");
const path = require("path");
const crypto = require("crypto");
const { baseState } = require("./state");
const { clone, fill, hashPassword } = require("../store");
const { operational, recompute } = require("./engine");

const file = path.join(__dirname, "..", "..", "data", "cisco.json");

function createDefaultState() {
  const state = baseState();
  const pw = hashPassword("cisco");
  state.auth.users = [{ username: "cisco", privilege: 15, hash: pw.hash, salt: pw.salt }];
  recompute(state);
  state.startup = operational(state);
  state.unsaved = false;
  return state;
}

function mergePorts(saved, defaults) {
  const byId = Object.fromEntries((saved || []).map((p) => [p.id, p]));
  return defaults.map((base) => {
    const prev = byId[base.id];
    if (!prev) return clone(base);
    return { ...clone(base), ...prev, id: base.id, media: base.media, speedCap: base.speedCap, pd: prev.pd || base.pd };
  });
}

function load() {
  if (!fs.existsSync(file)) {
    const state = createDefaultState();
    save(state);
    return state;
  }
  const state = JSON.parse(fs.readFileSync(file, "utf8"));
  const base = baseState();
  fill(state, base);
  state.ports = mergePorts(state.ports, base.ports);
  if (!state.auth.users?.length || !state.auth.users[0].hash) {
    const pw = hashPassword("cisco");
    state.auth.users = [{ username: "cisco", privilege: 15, hash: pw.hash, salt: pw.salt }];
  }
  if (!Array.isArray(state.logs)) state.logs = [];
  if (!state.runtime?.bootAt) state.runtime = { bootAt: Date.now(), boots: 1 };
  recompute(state);
  if (!state.startup) {
    state.startup = operational(state);
    state.unsaved = false;
  }
  return state;
}

function save(state) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = file + ".tmp";
  fs.writeFileSync(tmp, JSON.stringify(state, null, 2));
  fs.renameSync(tmp, file);
}

module.exports = { load, save, createDefaultState };

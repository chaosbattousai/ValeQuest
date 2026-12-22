import assert from "node:assert/strict";
import { crearNube } from "../juego/nube.mjs";
const almacen = new Map();
const almacenamiento = { getItem: k => almacen.get(k) ?? null, setItem: (k,v) => almacen.set(k,v), removeItem: k => almacen.delete(k) };
let remoto = { xpIds: [], valor: 0 }, revision = 1, perderRespuesta = false, falloLectura = false, resolverLectura;
const solicitar = async (url, opciones) => {
  if (url.includes("/auth/")) return Response.json({ access_token: "a", refresh_token: "r" });
  if (url.includes("/valequest_partidas?")) {
    if (falloLectura) throw new TypeError("sin red");
    if (resolverLectura) await new Promise(resolve => { resolverLectura(resolve); });
    return Response.json([{ perfil_id: "p", datos: remoto, revision }]);
  }
  if (/\/(school_grades|coin_adjustments)\?/u.test(url)) return Response.json([]);
  const carga = JSON.parse(opciones.body);
  if (carga.p_revision !== revision) return Response.json({ code: "40001" }, { status: 409 });
  remoto = carga.p_datos; revision++;
  if (perderRespuesta) { perderRespuesta = false; throw new TypeError("respuesta perdida"); }
  return Response.json(revision);
};
let local, estado;
const args = { entorno: { url: "https://test.invalid", clave: "k" }, almacenamiento, solicitar, preguntas: new Map(), estado: s => { estado = s; } };
const nube = crearNube(args);
await nube.conectar("a", "b", d => { local = d; }, () => local);
local.valor = 1; perderRespuesta = true; nube.marcar(() => local);
await new Promise(r => setTimeout(r, 0));
assert.match(estado, /Sin sincronizar/);
local.valor = 2;
nube.reintentar(() => local);
await new Promise(r => setTimeout(r, 20));
assert.equal(remoto.valor, 2, "Recupera una respuesta perdida y envía los cambios posteriores");
assert.equal(revision, 3);
nube.salir();
await nube.conectar("a", "b", d => { local = d; }, () => local);
falloLectura = true;
await nube.reanudar(d => { local = d; }, () => local);
assert.match(estado, /Sin conexión/);
falloLectura = false;
let liberar;
resolverLectura = resolve => { liberar = resolve; };
const reanudacion = nube.reanudar(d => { local = d; }, () => local);
await new Promise(r => setTimeout(r, 0));
local.valor = 3; nube.marcar(() => local);
resolverLectura = null; liberar();
await reanudacion;
await new Promise(r => setTimeout(r, 20));
assert.equal(remoto.valor, 3, "Una lectura tardía no sobrescribe cambios locales");
assert.equal(local.valor, 3);
nube.salir();
console.log("Recuperación de respuesta perdida y lectura concurrente verificadas.");

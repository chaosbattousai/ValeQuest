import test from "node:test";
import assert from "node:assert/strict";
import { pushMigrations } from "../scripts/push-migrations.mjs";

const ready = { projects: [{ ref: "dev-ref", status: "ACTIVE_HEALTHY" }] };
const listed = remote => ({ migrations: [{ local: "1", remote: "1" }, { local: "2", remote }] });

// Each command takes its next answer: data, or an error; the last one repeats.
function setup(answers) {
  const calls = [];
  const next = { projects: [ready], db: [{}], migration: [listed("2")], ...answers };
  const run = async args => {
    calls.push(args.join(" "));
    const queue = next[args[0]], answer = queue.length > 1 ? queue.shift() : queue[0];
    if (answer instanceof Error) throw answer;
    return answer;
  };
  return { calls, push: () => pushMigrations({ run, project: "dev-ref", pause: async () => {} }) };
}

test("pushes to the project it was given and confirms every version", async () => {
  const { calls, push } = setup();
  assert.equal(await push(), "2");
  assert.deepEqual(calls, ["projects list", "db push --remote=dev-ref --yes", "migration list --remote=dev-ref"]);
});

test("does not push to a project that is not awake or not found", async () => {
  for (const projects of [[{ ref: "dev-ref", status: "COMING_UP" }], []]) {
    const { calls, push } = setup({ projects: [{ projects }] });
    await assert.rejects(push, /no está activo/);
    assert.deepEqual(calls, ["projects list"]);
  }
});

test("tries again only when the network fails", async () => {
  const network = new Error("DbConfigIpv6Error: IPv6 is not supported");
  const { calls, push } = setup({ db: [network, network, {}] });
  await push();
  assert.equal(calls.filter(call => call.startsWith("db push")).length, 3);

  const never = setup({ db: [network] });
  await assert.rejects(never.push, /DbConfigIpv6Error/);
  assert.equal(never.calls.length, 6);

  const wrong = setup({ db: [new Error("syntax error")] });
  await assert.rejects(wrong.push, /syntax error/);
  assert.equal(wrong.calls.length, 2);
});

test("fails when a version is missing on either side, or the list is empty", async () => {
  await assert.rejects(setup({ migration: [listed("")] }).push, /sin aplicar: 2/i);
  await assert.rejects(setup({ migration: [{ migrations: [{ local: "", remote: "9" }] }] }).push, /9/);
  await assert.rejects(setup({ migration: [{ migrations: [] }] }).push, /vacía/);
});

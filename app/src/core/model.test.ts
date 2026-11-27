import { test } from "node:test";
import assert from "node:assert/strict";
import { ack, emptyState, enqueue, itemsOfList, mergeRemote, newId, openCount, sortedItems, recentCards, touchRecent, visibleCards, visibleLists, type State } from "./model.ts";

test("newId: 15 tekens a-z0-9", () => {
  for (let i = 0; i < 50; i++) assert.match(newId(), /^[a-z0-9]{15}$/);
});

test("create zet record lokaal en in outbox", () => {
  const s = enqueue(emptyState(), { collection: "items", recordId: "i1", op: "create", data: { list: "l1", name: "Melk" } }, "m1");
  assert.equal(s.items.i1.name, "Melk");
  assert.equal(s.outbox.length, 1);
});

test("opeenvolgende updates op hetzelfde record worden samengevoegd", () => {
  let s = enqueue(emptyState(), { collection: "items", recordId: "i1", op: "create", data: { name: "Melk", checked: false } }, "m1");
  s = enqueue(s, { collection: "items", recordId: "i1", op: "update", data: { checked: true } }, "m2");
  s = enqueue(s, { collection: "items", recordId: "i1", op: "update", data: { checked: false, qty: "2" } }, "m3");
  assert.equal(s.outbox.length, 1);
  assert.equal(s.outbox[0].op, "create");
  assert.deepEqual(s.outbox[0].data, { name: "Melk", checked: false, qty: "2" });
});

test("update wordt NIET samengevoegd in een mutatie die al onderweg is", () => {
  let s = enqueue(emptyState(), { collection: "items", recordId: "i1", op: "create", data: { name: "Melk" } }, "m1");
  s = { ...s, outbox: s.outbox.map((o) => ({ ...o, sending: true })) };
  s = enqueue(s, { collection: "items", recordId: "i1", op: "update", data: { checked: true } }, "m2");
  assert.equal(s.outbox.length, 2);
  assert.deepEqual(s.outbox[1].data, { checked: true });
});

test("ack verwijdert uit outbox", () => {
  let s = enqueue(emptyState(), { collection: "lists", recordId: "l1", op: "create", data: { name: "A" } }, "m1");
  s = ack(s, "m1");
  assert.equal(s.outbox.length, 0);
});

test("mergeRemote: lokale nog-niet-verzonden wijziging blijft bovenop serverdata", () => {
  let s = enqueue(emptyState(), { collection: "items", recordId: "i1", op: "create", data: { name: "Melk", checked: false } }, "m1");
  s = enqueue(s, { collection: "items", recordId: "i1", op: "update", data: { checked: true } }, "m2");
  s = mergeRemote(s, "items", { id: "i1", name: "Melk (server)", checked: false, updated: "2026-01-01 10:00:00.000Z" });
  assert.equal(s.items.i1.checked, true);
  assert.equal(s.items.i1.name, "Melk");
  assert.equal(s.cursors.items, "2026-01-01 10:00:00.000Z");
});

test("mergeRemote zonder pending: server wint; lastSync wordt het maximum", () => {
  let s = emptyState();
  s = mergeRemote(s, "items", { id: "i1", name: "A", updated: "2026-01-01 10:00:02.000Z" });
  s = mergeRemote(s, "items", { id: "i2", name: "B", updated: "2026-01-01 10:00:01.000Z" });
  assert.equal(s.cursors.items, "2026-01-01 10:00:02.000Z");
  s = mergeRemote(s, "items", { id: "i1", name: "A2", updated: "2026-01-01 10:00:03.000Z" });
  assert.equal(s.items.i1.name, "A2");
  assert.equal(s.cursors.items, "2026-01-01 10:00:03.000Z");
});

test("tombstones (deleted) zijn onzichtbaar en tellen niet mee", () => {
  let s = emptyState();
  s = mergeRemote(s, "lists", { id: "l1", name: "Colruyt", updated: "2026-01-01 10:00:00.000Z" });
  s = mergeRemote(s, "lists", { id: "l2", name: "Oud", deleted: true, updated: "2026-01-01 10:00:00.000Z" });
  s = mergeRemote(s, "items", { id: "i1", list: "l1", name: "Melk" });
  s = mergeRemote(s, "items", { id: "i2", list: "l1", name: "Brood", checked: true });
  s = mergeRemote(s, "items", { id: "i3", list: "l1", name: "Weg", deleted: true });
  assert.deepEqual(visibleLists(s).map((l) => l.id), ["l1"]);
  assert.equal(itemsOfList(s, "l1").length, 2);
  assert.equal(openCount(s, "l1"), 1);
  const { open, done } = sortedItems(s, "l1");
  assert.deepEqual(open.map((i) => i.id), ["i1"]);
  assert.deepEqual(done.map((i) => i.id), ["i2"]);
});

test("update van onbekend record maakt geen spookrecord", () => {
  const s = enqueue(emptyState(), { collection: "items", recordId: "nope", op: "update", data: { checked: true } }, "m1");
  assert.equal(s.items.nope, undefined);
});

test("kaarten: lokaal aanmaken, tombstone verbergt, oude opgeslagen staat zonder 'cards' crasht niet", () => {
  let s = enqueue(emptyState(), { collection: "cards", recordId: "k1", op: "create", data: { name: "Colruyt", number: "123", format: "ean13" } }, "m1");
  s = enqueue(s, { collection: "cards", recordId: "k2", op: "create", data: { name: "Albert Heijn", number: "9", format: "qr" } }, "m2");
  assert.deepEqual(visibleCards(s).map((c) => c.id), ["k2", "k1"]);
  s = enqueue(s, { collection: "cards", recordId: "k1", op: "update", data: { deleted: true } }, "m3");
  assert.deepEqual(visibleCards(s).map((c) => c.id), ["k2"]);
  const oud = { lists: {}, items: {}, outbox: [] } as unknown as State;
  assert.deepEqual(visibleCards(oud), []);
});

test("per-collectie cursor: items en lijsten beïnvloeden elkaar niet", () => {
  let s = emptyState();
  s = mergeRemote(s, "items", { id: "i1", name: "A", updated: "2026-01-01 10:00:09.000Z" });
  s = mergeRemote(s, "lists", { id: "l1", name: "L", updated: "2026-01-01 10:00:01.000Z" });
  assert.equal(s.cursors.items, "2026-01-01 10:00:09.000Z");
  assert.equal(s.cursors.lists, "2026-01-01 10:00:01.000Z");
});

test("laatst gebruikt: nieuwste eerst, geen dubbels, verwijderde kaarten verdwijnen", () => {
  let s = emptyState();
  for (const id of ["a", "b", "c"]) s = mergeRemote(s, "cards", { id, name: id.toUpperCase() });
  s = touchRecent(s, "a"); s = touchRecent(s, "b"); s = touchRecent(s, "a"); s = touchRecent(s, "c");
  assert.deepEqual(s.recent, ["c", "a", "b"]);
  assert.deepEqual(recentCards(s, 2).map((c) => c.id), ["c", "a"]);
  s = mergeRemote(s, "cards", { id: "c", name: "C", deleted: true });
  assert.deepEqual(recentCards(s).map((c) => c.id), ["a", "b"]);
  assert.equal(touchRecent(s, "x", 3).recent.length, 3);
});

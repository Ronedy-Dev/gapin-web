import { test } from "vitest";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { encrypt, decrypt, fingerprint, type KeyRing } from "./crypto";

const ring: KeyRing = { current: 1, keys: { 1: randomBytes(32) } };
const msg = Buffer.from("+24100000001");

test("aller-retour", () =>
  assert.deepEqual(decrypt(ring, "seller:a:whatsapp", encrypt(ring, "seller:a:whatsapp", msg)), msg));
test("deux chiffrements diffèrent", () => assert.notDeepEqual(encrypt(ring, "c", msg), encrypt(ring, "c", msg)));
test("copie sur une autre ligne refusée", () =>
  assert.throws(() => decrypt(ring, "seller:b:whatsapp", encrypt(ring, "seller:a:whatsapp", msg))));
test("donnée modifiée refusée", () => {
  const b = encrypt(ring, "c", msg);
  b[b.length - 1] ^= 1;
  assert.throws(() => decrypt(ring, "c", b));
});
test("rotation : l'ancienne clé lit encore", () => {
  const old = encrypt(ring, "c", msg);
  assert.deepEqual(decrypt({ current: 2, keys: { ...ring.keys, 2: randomBytes(32) } }, "c", old), msg);
});
test("empreinte : aucun signe ajouté ne contourne la liste noire", () => {
  const k = randomBytes(32);
  for (const same of ["ga 12-34", "GA/1234", "GA.12_34", "ＧＡ1234", "GA'1234\u200b"])
    assert.deepEqual(fingerprint(k, "id_number", same), fingerprint(k, "id_number", "GA1234"), same);
  assert.notDeepEqual(fingerprint(k, "id_number", "1234"), fingerprint(k, "phone", "1234"));
  assert.notDeepEqual(fingerprint(k, "id_number", "GA1235"), fingerprint(k, "id_number", "GA1234"));
});

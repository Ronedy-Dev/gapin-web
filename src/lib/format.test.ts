import { expect, test } from "vitest";
import { initials, price, rating } from "./format";

const plain = (s: string) => s.replace(/\s/g, " ");

test("prix en francs CFA, sans décimales", () => {
  expect(plain(price(25000, "XAF"))).toBe("25 000 FCFA");
  expect(plain(price(9500, "XOF"))).toBe("9 500 FCFA");
});
test("note avec une virgule", () => expect(rating(4.5)).toBe("4,5"));
test("initiales de la boutique", () => {
  expect(initials("Baskets Akanda Style")).toBe("BA");
  expect(initials("Élégance Akébé")).toBe("ÉA");
});

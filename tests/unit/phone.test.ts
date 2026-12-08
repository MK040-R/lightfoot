import { describe, expect, it } from "vitest";
import { memberLoginEmail, normalizeIndianPhone } from "@/lib/auth/phone";

describe("normalizeIndianPhone", () => {
  it.each([
    ["98220 41187", "+919822041187"],
    ["+91 98220-41187", "+919822041187"],
    ["09822041187", "+919822041187"],
    ["0091 9822041187", "+919822041187"],
    ["919822041187", "+919822041187"],
  ])("%s → %s", (input, out) => expect(normalizeIndianPhone(input)).toBe(out));

  it.each(["12345", "5822041187", "+1 415 555 0100", "", "98220411870"])("rejects %s", (input) =>
    expect(normalizeIndianPhone(input)).toBeNull(),
  );
});

describe("memberLoginEmail", () => {
  it("maps a phone to a fixed login address", () => {
    expect(memberLoginEmail("+919822041187", "members.example.com")).toBe("919822041187@members.example.com");
  });
});

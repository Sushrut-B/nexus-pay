import { describe, expect, it } from "vitest";
import {
  NEWSLETTER_STATUS_MESSAGE,
  validateNewsletterEmail,
  type NewsletterStatus,
} from "@/lib/landing/previewHelpers";

describe("Release 3 newsletter validation (client-side preview)", () => {
  const cases: Array<[string, NewsletterStatus]> = [
    ["", "required"],
    ["   ", "required"],
    ["not-an-email", "invalid"],
    ["missing@tld", "invalid"],
    ["@example.com", "invalid"],
    ["user@.com", "invalid"],
    ["user@example", "invalid"],
    ["user@example.com", "success"],
    ["First.Last@sub.example.co.uk", "success"],
    ["user+tag@example.com", "success"],
  ];

  it.each(cases)("validates %p as %s", (input, expected) => {
    expect(validateNewsletterEmail(input)).toBe(expected);
  });

  it("exposes status messages for every status", () => {
    expect(NEWSLETTER_STATUS_MESSAGE.required).toBe("Required field");
    expect(NEWSLETTER_STATUS_MESSAGE.invalid).toBe("Invalid email");
    expect(NEWSLETTER_STATUS_MESSAGE.success).toBe(
      "Subscribed in preview mode",
    );
    expect(NEWSLETTER_STATUS_MESSAGE.idle).toBe("");
  });
});

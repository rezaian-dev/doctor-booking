// 📁 tests/unit/public-user.spec.ts
// 🔐 Guards that profile responses never expose the password hash.
import { test, expect } from "@playwright/test";
import { toPublicUser } from "@/lib/auth/public-user";

function fakeDoc(fields: Record<string, unknown>) {
  return { toObject: () => ({ ...fields }) };
}

test.describe("toPublicUser", () => {
  test("removes the password hash from the serialized user", () => {
    const out = toPublicUser(
      fakeDoc({ _id: "u1", firstName: "علی", phone: "09123456789", password: "$2a$12$hash" }),
    );
    expect(out).not.toHaveProperty("password");
    expect(out.firstName).toBe("علی");
    expect(out._id).toBe("u1");
  });

  test("leaves documents without a password untouched", () => {
    const out = toPublicUser(fakeDoc({ _id: "u2", city: "تهران" }));
    expect(out).toEqual({ _id: "u2", city: "تهران" });
  });
});

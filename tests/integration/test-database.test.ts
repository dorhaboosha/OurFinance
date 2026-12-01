import { describe, expect, it } from "vitest";
import { assertTestDatabase, databaseNameFromUrl } from "./test-database";

describe("the test database guard", () => {
  it("allows only ourfinance_test", () => {
    expect(() => assertTestDatabase("ourfinance_test")).not.toThrow();
    for (const name of ["ourfinance", "neondb", "postgres", ""]) {
      expect(() => assertTestDatabase(name)).toThrow(/Refusing to use database/);
    }
  });

  it("reads the database name from a connection string", () => {
    expect(
      databaseNameFromUrl("postgresql://postgres:postgres@localhost:5438/ourfinance_test"),
    ).toBe("ourfinance_test");
    expect(
      databaseNameFromUrl("postgresql://user:pw@ep-x-pooler.neon.tech/neondb?sslmode=require"),
    ).toBe("neondb");
  });
});

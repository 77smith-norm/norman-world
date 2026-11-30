import { describe, expect, it } from "vitest";
import { childEnv } from "./openclaw";

describe("childEnv", () => {
  it("drops test-runner variables that silence the OpenClaw CLI", () => {
    const env = childEnv({ PATH: "/bin", HOME: "/h", VITEST: "true", VITEST_WORKER_ID: "1", NODE_ENV: "test", TEST: "true" });
    expect(env).toEqual({ PATH: "/bin", HOME: "/h" });
    expect(childEnv({ NODE_ENV: "production" })).toEqual({ NODE_ENV: "production" });
  });
});

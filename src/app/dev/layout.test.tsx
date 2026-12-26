import { afterEach, describe, expect, it, vi } from "vitest";
import DevLayout from "./layout";

afterEach(() => {
  vi.unstubAllEnvs();
});

/** What Next's notFound() throws; see node_modules/next/dist/docs/app/api-reference/functions/not-found.md. */
const NOT_FOUND = "NEXT_HTTP_ERROR_FALLBACK;404";

/** Renders the layout that wraps every page under /dev/ and returns what it threw, if anything. */
function render(): { shown: unknown; thrown: unknown } {
  try {
    return { shown: DevLayout({ children: "a review page" }), thrown: undefined };
  } catch (error) {
    return { shown: undefined, thrown: error };
  }
}

describe("the pages under /dev/", () => {
  it("show on the development server", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(render()).toEqual({ shown: "a review page", thrown: undefined });
  });

  it("answer 'page not found' in the build that ships", () => {
    vi.stubEnv("NODE_ENV", "production");
    const { shown, thrown } = render();
    expect(shown).toBeUndefined();
    expect((thrown as { digest?: string }).digest).toBe(NOT_FOUND);
  });

  it("answer 'page not found' anywhere else that is not the development server", () => {
    vi.stubEnv("NODE_ENV", "test");
    expect((render().thrown as { digest?: string }).digest).toBe(NOT_FOUND);
  });
});

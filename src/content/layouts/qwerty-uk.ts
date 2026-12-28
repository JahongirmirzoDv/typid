import type { Layout } from "../types";
import { qwerty } from "./qwerty";

/**
 * QWERTY as Windows, Linux and ChromeOS type it on a keyboard sold in the
 * United Kingdom. Next to the US one, `"` and `@` change places, the pound sign
 * takes the place of `#`, `# ~` have the key left of Enter and `\ |` the extra
 * key beside the left Shift.
 *
 * An Apple keyboard sold in the UK is not this one: it has `"` and `@` where
 * the US one has them.
 */
export const qwertyUk: Layout = {
  id: "qwerty-uk",
  name: "QWERTY (UK)",
  shape: "iso",
  chars: {
    ...qwerty.chars,
    Backquote: ["`", "¬"],
    Digit2: ["2", '"'],
    Digit3: ["3", "£"],
    Quote: ["'", "@"],
    Backslash: ["#", "~"],
    IntlBackslash: ["\\", "|"],
  },
};

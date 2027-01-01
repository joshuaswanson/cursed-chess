import type { Plugin } from "postcss";

/**
 * Keeps every :hover style to devices with a cursor. A touch screen leaves the
 * last thing tapped hovered, so it would stay lifted or lit after the finger has gone.
 */
export const hoverOnlyWithACursor = (): Plugin => ({
  postcssPlugin: "hover-only-with-a-cursor",
  Once(root, { AtRule }) {
    root.walkRules(/:hover/, (rule) => {
      const hovers = rule.selectors.filter((s) => s.includes(":hover"));
      const others = rule.selectors.filter((s) => !s.includes(":hover"));
      const media = new AtRule({ name: "media", params: "(hover: hover)" });
      const hoverRule = rule.clone({ selectors: hovers });
      rule.before(media);
      if (others.length > 0) rule.selectors = others;
      else rule.remove();
      media.append(hoverRule);
    });
  },
});

/**
 * Types for `virtual:daichi`. Add `"types": ["@daichi/runtime/client"]` to the game's tsconfig
 * (or `/// <reference types="@daichi/runtime/client" />`).
 */
declare module "virtual:daichi" {
  const content: import("./core/content").Content;
  export default content;
}

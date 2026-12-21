/** The link's view of `.daichi/project.json`, from `daichiLink()` (`src/vite/link.ts`). */
declare module "virtual:daichi-link" {
  const info: { assets: { images: string; audio: string; models: string } };
  export default info;
}

// Aimed taps (plan `study-play`): finds a thing described in words on an Android phone's screen
// with Midscene and the model from Settings · Agent › Player, and prints its centre in the
// screen's pixels as one JSON line ({"x":540,"y":1200}); anything else printed is why not.
// Daichi's daemon writes it next to Midscene and runs it with node there; the tap itself is
// `daichi device tap`'s.
// Usage: node aim.mjs --serial=<adb serial> "the gold chest at the bottom right"
import { AndroidAgent, AndroidDevice } from "@midscene/android";

const serial = process.argv.find((a) => a.startsWith("--serial="))?.slice(9);
const what = process.argv
  .slice(2)
  .filter((a) => !a.startsWith("--serial="))
  .join(" ");
try {
  const device = new AndroidDevice(serial);
  await device.connect();
  const agent = new AndroidAgent(device, { generateReport: false });
  const found = await agent.aiLocate(what);
  const [x, y] = found.center;
  process.stdout.write(`${JSON.stringify({ x: Math.round(x), y: Math.round(y) })}\n`);
} catch (e) {
  process.stdout.write(
    `${String(e?.message ?? e)
      .replace(/\s+/g, " ")
      .slice(0, 300)}\n`,
  );
}
process.exit(0);

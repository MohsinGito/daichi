// Generated from kit/src/index.ts by `npm run gen:bundles`. Do not edit.
import { actionFiles, contentFiles, imported, loaderFolders, rigFiles, scenarioFiles } from "./files";
// runtime/src/content/json.ts
function obj(v) {
	return v !== null && typeof v === "object" && !Array.isArray(v) ? v : void 0;
}
function num(v) {
	return typeof v === "number" && Number.isFinite(v) ? v : void 0;
}
function str(v) {
	return typeof v === "string" ? v : void 0;
}
// runtime/src/content/content.ts
/**
* The content format this reads (doc 25 C4): a file at another version is not used.
*/
var CONTENT_VERSION = 1;
/** Why a content file can't be used at this version, if it can't (missing `version` is 1). */
function versionProblem(rel, json) {
	const v = obj(json)?.version;
	if (v === void 0) return void 0;
	if (v === CONTENT_VERSION) return void 0;
	return typeof v === "number" && v > CONTENT_VERSION ? `${rel} is content v${v}, newer than this game reads (v${CONTENT_VERSION}): update its content loader` : `${rel} is content v${String(v)}; it needs v${CONTENT_VERSION}`;
}
var DEFAULT_DESIGN = {
	width: 720,
	height: 1280,
	match: .5
};
/** Folders content files are never read from. */
var NOT_CONTENT = /\/(?:node_modules|dist|public|docs|\.daichi)\//;
/** Known by their name and the folder they are in, wherever the game keeps that folder. */
var PART_FILE = /\/(?:audio\/(?:events|buses)|catalog\/monetization|economy\/(?:currencies|sources|sinks|unlocks|tuning))\.json$|\/economy\/(?:curves\/)?[^/]+\.csv$/;
/** Items with a file of their own, by the word before `.json` in its name. */
var SUFFIX = {
	screen: "layout",
	actor: "actor",
	scene: "scene",
	feel: "feel",
	tuning: "config"
};
/**
* What the file named `rel` is: by its name, or by the folder it is in, wherever the game keeps
* it. The id is the file name. Mirrors `classify` in `crates/project/src/content.rs`.
*/
function classify(rel) {
	if (NOT_CONTENT.test(rel)) return void 0;
	const name = rel.slice(rel.lastIndexOf("/") + 1);
	if (name === "theme.json") return { kind: "theme" };
	const kit = rel.lastIndexOf("/kit/");
	const part = kit < 0 ? void 0 : kitSlot(rel.slice(kit + 1));
	if (part) return part;
	if (rel.endsWith("/feel/profile.json")) return { kind: "feel-profile" };
	if (PART_FILE.test(rel)) return { kind: "part" };
	const item = /^(.+)\.(screen|actor|scene|feel|tuning)\.json$/.exec(name);
	return item?.[1] ? {
		kind: SUFFIX[item[2]],
		id: item[1]
	} : void 0;
}
/** A file of a kit folder (`kit/colors.json`, `kit/slices/buttons/primary.slice.json`). */
function kitSlot(rel) {
	const part = /^kit\/(colors|texts|fonts|sizes)\.json$/.exec(rel)?.[1];
	if (part) return { kind: `kit-${part}` };
	const slice = /^kit\/slices\/(?:.+\/)?([^/]+)\.slice\.json$/.exec(rel)?.[1];
	return slice ? {
		kind: "slice",
		id: slice
	} : void 0;
}
/** The file an item is in; what it would be called when the game has none. */
function fileOf(content, kind, id) {
	const word = kind === "layout" ? "screen" : kind;
	return content.paths[`${kind}:${id}`] ?? `${id}.${word}.json`;
}
function tableOf(content, kind) {
	return {
		slice: content.kit.slices,
		layout: content.layouts,
		actor: content.actors,
		scene: content.scenes,
		feel: content.feel,
		config: content.configs
	}[kind];
}
/**
* Puts one file's JSON (a CSV's text) into the bundle, or removes it when `json` is undefined.
* Returns the slot so callers can refresh what depends on it.
*/
function applyFile(content, rel, json) {
	const slot = classify(rel);
	if (!slot) return void 0;
	const problem = versionProblem(rel, json);
	if (problem) {
		console.warn(`[content] ${problem}`);
		return;
	}
	if (json === void 0) delete content.files[rel];
	else content.files[rel] = json;
	const o = obj(json);
	if ("id" in slot) {
		const table = tableOf(content, slot.kind);
		const item = `${slot.kind}:${slot.id}`;
		if (o) {
			table[slot.id] = {
				...o,
				id: slot.id
			};
			content.paths[item] = rel;
		} else {
			delete table[slot.id];
			delete content.paths[item];
		}
		if (slot.kind === "slice") rebuildKit(content);
	} else if (slot.kind === "feel-profile") content.feelProfile = o ?? {};
	else if (slot.kind === "theme") {
		content.kit.theme = o;
		content.design = designOf(o, DEFAULT_DESIGN);
		rebuildKit(content);
	} else if (slot.kind !== "part") {
		content.kit[slot.kind.slice(4)] = o;
		rebuildKit(content);
	}
	return slot;
}
/** The size screens are laid out for (`design` in a kit file). */
function designOf(file, fallback) {
	const d = obj(file?.design);
	return {
		width: num(d?.width) ?? fallback.width,
		height: num(d?.height) ?? fallback.height,
		match: num(d?.match) ?? fallback.match
	};
}
function records(v) {
	const out = {};
	for (const [k, item] of Object.entries(obj(v) ?? {})) {
		const o = obj(item);
		if (o && !k.startsWith("$")) out[k] = o;
	}
	return out;
}
/** Makes `tokens` and `slices` from the kit's files. */
function rebuildKit(content) {
	const k = content.kit;
	const t = { ...k.theme ?? {} };
	if (k.colors) t.color = {
		...obj(t.color),
		...k.colors
	};
	if (k.texts) t.text = {
		...obj(t.text),
		...k.texts
	};
	if (k.fonts) {
		const fonts = { ...obj(t.font) };
		for (const [name, v] of Object.entries(k.fonts)) {
			const family = typeof v === "string" ? v : str(obj(v)?.family);
			if (family) fonts[name] = family;
		}
		t.font = fonts;
	}
	if (k.sizes) Object.assign(t, k.sizes);
	content.tokens = t;
	content.slices = {
		...records(k.theme?.slices),
		...k.slices
	};
	content.design = designOf(k.sizes, content.design);
}
/** Builds a bundle from `{ "/src/ui/shop.screen.json": json, … }`. */
function contentFromFiles(files, served = "/") {
	const content = {
		design: DEFAULT_DESIGN,
		served,
		tokens: {},
		slices: {},
		kit: { slices: {} },
		layouts: {},
		actors: {},
		scenes: {},
		feel: {},
		feelProfile: {},
		configs: {},
		files: {},
		paths: {}
	};
	for (const [rel, json] of Object.entries(files)) applyFile(content, rel, json);
	return content;
}
// runtime/src/content/dev.ts
/**
* Dev only, on `window`: `{ file, json }` replaces a content file (`json: null` removes it; a CSV
* is its text).
*/
var FILE_EVENT = "content:file";
/**
* Dev only, on `window`: `{ kind, id, file?, object }` for each thing built from a content file,
* and again each time a screen is laid out.
*/
var BUILT_EVENT = "content:built";
// runtime/src/parts/retention/strip.ts
/**
* The last 30 seconds before a player left without getting further: small pictures of the game,
* what they pressed and what they marked. Part of recording a player (`playtest.ts`).
*/
/** How far back a strip reaches. */
var STRIP_MS = 3e4;
/** Downscales a canvas into a small JPEG; undefined when the canvas can't be read. */
function smallCopy(canvas) {
	if (!canvas.width || !canvas.height) return void 0;
	try {
		const scale = Math.min(1, 160 / canvas.width);
		const out = document.createElement("canvas");
		out.width = Math.max(1, Math.round(canvas.width * scale));
		out.height = Math.max(1, Math.round(canvas.height * scale));
		const ctx = out.getContext("2d");
		if (!ctx) return void 0;
		ctx.drawImage(canvas, 0, 0, out.width, out.height);
		return out.toDataURL("image/jpeg", .5);
	} catch {
		return;
	}
}
var StripRecorder = class {
	now;
	copy;
	frames = [];
	inputs = [];
	marks = [];
	at;
	constructor(now = Date.now, copy = smallCopy) {
		this.now = now;
		this.copy = copy;
	}
	/** Keeps a small picture of the game (call it every `STRIP_FRAME_MS`). */
	frame(canvas) {
		const t = this.now();
		const data = canvas ? this.copy(canvas) : void 0;
		if (data) this.frames.push({
			t,
			data
		});
		this.trim(t);
	}
	input(input) {
		const t = this.now();
		this.inputs.push({
			...input,
			t
		});
		this.trim(t);
	}
	mark(type, id, outcome) {
		const t = this.now();
		this.marks.push({
			t,
			type,
			id,
			...outcome ? { outcome } : {}
		});
		this.at = `${type}:${id}`;
		this.trim(t);
	}
	/**
	* The strip when the session ends now, or undefined when the player moved on in its window (a
	* step reached or a level done) or there is nothing in it.
	*/
	take(session, playMs) {
		const t = this.now();
		this.trim(t);
		if (this.marks.some((m) => m.type === "step" || m.type === "level" && m.outcome === "done") || this.frames.length === 0 && this.inputs.length === 0) return void 0;
		return {
			session,
			t,
			playMs,
			...this.at ? { at: this.at } : {},
			frames: this.frames.slice(),
			inputs: this.inputs.slice(),
			marks: this.marks.slice()
		};
	}
	trim(t) {
		const since = t - STRIP_MS;
		const drop = (list) => {
			let i = 0;
			while (i < list.length && list[i].t < since) i++;
			if (i > 0) list.splice(0, i);
		};
		drop(this.frames);
		drop(this.inputs);
		drop(this.marks);
	}
};
// runtime/src/parts/retention/playtest.ts
/** Keeps play time current while nothing is marked. */
var TICK_MS = 15e3;
/** Events are sent at most this often. */
var FLUSH_MS = 1e3;
/** A frame that took longer than this is noted. */
var LONG_FRAME_MS = 200;
/** Records the player on this page until the returned function is called. */
function recordPlayer(retention, send) {
	const strip = new StripRecorder();
	let player = retention.playerId;
	let pending = [];
	let timer;
	const flush = (leaving = false) => {
		clearTimeout(timer);
		timer = void 0;
		if (pending.length > 0) send({
			player,
			events: pending
		}, leaving);
		pending = [];
	};
	const offEvents = retention.onEvents((who, events) => {
		if (who !== player) flush();
		player = who;
		pending.push(...events);
		for (const e of events) if (e.id) strip.mark(e.type, e.id, e.outcome);
		timer ??= setTimeout(flush, FLUSH_MS);
	});
	const page = new AbortController();
	const { signal } = page;
	const visibility = () => {
		const hidden = document.visibilityState === "hidden";
		retention.setHidden(hidden);
		if (!hidden) return;
		retention.note({ type: "play" });
		flush(true);
		const last = strip.take(retention.session, retention.playMs());
		if (last) send({
			player,
			strip: last
		}, true);
	};
	document.addEventListener("visibilitychange", visibility, { signal });
	window.addEventListener("error", (e) => retention.note({
		type: "error",
		message: e.message.slice(0, 300)
	}), { signal });
	const where = (e) => ({
		x: Math.round(e.clientX / Math.max(1, innerWidth) * 1e3) / 1e3,
		y: Math.round(e.clientY / Math.max(1, innerHeight) * 1e3) / 1e3
	});
	const early = {
		signal,
		capture: true
	};
	window.addEventListener("pointerdown", (e) => strip.input({
		kind: "down",
		...where(e)
	}), early);
	window.addEventListener("pointerup", (e) => strip.input({
		kind: "up",
		...where(e)
	}), early);
	window.addEventListener("keydown", (e) => {
		const el = e.target;
		if (el?.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? "")) return;
		if (!e.repeat) strip.input({
			kind: "key",
			key: e.key
		});
	}, early);
	retention.setHidden(document.visibilityState === "hidden");
	retention.note({ type: "play" });
	const tick = setInterval(() => retention.note({ type: "play" }), TICK_MS);
	let asked = 0;
	const pictures = setInterval(() => {
		asked ||= requestAnimationFrame(() => {
			asked = 0;
			strip.frame(document.querySelector("canvas"));
		});
	}, 500);
	let last = performance.now();
	let frame = requestAnimationFrame(function watch(now) {
		const ms = Math.round(now - last);
		if (ms >= LONG_FRAME_MS && document.visibilityState === "visible") retention.note({
			type: "long-frame",
			ms
		});
		last = now;
		frame = requestAnimationFrame(watch);
	});
	return () => {
		flush();
		offEvents();
		page.abort();
		clearInterval(tick);
		clearInterval(pictures);
		cancelAnimationFrame(asked);
		cancelAnimationFrame(frame);
	};
}
// kit/src/clock.ts
/** One frame of a game, in ms. */
var FRAME_MS = 1e3 / 60;
/** What browsers make of a shorter interval, and of a shorter timer set by a timer set by a timer… */
var SHORTEST_MS = 4;
/** Frames of 16.67 ms don't add up to a round number: a timer this close (ms) to one is due in it. */
var ROUNDING_MS = .001;
/** How many timers deep that begins. */
var DEEP = 5;
function installClock() {
	const page = globalThis;
	const real = {
		requestAnimationFrame: page.requestAnimationFrame.bind(page),
		cancelAnimationFrame: page.cancelAnimationFrame.bind(page),
		setTimeout: page.setTimeout.bind(page),
		clearTimeout: page.clearTimeout.bind(page),
		setInterval: page.setInterval.bind(page),
		clearInterval: page.clearInterval.bind(page),
		now: performance.now.bind(performance)
	};
	let held = false;
	let speed = 1;
	let since = real.now();
	let base = since;
	/** The game's time at a moment of the page's. */
	const at = (time) => held ? base : base + Math.max(0, time - since) * speed;
	/** Set while several frames of the game run in one of the page's: each has its own time. */
	let within;
	const now = () => within ?? at(real.now());
	/** From here on time runs another way. */
	const change = (make) => {
		base = now();
		since = real.now();
		make();
	};
	/** An error in the game's code: said as the page would say it, and the rest goes on. */
	const guarded = (run) => {
		try {
			run();
		} catch (error) {
			reportError(error);
		}
	};
	performance.now = now;
	const RealDate = Date;
	const today = RealDate.now() - since;
	const dateNow = () => Math.floor(today + now());
	const GameDate = function(...args) {
		if (!new.target) return new RealDate(dateNow()).toString();
		return Reflect.construct(RealDate, args.length > 0 ? args : [dateNow()], new.target);
	};
	Object.setPrototypeOf(GameDate, RealDate);
	Object.defineProperty(GameDate, "prototype", { value: RealDate.prototype });
	RealDate.prototype.constructor = GameDate;
	GameDate.now = dateNow;
	page.Date = GameDate;
	const stamp = Object.getOwnPropertyDescriptor(Event.prototype, "timeStamp")?.get;
	if (stamp) Object.defineProperty(Event.prototype, "timeStamp", {
		configurable: true,
		enumerable: true,
		get() {
			return at(stamp.call(this));
		}
	});
	const timers = /* @__PURE__ */ new Map();
	let ids = 1e9;
	/** Of the timer that runs now. */
	let depth = 0;
	const wait = (id, timer) => {
		if (held) return;
		const ms = Math.ceil(Math.max(0, timer.due - now()) / speed);
		timer.waits = real.setTimeout(() => fire(id), ms);
	};
	const fire = (id) => {
		const timer = timers.get(id);
		if (!timer) return;
		if (timer.every === void 0) timers.delete(id);
		else {
			timer.due = Math.max(timer.due + timer.every, now());
			wait(id, timer);
		}
		({depth} = timer);
		guarded(timer.run);
		depth = 0;
	};
	const inOrder = () => [...timers].sort(([a, x], [b, y]) => x.due - y.due || a - b);
	const waitAgain = () => {
		for (const [id, timer] of inOrder()) {
			real.clearTimeout(timer.waits);
			wait(id, timer);
		}
	};
	const add = (code, ms, args, repeats) => {
		const id = ids++;
		const length = Math.max(depth < DEEP ? 0 : SHORTEST_MS, Number(ms) || 0);
		const timer = {
			run: typeof code === "function" ? () => code(...args) : new Function(code),
			due: now() + length,
			depth: depth + 1
		};
		if (repeats) timer.every = Math.max(length, SHORTEST_MS);
		timers.set(id, timer);
		wait(id, timer);
		return id;
	};
	const clear = (id) => {
		const timer = id === void 0 ? void 0 : timers.get(id);
		real.clearTimeout(timer ? timer.waits : id);
		if (id !== void 0) timers.delete(id);
	};
	Object.assign(page, {
		setTimeout: (code, ms, ...args) => add(code, ms, args, false),
		setInterval: (code, ms, ...args) => add(code, ms, args, true),
		clearTimeout: clear,
		clearInterval: clear
	});
	let asked = /* @__PURE__ */ new Map();
	let running;
	const watchers = /* @__PURE__ */ new Set();
	page.requestAnimationFrame = (run) => {
		const id = ids++;
		asked.set(id, run);
		return id;
	};
	page.cancelAnimationFrame = (id) => {
		asked.delete(id);
		running?.delete(id);
	};
	const draw = (time) => {
		if (asked.size === 0) return;
		running = asked;
		asked = /* @__PURE__ */ new Map();
		for (const run of running.values()) guarded(() => run(time));
		running = void 0;
		for (const run of [...watchers]) guarded(run);
	};
	let last = base;
	const loop = (time) => {
		real.requestAnimationFrame(loop);
		if (held || speed !== 1) paceMotion();
		if (held) return;
		const to = Math.max(last, at(time));
		const frames = Math.ceil(speed);
		const from = last;
		for (let i = 1; i <= frames && !held; i++) {
			last = from + (to - from) * i / frames;
			if (frames > 1) within = last;
			draw(last);
			within = void 0;
		}
	};
	real.requestAnimationFrame(loop);
	/** How fast each would run by itself, once it was made to run at the game's speed. */
	const rates = /* @__PURE__ */ new WeakMap();
	const stopped = /* @__PURE__ */ new Set();
	const paceMotion = () => {
		for (const motion of document.getAnimations()) {
			const rate = rates.get(motion) ?? motion.playbackRate;
			if (motion.playbackRate !== rate * speed) {
				rates.set(motion, rate);
				motion.updatePlaybackRate(rate * speed);
			}
			if (held && motion.playState === "running") {
				motion.pause();
				stopped.add(motion);
			}
		}
	};
	const moveMotion = (ms) => {
		paceMotion();
		for (const motion of stopped) {
			const time = Number(motion.currentTime) + ms * (rates.get(motion) ?? motion.playbackRate);
			if (time < Number(motion.effect?.getComputedTiming().endTime ?? Number.POSITIVE_INFINITY)) motion.currentTime = time;
			else {
				stopped.delete(motion);
				motion.finish();
			}
		}
	};
	/** Lets promises and messages of the page run between two timers, as they would. */
	const channel = new MessageChannel();
	const breaths = [];
	channel.port1.onmessage = () => breaths.shift()?.();
	const breathe = () => new Promise((done) => {
		breaths.push(done);
		channel.port2.postMessage(0);
	});
	const move = async (ms) => {
		const end = base + ms;
		while (held && ms > 0) {
			const [next] = inOrder();
			if (!next || next[1].due > end + ROUNDING_MS) break;
			base = Math.min(end, Math.max(base, next[1].due));
			fire(next[0]);
			await breathe();
		}
		if (!held) return now();
		base = end;
		moveMotion(ms);
		draw(end);
		last = end;
		await breathe();
		return end;
	};
	let moves = Promise.resolve(0);
	return {
		real,
		now,
		get held() {
			return held;
		},
		get speed() {
			return speed;
		},
		hold(on) {
			if (on === held) return;
			change(() => {
				held = on;
			});
			if (on) for (const timer of timers.values()) real.clearTimeout(timer.waits);
			else {
				waitAgain();
				for (const motion of stopped) motion.play();
				stopped.clear();
			}
		},
		setSpeed(to) {
			change(() => {
				speed = Math.max(.01, to);
			});
			waitAgain();
			paceMotion();
		},
		step(ms = FRAME_MS) {
			moves = moves.then(() => move(ms));
			return moves;
		},
		after(run) {
			watchers.add(run);
			return () => watchers.delete(run);
		}
	};
}
// kit/src/console.ts
var LEVELS = [
	"log",
	"info",
	"warn",
	"error"
];
/** Most lines kept until somebody listens. */
var EARLY = 500;
var LONGEST = 4e3;
function text(value) {
	if (typeof value === "string") return value;
	if (value instanceof Error) return value.stack ?? value.message;
	try {
		return JSON.stringify(value) ?? String(value);
	} catch {
		return String(value);
	}
}
function installConsole() {
	const early = [];
	let listener;
	const say = (line) => {
		if (listener) listener(line);
		else if (early.length < EARLY) early.push(line);
	};
	const thrown = (error, message) => say({
		level: "error",
		message,
		...error instanceof Error && error.stack ? { stack: error.stack } : {}
	});
	for (const level of LEVELS) {
		const write = console[level];
		console[level] = (...args) => {
			write.apply(console, args);
			say({
				level,
				message: args.map(text).join(" ").slice(0, LONGEST)
			});
		};
	}
	addEventListener("error", (e) => {
		if (e.message) thrown(e.error, e.message);
	});
	addEventListener("unhandledrejection", ({ reason }) => thrown(reason, reason instanceof Error ? reason.message : String(reason)));
	return { onLine(fn) {
		listener = fn;
		for (const line of early.splice(0)) fn(line);
	} };
}
// kit/src/sound.ts
function installSound() {
	let held = false;
	let silent = false;
	const speakers = /* @__PURE__ */ new Map();
	const { connect, disconnect } = AudioNode.prototype;
	const { suspend, resume, close } = AudioContext.prototype;
	const { play, pause } = HTMLMediaElement.prototype;
	const speaker = (context) => {
		let s = speakers.get(context);
		if (!s) {
			const volume = context.createGain();
			volume.gain.value = silent ? 0 : 1;
			connect.call(volume, context.destination);
			s = {
				volume,
				goesOn: false,
				resumed: []
			};
			speakers.set(context, s);
			const stoppedByUs = (e) => {
				if (held && s?.goesOn) e.stopImmediatePropagation();
			};
			context.addEventListener("statechange", stoppedByUs, true);
			if (held) stop(context, s);
			mix?.add(volume);
		}
		return s;
	};
	const stop = (context, s) => {
		s.goesOn = context.state === "running";
		suspend.call(context);
	};
	const through = (node, to) => {
		const { context } = node;
		return context instanceof AudioContext && to === context.destination ? speaker(context).volume : to;
	};
	Object.assign(AudioNode.prototype, {
		connect(to, ...rest) {
			connect.call(this, through(this, to), ...rest);
			return to;
		},
		disconnect(to, ...rest) {
			if (to === void 0) return disconnect.call(this);
			return disconnect.call(this, through(this, to), ...rest);
		}
	});
	const state = Object.getOwnPropertyDescriptor(BaseAudioContext.prototype, "state")?.get;
	Object.defineProperty(AudioContext.prototype, "state", {
		configurable: true,
		enumerable: true,
		get() {
			return held && speakers.get(this)?.goesOn ? "running" : state?.call(this);
		}
	});
	AudioContext.prototype.suspend = function() {
		const s = speakers.get(this);
		if (s) s.goesOn = false;
		return suspend.call(this);
	};
	AudioContext.prototype.close = function() {
		speakers.delete(this);
		return close.call(this);
	};
	AudioContext.prototype.resume = function() {
		const s = held ? speakers.get(this) : void 0;
		if (!s) return resume.call(this);
		s.goesOn = true;
		return new Promise((done) => s.resumed.push(done));
	};
	const playing = /* @__PURE__ */ new Set();
	/** The ones to go on with, and what the game waits for from `play()`. */
	const waiting = /* @__PURE__ */ new Map();
	const hears = [];
	HTMLMediaElement.prototype.play = function() {
		if (silent) this.muted = true;
		if (this instanceof HTMLAudioElement) for (const run of hears) run(this.currentSrc || this.src);
		if (held) return new Promise((done) => {
			waiting.set(this, [...waiting.get(this) ?? [], done]);
		});
		playing.add(this);
		mix?.addMedia(this);
		return play.call(this);
	};
	HTMLMediaElement.prototype.pause = function() {
		waiting.delete(this);
		playing.delete(this);
		pause.call(this);
	};
	let mix;
	const startMix = () => {
		const [context] = speakers.keys();
		const into = context ?? new AudioContext();
		const own = speaker(into).volume;
		const made = mixIn(into, (node) => connect.call(node, own));
		for (const { volume } of speakers.values()) made.add(volume);
		for (const el of playing) made.addMedia(el);
		return made;
	};
	return {
		hold(on) {
			if (on === held) return;
			held = on;
			if (on) {
				for (const [context, s] of speakers) stop(context, s);
				for (const el of [...playing, ...document.querySelectorAll("audio, video")]) if (!el.paused) {
					pause.call(el);
					waiting.set(el, []);
				}
				return;
			}
			for (const [context, s] of speakers) {
				const { resumed } = s;
				s.resumed = [];
				if (s.goesOn) resume.call(context).then(() => {
					for (const done of resumed) done();
				});
			}
			for (const [el, asked] of waiting) play.call(el).then(() => {
				playing.add(el);
				for (const done of asked) done();
			}, (error) => console.warn("[daichi] a sound didn't go on", error));
			waiting.clear();
		},
		silence() {
			silent = true;
			for (const { volume } of speakers.values()) volume.gain.value = 0;
			for (const el of playing) el.muted = true;
		},
		onPlay(run) {
			hears.push(run);
		},
		stream() {
			const plays = playing.size > 0 || [...speakers.keys()].some((c) => c.state === "running");
			if (!mix && plays) mix = startMix();
			return mix?.stream;
		}
	};
}
/** Everything the page plays, together in one stream of `context`. */
function mixIn(context, toSpeakers) {
	const out = context.createMediaStreamDestination();
	const fed = /* @__PURE__ */ new WeakSet();
	return {
		stream: out.stream,
		add(node) {
			if (node.context === context) {
				node.connect(out);
				return;
			}
			const other = node.context.createMediaStreamDestination();
			node.connect(other);
			context.createMediaStreamSource(other.stream).connect(out);
		},
		addMedia(el) {
			if (fed.has(el) || !isOwn(el)) return;
			fed.add(el);
			toSpeakers(context.createMediaElementSource(el));
		}
	};
}
function isOwn(el) {
	if (el.crossOrigin !== null) return true;
	const { protocol, origin } = new URL(el.currentSrc || el.src, location.href);
	return protocol === "blob:" || protocol === "data:" || origin === location.origin;
}
// kit/src/head.ts
/**
* The first script in a page Daichi opened: the page's time, its sound and its console go through
* Daichi before any library keeps one of their functions for itself. The Vite plugin writes it into
* the page, and `daichi show` does the same for a page it films, as one classic script
* (`crates/engine/bundles/head.js`). Whoever imports this file gets what is there already, or puts
* it there.
*/
globalThis.__daichiHead ??= {
	clock: installClock(),
	sound: installSound(),
	output: installConsole()
};
var { clock, sound, output } = globalThis.__daichiHead;
// kit/src/take.ts
/**
* What happened since the take started (doc 29): `sound:jump`, `effect:shake`, `scene:Level`,
* `moment:crit` (a feel file). The kit notes what the game's content plays, an engine's link what
* only the engine sees; a replay compares its list with the take's ("did the thing happen").
*/
var happened = {
	list: [],
	reset() {
		this.list = [];
	},
	note(what) {
		if (this.list.length < MAX_EVENTS) this.list.push(what);
		const at = what.indexOf(":");
		played.note(what.slice(0, at), what.slice(at + 1));
	}
};
/**
* When each thing played (dev only), for Daichi's `show`: it reads the list while it steps the
* page's clock frame by frame, so the times are the game's own.
*/
var played = {
	list: [],
	reset() {
		this.list = [];
	},
	note(kind, id, label, of) {
		if (this.list.length >= MAX_EVENTS) return;
		this.list.push({
			t: performance.now(),
			kind,
			id,
			...label ? { label } : {},
			...of ? { of } : {}
		});
	}
};
/** Longest take kept: past this the take stops growing (the replay ends there). */
var TAKE_MAX_MS = 12e4;
var MAX_EVENTS = 6e3;
/** Moves closer than this are dropped (about one per frame). */
var MOVE_MS = 14;
/** Mulberry32: small, fast and the same everywhere. */
function seeded(seed) {
	let a = seed >>> 0;
	return () => {
		a = a + 1831565813 >>> 0;
		let t = a;
		t = Math.imul(t ^ t >>> 15, t | 1);
		t ^= t + Math.imul(t ^ t >>> 7, t | 61);
		return ((t ^ t >>> 14) >>> 0) / 4294967296;
	};
}
/**
* Records the player's keys and pointer from the page. `start` begins a new take (a Scenario, the
* page load); events the replay makes are never recorded.
*/
var Recorder = class {
	seed;
	take = {
		scenario: null,
		seed: 1,
		events: [],
		ms: 0
	};
	started = 0;
	lastMove = -Infinity;
	constructor(seed) {
		this.seed = seed;
		const key = (e) => {
			if (!e.isTrusted || e.repeat) return;
			this.push({
				kind: "key",
				type: e.type,
				key: e.key,
				code: e.code,
				keyCode: e.keyCode
			});
		};
		const pointer = (e) => {
			if (!e.isTrusted) return;
			this.push({
				kind: "pointer",
				type: e.type,
				x: e.clientX,
				y: e.clientY,
				button: e.button,
				buttons: e.buttons
			});
		};
		const kinds = ["keydown", "keyup"];
		const points = [
			"pointerdown",
			"pointermove",
			"pointerup"
		];
		for (const k of kinds) addEventListener(k, key, true);
		for (const p of points) addEventListener(p, pointer, true);
	}
	/** A new take from here, seeded the same way every time it is replayed. */
	start(scenario, seed = Math.floor(Math.random() * 2 ** 31)) {
		this.started = performance.now();
		this.lastMove = -Infinity;
		this.take = {
			scenario,
			seed,
			events: [],
			ms: 0
		};
		this.seed(seed);
		happened.reset();
	}
	push(e) {
		const t = Math.round(performance.now() - this.started);
		if (t > TAKE_MAX_MS || this.take.events.length >= MAX_EVENTS) return;
		if (e.type === "pointermove") {
			if (t - this.lastMove < MOVE_MS) return;
			this.lastMove = t;
		}
		this.take.events.push({
			...e,
			t
		});
	}
	/** The take so far. */
	current() {
		return {
			...this.take,
			events: this.take.events.slice(),
			ms: Math.min(TAKE_MAX_MS, Math.round(performance.now() - this.started)),
			happened: happened.list.slice(),
			width: innerWidth,
			height: innerHeight
		};
	}
};
/** Sets `Math.random` to a seeded generator; returns how to put the old one back. */
function seedMath(seed) {
	const original = Math.random;
	Math.random = seeded(seed);
	return () => {
		Math.random = original;
	};
}
/**
* Plays a take's events back into the page on their times, frame by frame. Keys go to the
* focused element (they bubble to `window`, where engines listen); pointer events (and the mouse
* events some engines read) go to the element under the point. Returns a stop function.
*/
function replay(take, onDone) {
	const start = performance.now();
	let next = 0;
	let frame = 0;
	const tick = () => {
		const t = performance.now() - start;
		while (next < take.events.length && (take.events[next]?.t ?? Infinity) <= t) {
			const e = take.events[next++];
			if (e) dispatch(e);
		}
		if (next < take.events.length || t < take.ms) frame = requestAnimationFrame(tick);
		else onDone?.();
	};
	frame = requestAnimationFrame(tick);
	return () => cancelAnimationFrame(frame);
}
var MOUSE = {
	pointerdown: "mousedown",
	pointermove: "mousemove",
	pointerup: "mouseup"
};
/** Sends one input to the page as the player's own would arrive (a take's replay, a Scenario's `tap`). */
function dispatch(e) {
	if (e.kind === "key") {
		const ev = new KeyboardEvent(e.type, {
			key: e.key,
			code: e.code,
			bubbles: true
		});
		Object.defineProperty(ev, "keyCode", { get: () => e.keyCode });
		Object.defineProperty(ev, "which", { get: () => e.keyCode });
		(document.activeElement ?? document.body).dispatchEvent(ev);
		return;
	}
	const target = document.elementFromPoint(e.x, e.y) ?? document.body;
	const init = {
		clientX: e.x,
		clientY: e.y,
		button: e.button,
		buttons: e.buttons,
		bubbles: true,
		cancelable: true
	};
	target.dispatchEvent(new PointerEvent(e.type, {
		...init,
		pointerId: 1,
		pointerType: "mouse",
		isPrimary: true
	}));
	const mouse = MOUSE[e.type];
	if (mouse) target.dispatchEvent(new MouseEvent(mouse, init));
}
// kit/src/trace.ts
/** Most entries of each list one trace keeps. */
var MAX = 400;
/** How long a trace keeps noting after the Scenario's `run` settles (the moment it set up plays). */
var TRACE_TAIL_MS = 1500;
var open;
var runs = 0;
var listeners = /* @__PURE__ */ new Set();
var trace = {
	/** Starts noting for Scenario `id` (ends any trace still open). Returns its run number. */
	begin(id) {
		open = {
			id,
			run: ++runs,
			moments: /* @__PURE__ */ new Set(),
			steps: []
		};
		return open.run;
	},
	/** Ends run `run` (when still the open one) and hands the trace to the listeners. */
	end(run) {
		if (!open || open.run !== run) return void 0;
		const t = {
			id: open.id,
			moments: [...open.moments],
			steps: open.steps
		};
		open = void 0;
		for (const fn of listeners) fn(t);
		return t;
	},
	/** True while a Scenario runs. */
	get active() {
		return open !== void 0;
	},
	moment(id) {
		if (open && open.moments.size < MAX) open.moments.add(id);
	},
	step(kind, label, details = []) {
		if (!open || open.steps.length >= 40) return;
		open.steps.push(details.length > 0 ? {
			kind,
			label,
			details
		} : {
			kind,
			label
		});
	},
	/** Called with every finished trace. Returns how to stop. */
	onTrace(fn) {
		listeners.add(fn);
		return () => listeners.delete(fn);
	}
};
/** Frames in a row with nothing moving before the game counts as settled. */
var STILL_FRAMES$1 = 3;
var KEYS = {
	Space: [" ", 32],
	Enter: ["Enter", 13],
	Escape: ["Escape", 27],
	Tab: ["Tab", 9],
	Backspace: ["Backspace", 8],
	ShiftLeft: ["Shift", 16],
	ArrowLeft: ["ArrowLeft", 37],
	ArrowUp: ["ArrowUp", 38],
	ArrowRight: ["ArrowRight", 39],
	ArrowDown: ["ArrowDown", 40]
};
/** `key` and `keyCode` for a key's `code`: `KeyA` → `a`/65, `Digit1` → `1`/49. */
function keyOf(code) {
	const named = KEYS[code];
	if (named) return named;
	const letter = /^Key([A-Z])$/.exec(code)?.[1];
	if (letter) return [letter.toLowerCase(), letter.charCodeAt(0)];
	const digit = /^Digit([0-9])$/.exec(code)?.[1];
	if (digit) return [digit, digit.charCodeAt(0)];
	throw new Error(`press: unknown key code "${code}" (use names like "Space", "KeyA", "ArrowLeft")`);
}
/** `30` for 30 000 ms, `0.1` for 100 ms. */
var seconds = (ms) => String(Math.round(ms / 100) / 10);
/** A check's code, short, for the error when it never comes true. */
function describeCheck(check) {
	const text = String(check).replace(/\s+/g, " ").trim();
	return text.length > 80 ? `${text.slice(0, 77)}…` : text;
}
/** Thrown inside a run that a newer Scenario replaced, so it stops touching the game. */
var Superseded = class extends Error {
	constructor() {
		super("another Scenario started");
	}
};
/** Only the newest toolkit's run may go on: one game plays one Scenario at a time. */
var newest = 0;
/** A toolkit for one Scenario run: `happened` counts only what is noted after it is made. */
function makeKit(deps) {
	const mine = ++newest;
	const from = happened.list.length;
	const next = () => new Promise((resolve, reject) => requestAnimationFrame(() => mine === newest ? resolve() : reject(new Superseded())));
	const until = async (check, what, options) => {
		const limit = options?.timeout ?? 3e4;
		const start = performance.now();
		for (;;) {
			const value = await check();
			if (value) return value;
			if (performance.now() - start >= limit) throw new Error(`still waiting after ${seconds(limit)} s for ${what ?? describeCheck(check)}`);
			await next();
		}
	};
	/** Where in the page something is that a Scenario taps. */
	const placeOf = (target, y) => {
		const canvas = deps.canvas();
		if (!canvas) throw new Error("tap: the game has no canvas yet");
		const box = canvas.getBoundingClientRect();
		if (typeof target === "number" && typeof y === "number") return {
			x: box.left + target * box.width / (canvas.width || box.width || 1),
			y: box.top + y * box.height / (canvas.height || box.height || 1)
		};
		if (target instanceof Element) {
			const { x, y, width, height } = target.getBoundingClientRect();
			return {
				x: x + width / 2,
				y: y + height / 2
			};
		}
		const at = deps.point(target);
		if (!at) throw new Error("tap: give x, y in canvas pixels, or one of the game's own things");
		return {
			x: box.left + at.x,
			y: box.top + at.y
		};
	};
	return {
		until,
		step(kind, label, details) {
			trace.step(kind, label, details);
		},
		watch: deps.watch,
		async frames(n = 1) {
			for (let i = 0; i < n; i++) await next();
		},
		async happened(what, options) {
			await until(() => happened.list.slice(happened.list.length < from ? 0 : from).includes(what), `"${what}" to happen`, options);
		},
		async tap(target, y) {
			const base = {
				...placeOf(target, y),
				button: 0
			};
			dispatch({
				kind: "pointer",
				type: "pointermove",
				...base,
				buttons: 0
			});
			dispatch({
				kind: "pointer",
				type: "pointerdown",
				...base,
				buttons: 1
			});
			await next();
			dispatch({
				kind: "pointer",
				type: "pointerup",
				...base,
				buttons: 0
			});
			await next();
		},
		async press(code) {
			const [key, keyCode] = keyOf(code);
			dispatch({
				kind: "key",
				type: "keydown",
				key,
				code,
				keyCode
			});
			await next();
			dispatch({
				kind: "key",
				type: "keyup",
				key,
				code,
				keyCode
			});
			await next();
		},
		async settled(options) {
			let still = 0;
			await until(async () => {
				still = await deps.busy() ? 0 : still + 1;
				return still >= STILL_FRAMES$1;
			}, "the game to stop moving (a tween or a fade kept running)", options);
		}
	};
}
// kit/src/scenarios.ts
/** Each input's `default`, then what the user set. */
function withDefaults(spec, given = {}) {
	const out = {};
	for (const [key, input] of Object.entries(spec ?? {})) if (input && "default" in input) out[key] = input.default;
	return {
		...out,
		...given
	};
}
/** Chapter keys Daichi can use in an id (and a file name). */
var CHAPTER_KEY = /^[A-Za-z0-9_-]+$/;
/** `boss` for `.daichi/scenarios/fights/boss.scenario.ts`. */
function scenarioId(path) {
	return /([^/]+)\.scenario\.(?:ts|tsx|js|mjs)$/.exec(path)?.[1] || void 0;
}
/** Every Scenario of the game: the files in `.daichi/scenarios/`. */
var Scenarios = class {
	running;
	actions;
	kit;
	scenarios = /* @__PURE__ */ new Map();
	/** Every file has loaded, or failed to: from here on a missing Scenario isn't there. */
	loaded;
	constructor(files, running, actions, kit) {
		this.running = running;
		this.actions = actions;
		this.kit = kit;
		const loading = Object.entries(files).map(async ([path, load]) => {
			const id = scenarioId(path);
			if (!id) return;
			this.add(id, id, async (inputs) => {
				const m = await load();
				await this.start(id, m.run, withDefaults(m.inputs, inputs));
			});
			await load().then((m) => this.addFile(id, m), () => {});
		});
		this.loaded = Promise.all(loading).then(() => {});
	}
	list() {
		return [...this.scenarios].map(([id, { name }]) => ({
			id,
			name
		}));
	}
	has(id) {
		return this.scenarios.has(id);
	}
	/** Runs one and waits for it. Throws what went wrong. */
	async run(id, inputs) {
		if (!this.has(id)) await this.loaded;
		const scenario = this.scenarios.get(id);
		if (!scenario) throw new Error(`The game has no Scenario "${id}"`);
		await scenario.run(inputs);
	}
	/** Its file does it, or the engine by its id. */
	async start(id, run, inputs) {
		const { hooks } = this.running;
		if (run) await run(hooks.game, this.kit(), inputs);
		else if (hooks.scenario) await hooks.scenario(id, inputs, this.kit());
		else throw new Error(`Scenario ${id} doesn't export run`);
	}
	/** What it uses is noted from its start until a little after it is there (doc 29). */
	add(id, name, run) {
		this.scenarios.set(id, {
			name,
			run: async (inputs) => {
				const noting = trace.begin(id);
				try {
					await run(inputs);
					clock.real.setTimeout(() => trace.end(noting), TRACE_TAIL_MS);
				} catch (error) {
					trace.end(noting);
					if (!(error instanceof Superseded)) throw error;
				}
			}
		});
	}
	addFile(id, m) {
		const file = this.scenarios.get(id);
		if (file && m.name) file.name = m.name;
		for (const [key, chapter] of Object.entries(m.chapters ?? {})) {
			if (!CHAPTER_KEY.test(key)) continue;
			this.add(`${id}.${key}`, chapter.name || key, (inputs) => this.start(`${id}.${key}`, chapter.run, withDefaults(m.inputs, inputs)));
		}
		for (const [key, event] of Object.entries(m.events ?? {})) if (CHAPTER_KEY.test(key)) this.actions.add(`${id}:${key}`, async () => event);
	}
};
// kit/src/actions.ts
/** `give-coins` for `/.daichi/actions/player/give-coins.action.ts`. */
function actionId(path) {
	return /\/([^/]+)\.action\.(?:ts|tsx|js|mjs)$/.exec(path)?.[1] || void 0;
}
var Actions = class {
	running;
	kit;
	actions = /* @__PURE__ */ new Map();
	constructor(files, running, kit) {
		this.running = running;
		this.kit = kit;
		for (const [path, load] of Object.entries(files)) {
			const id = actionId(path);
			if (id) this.add(id, load);
		}
	}
	add(id, load) {
		this.actions.set(id, load);
	}
	/** Runs one and waits for it: what it says to the user, or why it failed. */
	async run(id, inputs) {
		const load = this.actions.get(id);
		if (!load) return {
			ok: false,
			message: `No action "${id}" in the game.`
		};
		try {
			const said = await this.start(id, await load(), inputs);
			return {
				ok: true,
				...said === void 0 || said === null ? {} : { message: String(said) }
			};
		} catch (error) {
			console.error(`[daichi] action "${id}" failed`, error);
			return {
				ok: false,
				message: error instanceof Error ? error.message : String(error)
			};
		}
	}
	/** Its file does it, or the engine by its id. */
	async start(id, m, inputs) {
		const { hooks } = this.running;
		const filled = withDefaults(m.inputs, inputs);
		if (m.run) return m.run(hooks.game, filled, this.kit());
		if (hooks.action) return hooks.action(id, filled);
		throw new Error(`Action ${id} doesn't export run`);
	}
};
// kit/src/parts.ts
/**
* The parts of the game's own content loader that the running page has (`retention`, `economy`,
* `sound`), for Daichi's dev link. Each says so as it loads; this listens from before the game's
* code runs.
*/
var parts = /* @__PURE__ */ new Map();
var waiting = /* @__PURE__ */ new Map();
if (typeof window !== "undefined") window.addEventListener(BUILT_EVENT, (e) => {
	const { kind, id, object } = e.detail;
	if (kind !== "part") return;
	parts.set(id, object);
	for (const fn of waiting.get(id) ?? []) fn(object);
	waiting.delete(id);
});
/**
* Calls `fn` with a part, now or once the game has loaded it. What this returns ends that: it stops
* the wait, or calls what `fn` returned.
*/
function onPart(id, fn) {
	let ended = false;
	let end;
	const run = (part) => {
		if (!ended) end = fn(part);
	};
	const part = parts.get(id);
	if (part) run(part);
	else waiting.set(id, [...waiting.get(id) ?? [], run]);
	return () => {
		ended = true;
		end?.();
	};
}
// kit/src/bot.ts
var BOT_DEFAULTS = {
	mistakes: .1,
	reactionMs: 300,
	attempts: 3,
	deadEndMs: 15e3,
	attemptMs: 18e4,
	waitMs: 1e4
};
/** The action to take: the best hint unless this one is a mistake. */
function pickAction(actions, mistakes, r) {
	if (actions.length === 0) return void 0;
	const random = () => actions[Math.floor(r() * actions.length)];
	if (r() < mistakes) return random();
	const score = (a) => typeof a.best === "number" ? a.best : a.best === true ? 1 : a.best === false ? 0 : null;
	const scored = actions.filter((a) => score(a) !== null);
	if (scored.length === 0) return random();
	const top = Math.max(...scored.map((a) => score(a)));
	const best = scored.filter((a) => score(a) === top);
	return best[Math.floor(r() * best.length)];
}
/** The bot's state without `done`/`failed`: what changes while the bot gets somewhere. */
function progressKey(state) {
	const { done: _d, failed: _f, ...rest } = state;
	if (Object.keys(rest).length === 0) return null;
	try {
		return JSON.stringify(rest);
	} catch {
		return null;
	}
}
function safeState(d) {
	try {
		return d.state() ?? {};
	} catch {
		return {};
	}
}
var fresh = (d) => {
	const s = safeState(d);
	return !s.done && !s.failed;
};
/** Plays the plan and returns what it measured. */
async function runBot(host, plan) {
	const r = seeded(plan.seed);
	const t0 = host.now();
	const result = {
		levels: {},
		steps: {},
		errors: [],
		ms: 0
	};
	/** Outcome marks since the attempt began, for the level being played. */
	let marks = [];
	const offEvents = host.onEvents((events) => {
		for (const e of events) {
			if (e.type === "step" && e.id && result.steps[e.id] === void 0) result.steps[e.id] = host.now() - t0;
			if (e.type === "level" && e.id && e.outcome) marks.push({
				id: e.id,
				outcome: e.outcome
			});
		}
	});
	const offReward = host.onReward(() => {
		if (result.firstRewardMs === void 0) result.firstRewardMs = host.now() - t0;
	});
	const offError = host.onError((m) => {
		if (result.errors.length < 20) result.errors.push(m.slice(0, 300));
	});
	const waitFor = async (ok) => {
		const until = host.now() + plan.waitMs;
		while (!ok()) {
			if (host.now() >= until) return false;
			await host.sleep(100);
		}
		return true;
	};
	try {
		for (const level of plan.levels) {
			const bot = host.bot(level);
			const lr = {
				attempts: 0,
				passes: 0,
				fails: 0,
				deadEnds: 0,
				timeouts: 0,
				attemptMs: 0,
				timed: 0,
				reached: false,
				playable: bot !== void 0,
				scenario: host.hasScenario(level)
			};
			result.levels[level] = lr;
			if (!bot) continue;
			for (let a = 0; a < plan.attempts; a++) {
				if (!await host.scenario(level) || !await waitFor(() => fresh(bot))) break;
				lr.reached = true;
				lr.attempts++;
				marks = [];
				const began = host.now();
				let key = progressKey(safeState(bot));
				let changed = began;
				let outcome;
				for (;;) {
					const s = safeState(bot);
					const marked = marks.filter((m) => m.id === level);
					if (s.done || marked.some((m) => m.outcome === "done")) {
						outcome = "pass";
						break;
					}
					if (s.failed || marked.some((m) => m.outcome === "fail")) {
						outcome = "fail";
						break;
					}
					const now = host.now();
					if (now - began > plan.attemptMs) {
						outcome = "timeout";
						break;
					}
					const k = progressKey(s);
					if (k !== key) {
						key = k;
						changed = now;
					} else if (k !== null && now - changed > plan.deadEndMs) {
						outcome = "dead";
						break;
					}
					let actions = [];
					try {
						actions = bot.actions();
					} catch {
						actions = [];
					}
					const action = pickAction(actions, plan.mistakes, r);
					if (action) try {
						bot.act(action.id);
					} catch (err) {
						if (result.errors.length < 20) result.errors.push(String(err).slice(0, 300));
					}
					const jitter = .8 + .4 * r();
					await host.sleep(Math.max(16, plan.reactionMs * jitter));
				}
				const took = host.now() - began;
				if (outcome === "pass") lr.passes++;
				else if (outcome === "fail") lr.fails++;
				else if (outcome === "dead") lr.deadEnds++;
				else lr.timeouts++;
				if (outcome === "pass" || outcome === "fail") {
					lr.attemptMs += took;
					lr.timed++;
				}
			}
		}
	} finally {
		offEvents();
		offReward();
		offError();
	}
	result.ms = host.now() - t0;
	return result;
}
/** The page's bot, for the headless runner: `__daichiBot.start(plan)`, then poll `result()`. */
function installBot(scenarios, files) {
	let done = null;
	let started = false;
	const bots = /* @__PURE__ */ new Map();
	const load = async (levels) => {
		for (const [path, file] of Object.entries(files)) {
			const id = scenarioId(path);
			if (!id || !levels.includes(id)) continue;
			const { bot } = await file();
			if (bot) bots.set(id, bot);
		}
	};
	const host = {
		bot: (level) => bots.get(level),
		hasScenario: (id) => scenarios.has(id),
		scenario: (id) => scenarios.run(id).then(() => true, (error) => {
			console.error(`[daichi] scenario "${id}" failed`, error);
			return false;
		}),
		onEvents: (fn) => onPart("retention", (retention) => retention.onEvents((_, events) => fn(events))),
		onReward: (fn) => onPart("economy", (economy) => economy.onReward(() => fn())),
		onError: (fn) => {
			const h = (e) => fn(e.message);
			window.addEventListener("error", h);
			return () => window.removeEventListener("error", h);
		},
		now: () => performance.now(),
		sleep: (ms) => new Promise((res) => setTimeout(res, ms))
	};
	globalThis.__daichiBot = {
		start(plan) {
			if (started) return "started";
			started = true;
			load(plan.levels).then(() => runBot(host, {
				...BOT_DEFAULTS,
				seed: 1,
				...plan
			})).then((r) => {
				done = r;
			}).catch((err) => {
				done = { error: err instanceof Error ? err.message : String(err) };
			});
			return "started";
		},
		result: () => done
	};
}
// kit/src/running.ts
var reported = /* @__PURE__ */ new Set();
/** An error in an engine's hook: said once, since most are asked again and again. */
function failed(name, error) {
	const text = `[daichi] the engine's ${name}() failed: ${error instanceof Error ? error.message : String(error)}`;
	if (reported.has(text)) return;
	reported.add(text);
	console.error(text, error);
}
/** What a hook that answers at once gives; nothing when it failed. */
function attempt(name, answer) {
	try {
		return answer();
	} catch (error) {
		failed(name, error);
		return;
	}
}
var Running = class {
	side;
	hooks = {};
	isUp = false;
	/** What the newest `ready` set off. */
	told;
	firstReady;
	first;
	listeners = /* @__PURE__ */ new Set();
	/** `side` settles when this game's own side of the link has run: it may say `ready` once more. */
	constructor(side = Promise.resolve()) {
		this.side = side;
		this.first = new Promise((done) => {
			this.firstReady = done;
		});
	}
	/** Settles when the game is up and has what it must know first (its numbers). */
	get up() {
		return this.isThere();
	}
	async isThere() {
		await this.side;
		await this.first;
		let told;
		while (told !== this.told) {
			told = this.told;
			await told;
		}
	}
	/** The engine has a new game object, or says that there is none. */
	ready(hooks) {
		this.hooks = hooks;
		this.told = Promise.all([...this.listeners].map((fn) => fn()));
		this.isUp = true;
		this.firstReady();
	}
	/** Calls `fn` for each game that comes up; what it gives is waited for before anything starts in it. */
	onReady(fn) {
		this.listeners.add(fn);
	}
	/** What a hook answers; nothing when the engine doesn't have it, or it failed. */
	async ask(name, ...args) {
		const hook = this.hooks[name];
		if (!hook) return void 0;
		try {
			return await hook.apply(this.hooks, args);
		} catch (error) {
			failed(name, error);
			return;
		}
	}
	/** The canvas the game draws on now. */
	get canvas() {
		return attempt("canvas", () => this.hooks.canvas?.());
	}
	/** Where the canvas is in the page: Daichi counts from the page's corner, hooks from the canvas's. */
	get corner() {
		const box = this.canvas?.getBoundingClientRect();
		return {
			x: box?.left ?? 0,
			y: box?.top ?? 0
		};
	}
};
// kit/src/recorder.ts
var { real } = clock;
var DEFAULT_SETTINGS = {
	size: "game",
	fps: 60,
	quality: "good",
	hideGameUi: false,
	hideDebug: true,
	showTaps: false,
	neverDrop: false,
	gameSound: true,
	replaySeconds: 0,
	clipPerScene: false,
	autoMarks: true
};
/** Bits per second for 1080p60 by quality; scaled by pixels and frame rate. */
var BITRATE = {
	light: 6e6,
	good: 12e6,
	best: 2e7,
	editing: 6e7
};
var HEIGHT = {
	"720p": 720,
	"1080p": 1080,
	"1440p": 1440,
	"4k": 2160
};
var HEADER = 16;
/** Frames waiting in the encoder before one is skipped (or the game held). */
var MAX_QUEUE = 3;
var FOCUS_FLUSH_MS = 500;
/** Whether this page can record with WebCodecs. */
function canEncode() {
	return typeof VideoEncoder !== "undefined" && typeof VideoFrame !== "undefined";
}
/** The size to record at: the game's own, or the chosen height at the game's shape. Even sides. */
function recordSize(canvas, size) {
	const even = (n) => Math.max(2, Math.round(n / 2) * 2);
	if (size === "game") return {
		width: even(canvas.width),
		height: even(canvas.height)
	};
	const scale = HEIGHT[size] / (canvas.height > canvas.width ? canvas.width : canvas.height);
	return {
		width: even(canvas.width * scale),
		height: even(canvas.height * scale)
	};
}
/** Bits per second for a size, frame rate and quality. */
function bitrate(w, h, fps, q) {
	return Math.round(BITRATE[q] * (w * h / 2073600) * Math.max(.6, fps / 60));
}
/** The binary link frame for one encoded chunk (see `crates/media/src/chunk.rs`). */
function chunkFrame(track, key, ts, dur, data) {
	const out = new Uint8Array(HEADER + data.byteLength);
	const v = new DataView(out.buffer);
	out[0] = 77;
	out[1] = track;
	out[2] = key ? 1 : 0;
	v.setBigInt64(4, BigInt(Math.round(ts)), true);
	v.setUint32(12, Math.max(0, Math.round(dur)), true);
	out.set(data, HEADER);
	return out;
}
/** One running encoder: video, maybe sound, and the clip (if any) it's feeding. */
var VideoRecorder = class {
	link;
	running;
	time;
	settings;
	onError;
	video;
	audio;
	tracks = [];
	/** Chunks made before every track's config was known (the first few). */
	early = [];
	configured = false;
	width = 0;
	height = 0;
	scaler;
	frames = 0;
	/** Recording clock (µs): play time while this encoder runs, without pauses. */
	startedAt = 0;
	pausedAt = null;
	pausedMs = 0;
	lastFrameAt = -Infinity;
	needKey = true;
	lastKey = -Infinity;
	holding = false;
	clip;
	focus = [];
	focusTimer;
	offs = [];
	reader;
	audioAnchor;
	taps = [];
	stopped = false;
	constructor(link, running, time, settings, onError) {
		this.link = link;
		this.running = running;
		this.time = time;
		this.settings = settings;
		this.onError = onError;
	}
	/** Starts encoding. Fails (with a reason) when the page can't encode this game. */
	async start() {
		const { canvas } = this.running;
		if (!canvas) return "the game has no canvas";
		if (!canEncode()) return "this browser can't encode video";
		const { width, height } = recordSize(canvas, this.settings.size);
		this.width = width;
		this.height = height;
		const fps = this.settings.fps;
		const config = {
			codec: "avc1.640033",
			width,
			height,
			bitrate: bitrate(width, height, fps, this.settings.quality),
			framerate: fps,
			latencyMode: "realtime",
			hardwareAcceleration: "prefer-hardware",
			avc: { format: "avc" }
		};
		if (!(await VideoEncoder.isConfigSupported(config).catch(() => void 0))?.supported) return "this machine can't encode H.264 at this size";
		this.video = new VideoEncoder({
			output: (chunk, meta) => this.videoOut(chunk, meta),
			error: (e) => this.fail(`video encoder: ${e.message}`)
		});
		this.video.configure(config);
		this.tracks.push({
			kind: "video",
			codec: config.codec,
			width,
			height
		});
		if (this.settings.gameSound) await this.startAudio();
		this.startedAt = real.now();
		this.offs.push(clock.after(() => this.frame()));
		const { capture } = this.running.hooks;
		const show = attempt("capture.hide", () => capture?.hide?.({
			debug: this.settings.hideDebug,
			ui: this.settings.hideGameUi
		}));
		if (show) this.offs.push(show);
		if (this.settings.autoMarks) this.offs.push(marked((label) => this.mark(label, true)));
		if (this.settings.showTaps) this.offs.push(this.watchTaps(canvas));
	}
	/** Where the clip is now, µs, on the same clock as its frames. */
	stamp() {
		return this.settings.neverDrop ? this.frames * 1e6 / this.settings.fps : this.now();
	}
	/** The recording clock now, µs. */
	now() {
		return ((this.pausedAt ?? real.now()) - this.startedAt - this.pausedMs) * 1e3;
	}
	/** Starts a clip (named by Daichi) on the next frame, a key frame. */
	beginClip(name) {
		this.clip = name;
		this.needKey = true;
		this.focus = [];
		if (this.configured) this.link.send({
			type: "rec-clip",
			name
		});
	}
	endClip() {
		if (!this.clip) return;
		this.flushFocus();
		this.clip = void 0;
		this.flush().then(() => this.link.send({ type: "rec-end" }));
	}
	get recording() {
		return this.clip;
	}
	pause() {
		if (this.pausedAt === null) this.pausedAt = real.now();
		this.audioAnchor = void 0;
	}
	resume() {
		if (this.pausedAt === null) return;
		this.pausedMs += real.now() - this.pausedAt;
		this.pausedAt = null;
		this.needKey = true;
	}
	get paused() {
		return this.pausedAt !== null;
	}
	mark(label, auto = false) {
		if (!this.clip) return;
		this.link.send({
			type: "rec-mark",
			ts: Math.round(this.stamp()),
			label,
			auto
		});
	}
	async stop() {
		if (this.stopped) return;
		this.stopped = true;
		for (const off of this.offs.splice(0)) off();
		this.hold(false);
		await this.reader?.cancel().catch(() => {});
		this.endClip();
		await this.flush();
		this.video?.close();
		if (this.audio?.state !== "closed") this.audio?.close();
		this.link.send({ type: "rec-stop" });
	}
	async flush() {
		await Promise.all([this.video?.state === "configured" ? this.video.flush().catch(() => {}) : void 0, this.audio?.state === "configured" ? this.audio.flush().catch(() => {}) : void 0]);
	}
	fail(error) {
		this.onError(error);
		this.stop();
	}
	/** One drawn frame: encode it if it's time for one. */
	frame() {
		const video = this.video;
		if (!video || this.stopped || this.paused || video.state !== "configured") return;
		const { canvas } = this.running;
		if (!canvas) return;
		const fps = this.settings.fps;
		const never = this.settings.neverDrop;
		const nowMs = real.now();
		if (!never && nowMs - this.lastFrameAt < 1e3 / fps - 2) return;
		if (video.encodeQueueSize > MAX_QUEUE) {
			if (!never) return;
			this.hold(true);
			video.addEventListener("dequeue", () => this.hold(false), { once: true });
		}
		this.lastFrameAt = nowMs;
		const ts = this.stamp();
		const source = this.picture(canvas);
		let frame;
		try {
			frame = new VideoFrame(source, {
				timestamp: Math.round(ts),
				duration: 1e6 / fps
			});
		} catch {
			return;
		}
		const key = this.needKey || ts - this.lastKey >= 1e6;
		if (key) {
			this.lastKey = ts;
			this.needKey = false;
		}
		video.encode(frame, { keyFrame: key });
		frame.close();
		this.frames++;
		if (this.clip) this.trackFocus(ts);
	}
	/** The canvas, or a scaled copy (with taps drawn) when the size differs or taps show. */
	picture(canvas) {
		if (!(canvas.width !== this.width || canvas.height !== this.height) && this.taps.length === 0) return canvas;
		this.scaler ??= new OffscreenCanvas(this.width, this.height);
		const g = this.scaler.getContext("2d");
		if (!g) return canvas;
		g.drawImage(canvas, 0, 0, this.width, this.height);
		const now = real.now();
		this.taps = this.taps.filter((t) => now - t.at < 400);
		for (const t of this.taps) {
			const k = (now - t.at) / 400;
			g.beginPath();
			g.arc(t.x * this.width, t.y * this.height, (.02 + .02 * k) * this.height, 0, Math.PI * 2);
			g.fillStyle = `rgba(255,255,255,${.45 * (1 - k)})`;
			g.fill();
		}
		return this.scaler;
	}
	hold(on) {
		if (this.holding === on) return;
		this.holding = on;
		this.time.wait(on);
	}
	trackFocus(ts) {
		const at = attempt("capture.focus", () => this.running.hooks.capture?.focus?.());
		if (!at) return;
		this.focus.push([
			Math.round(ts),
			at.x,
			at.y
		]);
		this.focusTimer ??= real.setTimeout(() => this.flushFocus(), FOCUS_FLUSH_MS);
	}
	flushFocus() {
		real.clearTimeout(this.focusTimer);
		this.focusTimer = void 0;
		if (this.focus.length === 0) return;
		this.link.send({
			type: "rec-focus",
			points: this.focus
		});
		this.focus = [];
	}
	/** On the canvas, or on a screen the game has over it. */
	watchTaps(canvas) {
		const down = (e) => {
			const r = canvas.getBoundingClientRect();
			this.taps.push({
				x: (e.clientX - r.left) / r.width,
				y: (e.clientY - r.top) / r.height,
				at: real.now()
			});
		};
		addEventListener("pointerdown", down, true);
		return () => removeEventListener("pointerdown", down, true);
	}
	async startAudio() {
		const track = sound.stream()?.getAudioTracks()[0];
		const Processor = globalThis.MediaStreamTrackProcessor;
		if (!track || !Processor || typeof AudioEncoder === "undefined") return;
		const s = track.getSettings();
		const sampleRate = s.sampleRate ?? 48e3;
		const channels = Math.min(2, s.channelCount ?? 2);
		let config = {
			codec: "mp4a.40.2",
			sampleRate,
			numberOfChannels: channels,
			bitrate: 192e3
		};
		if (!(await AudioEncoder.isConfigSupported(config).catch(() => void 0))?.supported) config = {
			codec: "opus",
			sampleRate: 48e3,
			numberOfChannels: channels,
			bitrate: 16e4
		};
		if (!(await AudioEncoder.isConfigSupported(config).catch(() => void 0))?.supported) return;
		const index = this.tracks.length;
		this.audio = new AudioEncoder({
			output: (chunk, meta) => this.audioOut(index, chunk, meta),
			error: (e) => this.fail(`sound encoder: ${e.message}`)
		});
		this.audio.configure(config);
		this.tracks.push({
			kind: "audio",
			codec: config.codec,
			sampleRate,
			channels
		});
		const reader = new Processor({ track: track.clone() }).readable.getReader();
		this.reader = reader;
		(async () => {
			for (;;) {
				const { value, done } = await reader.read().catch(() => ({
					value: void 0,
					done: true
				}));
				if (done || !value) return;
				this.audioIn(value);
			}
		})();
	}
	/** Sound on the recording clock: re-timed after each pause, dropped while paused. */
	audioIn(data) {
		const audio = this.audio;
		if (!audio || this.paused || this.stopped || audio.state !== "configured") {
			data.close();
			return;
		}
		this.audioAnchor ??= {
			clock: this.now(),
			data: data.timestamp
		};
		const ts = this.audioAnchor.clock + (data.timestamp - this.audioAnchor.data);
		const format = data.format ?? "f32-planar";
		const size = data.allocationSize({ planeIndex: 0 });
		const planes = format.endsWith("-planar") ? data.numberOfChannels : 1;
		const buf = new Uint8Array(size * planes);
		for (let p = 0; p < planes; p++) data.copyTo(buf.subarray(p * size, (p + 1) * size), { planeIndex: p });
		const timed = new AudioData({
			format,
			sampleRate: data.sampleRate,
			numberOfFrames: data.numberOfFrames,
			numberOfChannels: data.numberOfChannels,
			timestamp: Math.round(ts),
			data: buf
		});
		data.close();
		audio.encode(timed);
		timed.close();
	}
	videoOut(chunk, meta) {
		const d = meta?.decoderConfig?.description;
		const video = this.tracks[0];
		if (d && video && !video.description) video.description = bytes(d);
		this.out(0, chunk);
	}
	audioOut(track, chunk, meta) {
		const t = this.tracks[track];
		const d = meta?.decoderConfig?.description;
		if (t && !t.description) t.description = d ? bytes(d) : [];
		this.out(track, chunk);
	}
	out(track, chunk) {
		const data = new Uint8Array(chunk.byteLength);
		chunk.copyTo(data);
		const frame = chunkFrame(track, chunk.type === "key", chunk.timestamp, chunk.duration ?? 0, data);
		if (this.configured) {
			this.link.sendBinary(frame);
			return;
		}
		this.early.push(frame);
		if (this.tracks.every((t) => t.description !== void 0)) {
			this.configured = true;
			this.link.send({
				type: "rec-config",
				tracks: this.tracks,
				replaySeconds: this.settings.replaySeconds
			});
			if (this.clip) this.link.send({
				type: "rec-clip",
				name: this.clip
			});
			for (const f of this.early.splice(0)) this.link.sendBinary(f);
		}
	}
};
function bytes(d) {
	if (ArrayBuffer.isView(d)) return Array.from(new Uint8Array(d.buffer, d.byteOffset, d.byteLength));
	return Array.from(new Uint8Array(d));
}
/** A marked moment for a game event: levels done or failed, steps reached. */
function momentLabel(e) {
	if (e.type === "level" && e.id && e.outcome === "done") return `${e.id} done`;
	if (e.type === "level" && e.id && e.outcome === "fail") return `${e.id} failed`;
	if (e.type === "step" && e.id) return e.id;
}
/** Calls `run` with a label for each big moment the game marks (its `retention` part). */
function marked(run) {
	return onPart("retention", (retention) => retention.onEvents((_player, events) => {
		for (const e of events) {
			const label = momentLabel(e);
			if (label) run(label);
		}
	}));
}
// kit/src/shot.ts
/**
* Pictures of the running game: at full size for Studio, small for a Scenario's tile (doc 29), so
* that Daichi never starts a second copy of the game just for a picture.
*/
/** Longest wait for the game's next frame. */
var WAIT_MS = 2e3;
/** A PNG data URL of the game now, its longest side at most `longest`; nothing when it can't be read. */
async function picture(running, longest) {
	const { hooks } = running;
	if (hooks.picture) {
		const png = await running.ask("picture");
		if (!png || !longest) return png;
		const image = new Image();
		image.src = png;
		await image.decode();
		return shrunk(image, image.naturalWidth, image.naturalHeight, longest);
	}
	const { canvas } = running;
	if (!canvas) return void 0;
	const read = () => longest ? shrunk(canvas, canvas.width, canvas.height, longest) : canvas.toDataURL("image/png");
	try {
		if (!clock.held) return await afterFrame(read);
		if (!hooks.draw) {
			const seen = afterFrame(read);
			clock.step(0);
			return await seen;
		}
		hooks.draw();
		return read();
	} catch (error) {
		console.warn("[daichi] couldn't picture the game", error);
		return;
	}
}
/** Reads the canvas right after the game drew on it: WebGL clears it before the next frame. */
function afterFrame(read) {
	return new Promise((resolve, reject) => {
		const end = (value) => {
			off();
			clock.real.clearTimeout(late);
			try {
				resolve(value());
			} catch (error) {
				reject(error);
			}
		};
		const off = clock.after(() => end(read));
		const late = clock.real.setTimeout(() => end(() => void 0), WAIT_MS);
	});
}
function shrunk(from, width, height, longest) {
	if (!width || !height) return void 0;
	const scale = Math.min(1, longest / Math.max(width, height));
	const canvas = document.createElement("canvas");
	canvas.width = Math.max(1, Math.round(width * scale));
	canvas.height = Math.max(1, Math.round(height * scale));
	canvas.getContext("2d")?.drawImage(from, 0, 0, canvas.width, canvas.height);
	return canvas.toDataURL("image/png");
}
// kit/src/capture.ts
/**
* Screenshots and video from the running game for Studio (doc 08): Daichi's Game view asks with
* `capture` (a picture) and `record` (start, pause, resume, stop, mark a clip; keep the replay).
* The picture is the canvas at full size. A clip is encoded by the machine's video chip and
* streamed to Daichi chunk by chunk (`recorder.ts`), so it's ready the moment it stops. Where the
* page can't encode video, the canvas stream is recorded with `MediaRecorder` and sent in
* one-second pieces instead.
*/
/** How often a clip's recorded piece is sent (ms). */
var PIECE_MS = 1e3;
var FPS = 60;
/** MP4 first (plays everywhere, stores take it); WebM where the browser can't record MP4. */
var TYPES = [
	"video/mp4;codecs=avc1.640028,mp4a.40.2",
	"video/mp4;codecs=avc1,mp4a.40.2",
	"video/mp4",
	"video/webm;codecs=vp9,opus",
	"video/webm;codecs=vp8,opus",
	"video/webm"
];
function mimeType() {
	if (typeof MediaRecorder === "undefined") return "";
	return TYPES.find((t) => MediaRecorder.isTypeSupported(t)) ?? "";
}
function base64(blob) {
	return blob.arrayBuffer().then((buf) => {
		const bytes = new Uint8Array(buf);
		let s = "";
		for (let i = 0; i < bytes.length; i += 32768) s += String.fromCharCode(...bytes.subarray(i, i + 32768));
		return btoa(s);
	});
}
/** Calls `run` with the scene's name when the game goes to another. */
function onScene(running, run) {
	const now = () => attempt("scene", () => running.hooks.scene?.());
	let last = now();
	return clock.after(() => {
		const scene = now();
		if (!scene || scene === last) return;
		last = scene;
		run(scene);
	});
}
/** Answers Daichi's `capture` and `record` messages for this game. */
function answerCaptures(link, running, time) {
	link.on("capture", async (msg) => {
		await running.up;
		const png = await picture(running);
		if (png) link.send({
			type: "capture-shot",
			name: msg.name,
			png
		});
		else link.send({
			type: "capture-failed",
			name: msg.name,
			error: "couldn't read the canvas"
		});
	});
	let rec;
	let starting;
	let replay = false;
	let fallback;
	let pausedByDaichi = false;
	/** The clip's name as Daichi gave it; scenes add to it when each scene gets its own clip. */
	let base = "";
	let offScene;
	const same = (a, b) => JSON.stringify({
		...a,
		replaySeconds: 0
	}) === JSON.stringify({
		...b,
		replaySeconds: 0
	}) && a.replaySeconds === b.replaySeconds;
	/** The running encoder with these settings, started (or restarted) when needed. */
	const encoder = async (settings, name) => {
		if (rec && same(rec.settings, settings)) return rec;
		if (starting) await starting;
		if (rec && same(rec.settings, settings)) return rec;
		await rec?.stop();
		rec = void 0;
		const r = new VideoRecorder(link, running, time, settings, (error) => {
			link.send({
				type: "capture-failed",
				name: r.recording ?? name,
				error
			});
			if (rec === r) rec = void 0;
		});
		starting = r.start().then((error) => {
			if (error) {
				console.debug(`[daichi] recorder: ${error}`);
				return;
			}
			rec = r;
			return r;
		});
		const out = await starting;
		starting = void 0;
		return out;
	};
	const stopAll = () => {
		offScene?.();
		offScene = void 0;
		fallback?.stop();
		rec?.stop();
		rec = void 0;
	};
	link.on("record", async (msg) => {
		const settings = {
			...DEFAULT_SETTINGS,
			...msg.settings
		};
		switch (msg.action) {
			case "start": {
				base = msg.name;
				pausedByDaichi = false;
				const r = canEncode() ? await encoder(settings, msg.name) : void 0;
				if (!r) {
					fallback?.stop();
					fallback = streamRecorder(link, running, msg.name);
					return;
				}
				r.resume();
				r.beginClip(msg.name);
				offScene?.();
				offScene = settings.clipPerScene ? onScene(running, (scene) => {
					if (!r.recording) return;
					r.endClip();
					r.beginClip(`${base}-${scene}`);
				}) : void 0;
				return;
			}
			case "stop":
				offScene?.();
				offScene = void 0;
				if (fallback) {
					fallback.stop();
					fallback = void 0;
					return;
				}
				rec?.endClip();
				if (!replay) stopAll();
				return;
			case "pause":
				pausedByDaichi = true;
				fallback?.pause();
				if (rec?.recording) rec.pause();
				return;
			case "resume":
				pausedByDaichi = false;
				if (document.hidden) return;
				fallback?.resume();
				rec?.resume();
				return;
			case "mark":
				rec?.mark(msg.label ?? "Moment");
				return;
			case "replay":
				replay = settings.replaySeconds > 0;
				if (replay) {
					if (!rec?.recording && canEncode()) await encoder(settings, msg.name);
				} else if (!rec?.recording) stopAll();
				return;
		}
	});
	document.addEventListener("visibilitychange", () => {
		if (document.hidden) {
			rec?.pause();
			fallback?.pause();
		} else if (!pausedByDaichi) {
			rec?.resume();
			fallback?.resume();
		}
	});
	window.addEventListener("pagehide", stopAll);
}
/** With `MediaRecorder`: the canvas's stream, in one-second pieces. */
function streamRecorder(link, running, name) {
	const { canvas } = running;
	const type = mimeType();
	if (!canvas || !type || typeof canvas.captureStream !== "function") {
		link.send({
			type: "capture-failed",
			name,
			error: "this browser can't record the game"
		});
		return;
	}
	const stream = canvas.captureStream(FPS);
	for (const t of sound.stream()?.getAudioTracks() ?? []) stream.addTrack(t);
	const r = new MediaRecorder(stream, {
		mimeType: type,
		videoBitsPerSecond: 8e6
	});
	let sending = Promise.resolve();
	let seq = 0;
	const ext = type.startsWith("video/mp4") ? "mp4" : "webm";
	r.ondataavailable = (e) => {
		if (e.data.size === 0) return;
		const n = seq++;
		sending = sending.then(() => base64(e.data).then((data) => link.send({
			type: "record-piece",
			name,
			seq: n,
			ext,
			data
		})));
	};
	r.onstop = () => {
		for (const t of stream.getVideoTracks()) t.stop();
		sending = sending.then(() => link.send({
			type: "record-end",
			name
		}));
	};
	r.start(PIECE_MS);
	return {
		stop: () => {
			if (r.state !== "inactive") r.stop();
		},
		pause: () => {
			if (r.state === "recording") r.pause();
		},
		resume: () => {
			if (r.state === "paused") r.resume();
		}
	};
}
// kit/src/check.ts
/** How long a Scenario without a take runs, after its `run` settles, before the shot. */
var SCENARIO_MS = 3e3;
/** Time for the last frame of a take to settle before the shot. */
var SETTLE_MS$1 = 500;
function installCheck(scenarios, running) {
	let booted = false;
	let result = null;
	running.up.then(() => requestAnimationFrame(() => booted = true));
	const run = async ({ scenario, take, ms }) => {
		await scenarios.loaded;
		if (!scenarios.has(scenario)) {
			result = {
				happened: [],
				missing: true
			};
			return;
		}
		let traced;
		const off = trace.onTrace((t) => {
			if (t.id === scenario) traced = t;
		});
		await scenarios.run(scenario).catch((error) => console.error(`[daichi] scenario "${scenario}" failed`, error));
		if (take) replay(take);
		const length = (take?.ms ?? ms ?? SCENARIO_MS) + SETTLE_MS$1;
		const until = performance.now() + length + TRACE_TAIL_MS + 500;
		const finish = () => {
			if (!traced && performance.now() < until) {
				setTimeout(finish, 100);
				return;
			}
			off();
			result = {
				happened: happened.list.slice(),
				...traced ? { trace: traced } : {}
			};
		};
		setTimeout(finish, length);
	};
	globalThis.__daichiCheck = {
		ready: () => booted,
		start(input) {
			result = null;
			const seed = input.take?.seed ?? 1;
			seedMath(seed);
			running.hooks.seed?.(seed);
			happened.reset();
			played.reset();
			run(input);
		},
		result: () => result,
		played: () => played.list.slice(),
		frame: () => attempt("numbers", () => running.hooks.numbers?.()) ?? null
	};
}
// kit/src/editing.ts
var TOOLS = {
	q: "hand",
	w: "move",
	e: "rotate",
	r: "scale",
	t: "rect"
};
/** How far (px) a press may wander and still be a click. */
var CLICK_SLOP = 4;
/** Everything the user does that could reach the game. */
var INPUT = [
	...[
		"keydown",
		"keyup",
		"keypress",
		"wheel",
		"contextmenu",
		"click",
		"dblclick",
		"auxclick"
	],
	...[
		"pointerdown",
		"pointermove",
		"pointerup",
		"pointercancel"
	],
	...[
		"mousedown",
		"mousemove",
		"mouseup",
		"touchstart",
		"touchmove",
		"touchend",
		"touchcancel"
	]
];
var isTyping = (e) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement;
var Editing = class {
	link;
	page;
	running;
	time;
	look_;
	on = false;
	editor;
	/** Counts the editors asked for: only the newest stays. */
	asked = 0;
	over;
	tool = "move";
	options = { space: "world" };
	grid;
	/** The space key is down: the hand, for as long. */
	space = false;
	/** Changes Daichi doesn't have yet, by file, and the undo step they belong to. */
	unsent = /* @__PURE__ */ new Map();
	refreshing = false;
	edits = 0;
	canWrite;
	constructor(link, page, running, time, look_) {
		this.link = link;
		this.page = page;
		this.running = running;
		this.time = time;
		this.look_ = look_;
		for (const type of INPUT) addEventListener(type, this.keepFromGame, true);
		running.onReady(() => {
			if (this.on) this.start();
		});
		page.onChange(() => this.look());
		link.on("select", ({ id }) => this.selected(id));
		link.on("writable", (m) => {
			this.canWrite = m;
			this.look();
		});
		link.on("pick", async ({ x, y }) => this.choose(this.inCanvas({
			x,
			y
		})));
		link.on("tool", ({ tool, snap, space }) => {
			this.tool = tool;
			if (snap !== void 0) this.options.snap = snap;
			if (space) this.options.space = space;
			this.editor?.tool(tool, this.options);
			this.look();
		});
		link.on("grid", ({ show }) => {
			this.grid = show;
			this.editor?.grid?.(show);
			this.look();
		});
		link.on("focus", ({ id }) => this.focus(id));
		link.on("drop", ({ actor, x, y }) => {
			this.editor?.drop?.(actor, this.inCanvas({
				x,
				y
			}));
			this.look();
		});
	}
	/** From now on the picture is edited, not played. */
	begin() {
		this.on = true;
		if (!this.page.alone) this.time.edit();
		this.start();
	}
	async start() {
		const turn = ++this.asked;
		this.editor?.close?.();
		this.editor = void 0;
		this.surface();
		const editor = await this.running.ask("editor", this);
		if (turn !== this.asked) {
			editor?.close?.();
			return;
		}
		this.editor = editor;
		editor?.tool(this.tool, this.options);
		if (this.grid !== void 0) editor?.grid?.(this.grid);
		editor?.select(this.look_.selected);
		this.look();
	}
	surface() {
		if (!this.over) {
			this.over = document.createElement("div");
			this.over.tabIndex = -1;
			this.over.style.cssText = "position:fixed;z-index:2147483647;outline:none;touch-action:none;user-select:none";
			document.body.append(this.over);
			this.listen(this.over);
			const place = () => {
				this.place();
				this.look();
			};
			addEventListener("resize", place);
			new ResizeObserver(place).observe(document.documentElement);
		}
		this.place();
		return this.over;
	}
	select(id) {
		this.look_.select(id);
		this.link.send({
			type: "select",
			id
		});
	}
	edit(file, group = `drag-${++this.edits}-${Date.now().toString(36)}`) {
		const { page } = this;
		let late = false;
		page.hold(file, true);
		return {
			change: (ops, shown) => {
				if (shown) {
					late = true;
					page.note(file, ops);
				} else page.patch(file, ops, { force: true });
				this.queue(file, ops, group);
				this.look();
			},
			end: () => {
				this.flush();
				page.hold(file, false);
				if (late) page.reload({ [file]: page.fileJson(file) });
				this.look();
			}
		};
	}
	async code(edit) {
		const { id, site, changes } = edit;
		let write;
		if (this.running.hooks.write) {
			await this.set(site, Object.fromEntries(changes.map((c) => [c.prop, c.after])));
			const keys = changes.map((c) => c.prop);
			write = await this.running.ask("write", id, keys);
		}
		this.link.send({
			type: "code-edit",
			...edit,
			...write !== void 0 && { write }
		});
		this.look();
	}
	/** Changes every thing made at a place in the game's files, or `only` one of them. */
	async set(site, values, only) {
		for (const { id, source } of this.look_.things) if ("code" in source && source.code === site && (!only || only === id)) for (const [key, value] of Object.entries(values)) await this.running.ask("set", id, key, value);
		this.look();
	}
	writable(id) {
		return this.canWrite?.id === id ? this.canWrite.keys : void 0;
	}
	/** At most once in each of the page's frames. */
	look() {
		if (this.refreshing) return;
		this.refreshing = true;
		clock.real.requestAnimationFrame(() => {
			this.refreshing = false;
			this.flush();
			this.time.draw().then(() => this.look_.now());
		});
	}
	/** Ops set whole values, so only the newest of each counts, in the order they came. */
	queue(file, ops, group) {
		const waiting = this.unsent.get(file);
		if (waiting && waiting.group !== group) this.flush();
		const queued = this.unsent.get(file) ?? {
			group,
			ops: /* @__PURE__ */ new Map()
		};
		this.unsent.set(file, queued);
		for (const op of ops) {
			queued.ops.delete(op.path);
			queued.ops.set(op.path, op);
		}
	}
	flush() {
		for (const [file, { group, ops }] of this.unsent) this.link.send({
			type: "patch",
			file,
			ops: [...ops.values()],
			group
		});
		this.unsent.clear();
	}
	/** While the game stands still or is edited, nothing the user does reaches it. */
	keepFromGame = (e) => {
		if (!e.isTrusted || !(this.on || this.time.still)) return;
		if (this.on && e instanceof KeyboardEvent && !isTyping(e) && this.key(e)) {
			e.preventDefault();
			e.stopImmediatePropagation();
			return;
		}
		if (!(this.over && e.composedPath().includes(this.over))) e.stopImmediatePropagation();
	};
	/** Whether the key is one of Daichi's own. */
	key(e) {
		const key = e.key.toLowerCase();
		if (e.code === "Space" && this.page.mode.edit) {
			this.space = e.type === "keydown";
			this.showHand();
			return true;
		}
		if (e.type !== "keydown") return false;
		if (e.ctrlKey || e.metaKey) {
			if (key !== "z" && key !== "y") return false;
			this.link.send({
				type: "command",
				name: key === "y" || e.shiftKey ? "redo" : "undo"
			});
			return true;
		}
		const tool = TOOLS[key];
		if (tool || key === "x") {
			if (tool) this.tool = tool;
			else this.options.space = this.options.space === "world" ? "local" : "world";
			this.editor?.tool(this.tool, this.options);
			this.link.send({
				type: "tool",
				tool: this.tool,
				space: this.options.space
			});
			this.showHand();
			this.look();
			return true;
		}
		if (key === "f" && this.look_.selected) {
			this.focus(this.look_.selected);
			return true;
		}
		if (key === "escape") {
			this.selected(null);
			this.link.send({
				type: "select",
				id: null
			});
			return true;
		}
		return false;
	}
	listen(over) {
		for (const type of INPUT) over.addEventListener(type, (e) => e.stopPropagation());
		over.addEventListener("contextmenu", (e) => e.preventDefault());
		over.addEventListener("pointerdown", () => over.focus({ preventScroll: true }), true);
		if (this.page.mode.edit) this.moveStage(over);
		let press;
		over.addEventListener("pointerdown", (e) => {
			press = e.button === 0 ? e : void 0;
		});
		over.addEventListener("pointerup", (e) => {
			const from = press;
			press = void 0;
			if (!from || from.defaultPrevented) return;
			if (Math.hypot(e.clientX - from.clientX, e.clientY - from.clientY) > CLICK_SLOP) return;
			this.choose(this.inCanvas({
				x: e.clientX,
				y: e.clientY
			}));
		});
	}
	async choose(at) {
		const id = await this.look_.pick(at) ?? null;
		this.selected(id);
		this.link.send({
			type: "select",
			id
		});
	}
	selected(id) {
		this.editor?.select(id);
		this.look_.select(id);
		this.look();
	}
	focus(id) {
		if (this.page.mode.edit) this.toStage({ frame: true });
		else this.editor?.focus?.(id);
		this.look();
	}
	get hand() {
		return this.space || this.tool === "hand";
	}
	showHand() {
		if (this.over && this.page.mode.edit) this.over.style.cursor = this.hand ? "grab" : "";
	}
	/** The wheel, the hand and the other mouse buttons move and zoom the stage. */
	moveStage(over) {
		let from;
		const listen = (type, run) => over.addEventListener(type, (e) => {
			if (run(e)) e.stopImmediatePropagation();
		}, {
			capture: true,
			passive: false
		});
		listen("wheel", (e) => {
			e.preventDefault();
			if (e.shiftKey && !e.ctrlKey && !e.metaKey) this.toStage({ pan: [-e.deltaX, -e.deltaY] });
			else this.toStage({
				zoom: Math.exp(-e.deltaY * .0015),
				at: [e.clientX, e.clientY]
			});
			return true;
		});
		listen("pointerdown", (e) => {
			if (!this.hand && e.button === 0) return false;
			over.setPointerCapture(e.pointerId);
			over.style.cursor = "grabbing";
			from = {
				x: e.clientX,
				y: e.clientY
			};
			return true;
		});
		listen("pointermove", (e) => {
			if (from) {
				this.toStage({ pan: [e.clientX - from.x, e.clientY - from.y] });
				from = {
					x: e.clientX,
					y: e.clientY
				};
			}
			return this.hand || from !== void 0;
		});
		listen("pointerup", () => {
			if (!from) return false;
			from = void 0;
			this.showHand();
			return true;
		});
	}
	toStage(view) {
		window.parent.postMessage({
			type: "daichi-stage",
			...view
		}, "*");
	}
	inCanvas({ x, y }) {
		const { corner } = this.running;
		return {
			x: x - corner.x,
			y: y - corner.y
		};
	}
	place() {
		if (!this.over) return;
		const { canvas } = this.running;
		const { left, top, width, height } = (canvas ?? document.documentElement).getBoundingClientRect();
		Object.assign(this.over.style, {
			left: `${left}px`,
			top: `${top}px`,
			width: `${width}px`,
			height: `${height}px`
		});
	}
};
// kit/src/inPlace.ts
var holds = (v) => typeof v === "object" && v !== null;
/** Makes `old` say what `now` says, and keeps every object in it: the game may hold any of them. */
function putInto(old, now) {
	const [to, from] = [old, now];
	if (Array.isArray(old) && Array.isArray(now)) old.length = now.length;
	for (const key of Object.keys(to)) if (!(key in from)) delete to[key];
	for (const [key, value] of Object.entries(from)) {
		const was = to[key];
		if (holds(was) && holds(value) && Array.isArray(was) === Array.isArray(value)) putInto(was, value);
		else to[key] = structuredClone(value);
	}
}
// kit/src/names.ts
/**
* `folder`: where the page is in the project (`client/`, or empty). `project`: the project's folder
* as the page's server serves it (`/@fs/home/me/game`), empty when that is the page's own folder.
*/
function namesIn(folder, project) {
	/** Daichi's name for one of the page's content files. */
	const toDaichi = (file) => `/${folder}${file.slice(1)}`;
	return {
		toDaichi,
		/** The page's name for a content file Daichi names. */
		toPage: (file) => file.startsWith(`/${folder}`) ? `/${file.slice(folder.length + 1)}` : file,
		/** An issue with its file as Daichi names it. */
		issue: (issue) => issue.file ? {
			...issue,
			file: toDaichi(issue.file)
		} : issue,
		/** The project's file at a served URL (`client/src/Level.ts`), if it is one. */
		served: (url) => {
			const path = decodeURI(url.replace(/^https?:\/\/[^/]+/, ""));
			if (!path.startsWith("/@fs/")) return folder + path.replace(/^\/+/, "");
			return project && path.startsWith(`${project}/`) ? path.slice(project.length + 1) : void 0;
		}
	};
}
var names = namesIn((typeof document === "undefined" ? null : document.querySelector("script[data-daichi-folder]"))?.dataset.daichiFolder ?? "", decodeURI(new URL(import.meta.url).pathname).split("/.daichi/local/")[0] ?? "");
// kit/src/link.ts
/**
* The connection between the running page and Daichi (doc 04): JSON over a WebSocket at the
* address Daichi opened the page with (`?daichiLink=`). What the page says is either how something
* is (`tell`), which Daichi hears again when it comes back, or something that happened (`send`).
* A page without an address has nobody to talk to, and everything here does nothing.
*/
/** What the page says, with its files as Daichi names them. */
function toDaichi(msg) {
	switch (msg.type) {
		case "tree": return {
			...msg,
			nodes: msg.nodes.map((n) => "file" in n.source ? {
				...n,
				source: {
					...n.source,
					file: names.toDaichi(n.source.file)
				}
			} : n)
		};
		case "patch": return {
			...msg,
			file: names.toDaichi(msg.file)
		};
		case "issues": return {
			...msg,
			issues: msg.issues.map(names.issue)
		};
		default: return msg;
	}
}
/** What Daichi says, with the files as the page names them. */
function toPage(msg) {
	switch (msg.type) {
		case "patch": return {
			...msg,
			file: names.toPage(msg.file)
		};
		case "reload": return {
			...msg,
			files: Object.fromEntries(Object.entries(msg.files).map(([file, json]) => [names.toPage(file), json]))
		};
		default: return msg;
	}
}
/** Set by every `Link`: how the engines' test tells a joined page, and a build without the kit. */
var LINK_MARKER = "__daichi_live_link__";
/** Most events kept while Daichi is away. */
var QUEUE = 500;
var LONGEST_WAIT_MS = 5e3;
var Link = class {
	url;
	ws;
	/** What Daichi knows, by kind, in the order it was first told: the hello comes first. */
	told = /* @__PURE__ */ new Map();
	queue = [];
	handlers = /* @__PURE__ */ new Map();
	retry = 0;
	constructor(url) {
		this.url = url;
		if (!url) return;
		globalThis[LINK_MARKER] = true;
		this.connect(url);
	}
	connect(url) {
		const ws = new WebSocket(url);
		this.ws = ws;
		ws.onopen = () => {
			this.retry = 0;
			for (const text of [...this.told.values(), ...this.queue.splice(0)]) ws.send(text);
		};
		ws.onmessage = (e) => {
			const msg = toPage(JSON.parse(String(e.data)));
			for (const h of this.handlers.get(msg.type) ?? []) h(msg);
		};
		ws.onclose = () => {
			const wait = Math.min(LONGEST_WAIT_MS, 250 * 2 ** this.retry++);
			clock.real.setTimeout(() => this.connect(url), wait);
		};
	}
	get open() {
		return this.ws?.readyState === WebSocket.OPEN;
	}
	/** How something is now. Goes out when it differs from what Daichi knows. */
	tell(state) {
		if (!this.url) return;
		const text = JSON.stringify(toDaichi(state));
		if (this.told.get(state.type) === text) return;
		this.told.set(state.type, text);
		if (this.open) this.ws?.send(text);
	}
	/** Something that happened. */
	send(event) {
		if (!this.url) return;
		const text = JSON.stringify(toDaichi(event));
		if (this.open) this.ws?.send(text);
		else if (this.queue.length < QUEUE) this.queue.push(text);
	}
	/** A binary frame (an encoded video or sound chunk for Studio); dropped while not connected. */
	sendBinary(bytes) {
		if (this.open) this.ws?.send(bytes);
	}
	on(type, handler) {
		const set = this.handlers.get(type) ?? /* @__PURE__ */ new Set();
		set.add(handler);
		this.handlers.set(type, set);
	}
};
// kit/src/list.ts
/** `Level.ts:9` for `src/scenes/Level.ts:9:14`. One made in a file of the engine's has no line. */
var line = (code) => /([^/]+:\d+):\d+$/.exec(code)?.[1];
function listOf(things) {
	const nodes = things.map(({ type = "", visible = true, source = { code: "" }, ...thing }) => ({
		...thing,
		type,
		visible,
		source
	}));
	/** What each line of code made, apart from the parts of something else. */
	const made = /* @__PURE__ */ new Map();
	for (const node of nodes) {
		if (!("code" in node.source) || node.parent !== void 0 || !node.source.code) continue;
		const { code } = node.source;
		made.set(code, [...made.get(code) ?? [], node]);
	}
	const list = [];
	for (const node of nodes) {
		const code = "code" in node.source ? node.source.code : "";
		const together = node.parent === void 0 ? made.get(code) ?? [] : [];
		const at = line(code);
		const name = at ? `${at} · ${node.name}` : node.name;
		if (together.length < 2) {
			list.push({
				...node,
				name
			});
			continue;
		}
		const parent = `site:${code}`;
		if (node === together[0]) list.push({
			id: parent,
			name: `${name} ×${together.length}`,
			type: "site",
			source: { code },
			visible: true
		});
		list.push({
			...node,
			name: `${node.name} #${together.indexOf(node) + 1}`,
			parent
		});
	}
	return list;
}
// runtime/src/content/lint.ts
function lintLayout(nodes, _screen) {
	const issues = [];
	for (const n of nodes) {
		if (!n.visible) continue;
		if (n.type === "stack" && n.overflow) issues.push({
			code: "stack.overflow",
			node: n.trail,
			severity: "warning",
			message: `items run ${n.overflowBy ?? 0} px past the stack; make it scroll, fit fewer, or grow it`
		});
	}
	return issues;
}
// kit/src/screens.ts
/**
* The screens of the game's content files that are open now, in every engine the same: their parts
* in the list, their outlines, clicking on them, and the layout check.
*/
/** The id of a screen's part in the list. */
function partId(screen, trail) {
	return `ui:${screen}/${trail}`;
}
/** The file a part is written in: the actor's it came from, else the screen's own. */
function partFile(content, screen, part) {
	return part.actor ? fileOf(content, "actor", part.actor) : fileOf(content, "layout", screen);
}
function partsOf(screens, content) {
	return screens.flatMap((s) => s.parts().map((p) => {
		const file = partFile(content, s.id, p);
		return {
			id: partId(s.id, p.trail),
			name: p.name,
			type: p.type,
			...p.parent !== void 0 ? { parent: partId(s.id, p.parent) } : {},
			source: p.pointer !== void 0 ? {
				file,
				pointer: p.pointer
			} : { code: `repeat in ${names.toDaichi(file)}` },
			visible: p.visible
		};
	}));
}
function rectsOf(screens, only) {
	const out = {};
	for (const s of screens) for (const p of s.parts()) {
		const id = partId(s.id, p.trail);
		if (!p.visible || only && !only.includes(id)) continue;
		const rect = s.rect(p.trail);
		if (rect) out[id] = rect;
	}
	return out;
}
function lintOf(screens) {
	return screens.flatMap((s) => lintLayout(s.parts(), s.size).map((i) => ({
		...i,
		node: partId(s.id, i.node)
	})));
}
/**
* The part under a point: the one in front that shows something. A group is only a box around
* others, so it is given apart: whatever else is there wins.
*/
function partAt(screens, { x, y }) {
	const out = {};
	for (const s of screens.toReversed()) for (const p of s.parts().toReversed()) {
		const r = p.visible ? s.rect(p.trail) : void 0;
		if (!r || x < r.x || y < r.y || x > r.x + r.w || y > r.y + r.h) continue;
		if (p.type === "group" || p.type === "stack") out.group ??= partId(s.id, p.trail);
		else return {
			...out,
			part: partId(s.id, p.trail)
		};
	}
	return out;
}
// kit/src/look.ts
/**
* Looks at what is in the game now and tells Daichi: the list, outlines, layout warnings, issues,
* Scenarios, live numbers and the selected thing's values. It looks a few times a second, and right
* after an edit, a step or a pause; `Link.tell` sends only what changed.
*/
var LOOK_MS = 250;
/** To a hundredth of a pixel: less is noise. */
var round = (v) => Math.round(v * 100) / 100;
var Look = class {
	link;
	page;
	running;
	time;
	scenarios;
	watches;
	/** What is in the game, as last looked. */
	things = [];
	selected = null;
	/** The Scenario that Scene view edits, once the game stands still on it; "" at its own start. */
	edited;
	/** Daichi draws every outline, also while the game runs. */
	all = false;
	/** Parts of screens with a layout warning: Daichi marks them. */
	marked = [];
	looking;
	next;
	outlining = false;
	constructor(link, page, running, time, scenarios, watches) {
		this.link = link;
		this.page = page;
		this.running = running;
		this.time = time;
		this.scenarios = scenarios;
		this.watches = watches;
		link.on("outlines", (m) => {
			this.all = m.all;
			this.now();
		});
		running.onReady(() => void this.now());
		clock.real.setInterval(() => {
			if (!this.looking) this.now();
		}, LOOK_MS);
		clock.after(() => {
			if (!clock.held && !this.outlining) this.outline();
		});
	}
	/** Looks once more, after what happens now. */
	now() {
		this.next ??= Promise.resolve(this.looking).then(() => {
			this.next = void 0;
			this.looking = this.look().finally(() => {
				this.looking = void 0;
			});
			return this.looking;
		});
		return this.next;
	}
	select(id) {
		this.selected = id;
		this.now();
	}
	/** What a click at a point of the picture means. */
	async pick({ x, y }) {
		const { part, group } = partAt(this.screens(), {
			x,
			y
		});
		return part ?? await this.running.ask("pick", x, y) ?? group;
	}
	screens() {
		const { content } = this.running.hooks;
		return attempt("content.screens", () => content?.screens()) ?? [];
	}
	async look() {
		const { link, page } = this;
		link.tell({
			type: "scenarios",
			scenarios: this.scenarios.list()
		});
		link.tell({
			type: "watch",
			...await this.watches.now()
		});
		link.tell({
			type: "issues",
			issues: page.issues()
		});
		const screens = this.screens();
		const things = await this.running.ask("tree") ?? [];
		this.things = [...partsOf(screens, page.content), ...listOf(things)];
		link.tell({
			type: "tree",
			nodes: [...this.things]
		});
		const lint = lintOf(screens);
		this.marked = lint.map((i) => i.node);
		link.tell({
			type: "lint",
			issues: lint
		});
		await this.outline();
		const scene = attempt("scene", () => this.running.hooks.scene?.());
		link.tell({
			type: "status",
			up: this.running.isUp,
			...scene ? { scene } : {},
			layouts: screens.map((s) => s.id),
			paused: this.time.still,
			...this.edited !== void 0 && { scenario: this.edited }
		});
		await this.values();
	}
	/** Every outline while the game stands still, or shows one file alone; else what Daichi draws. */
	async outline() {
		const only = this.all || this.time.still || this.page.alone ? void 0 : [...this.selected ? [this.selected] : [], ...this.marked];
		this.outlining = true;
		const rects = only?.length === 0 ? {} : {
			...rectsOf(this.screens(), only),
			...await this.running.ask("rects", only)
		};
		this.outlining = false;
		const { x, y } = this.running.corner;
		this.link.tell({
			type: "rects",
			rects: Object.fromEntries(Object.entries(rects).map(([id, r]) => [id, {
				x: round(x + r.x),
				y: round(y + r.y),
				w: round(r.w),
				h: round(r.h)
			}]))
		});
	}
	/** The values of the selected thing, when code made it: a content file's are in the file. */
	async values() {
		const thing = this.things.find((t) => t.id === this.selected);
		const fields = thing && "code" in thing.source ? await this.running.ask("props", thing.id) : void 0;
		this.link.tell({
			type: "props",
			id: fields && thing ? thing.id : null,
			fields: fields ?? []
		});
	}
};
// kit/src/open.ts
/** Longest a Scenario may take: more than its own waits, which say better what they waited for. */
var LONGEST_MS = 4e4;
/** Longest it may take in the running game before a fresh page is tried. */
var SWITCH_MS = 8e3;
/** Longest wait for what it shows to finish coming in, and the wait where the engine can't say. */
var SETTLE_MS = 4e3;
var UNSEEN_MS = 600;
/** Frames in a row with nothing moving. */
var STILL_FRAMES = 3;
var frame = () => new Promise((done) => requestAnimationFrame(() => done()));
var Opener = class {
	link;
	page;
	running;
	time;
	scenarios;
	look;
	editing;
	recorder;
	unseed;
	seed = 0;
	stopReplay;
	/** Counts what was asked for: only the newest goes on. */
	turn = 0;
	/** Lets go of the one that is on its way: another was asked for. */
	leave = () => {};
	constructor(link, page, running, time, scenarios, look, editing) {
		this.link = link;
		this.page = page;
		this.running = running;
		this.time = time;
		this.scenarios = scenarios;
		this.look = look;
		this.editing = editing;
		this.recorder = new Recorder((n) => {
			this.unseed?.();
			this.unseed = seedMath(n);
			this.seed = n;
			running.hooks.seed?.(n);
		});
		this.recorder.start(null);
		running.onReady(() => running.ask("seed", this.seed));
		link.on("take", () => link.send({
			type: "take",
			take: this.recorder.current()
		}));
	}
	/**
	* The Scenario in the page's address. Without one the game just plays, or, for Scene view, stands
	* still as soon as it shows something.
	*/
	async address() {
		const { scenario, inputs, edit } = this.page.mode;
		if (!scenario && !edit) return;
		if (!await this.open(scenario, inputs, LONGEST_MS) || !edit) return;
		this.look.edited = scenario ?? "";
		this.editing.begin();
	}
	/**
	* A pick opens in the running game. Where the game is now may not let that happen, so when it
	* fails here the page loads again on it, and says how it went. The page's address says what was
	* picked: whatever loads the page again comes back here.
	*/
	async pick(id, inputs) {
		const url = new URL(location.href);
		url.searchParams.set("scenario", id);
		if (inputs) url.searchParams.set("inputs", JSON.stringify(inputs));
		else url.searchParams.delete("inputs");
		history.replaceState(null, "", url);
		await this.open(id, inputs, SWITCH_MS, () => location.reload());
	}
	/** Plays a take again: its Scenario, its random numbers, and what the player did in it. */
	async play(take) {
		await this.running.up;
		this.start(take.scenario, take.seed);
		if (take.scenario) this.run(take.scenario, void 0, LONGEST_MS);
		this.stopReplay = replay(take);
	}
	/** From here on what the player does belongs to `scenario`. */
	start(scenario, seed) {
		this.stopReplay?.();
		this.stopReplay = void 0;
		this.recorder.start(scenario, seed);
	}
	/**
	* Whether it is there; without an `id`, the game's own start. `instead` runs when it isn't, and
	* nobody asked for another since.
	*/
	async open(id, inputs, longest, instead) {
		const turn = ++this.turn;
		this.leave();
		const left = new Promise((done) => {
			this.leave = () => done(false);
		});
		this.start(id ?? null);
		const there = async () => {
			const reason = await this.run(id, inputs, longest);
			if (turn !== this.turn) return false;
			if (reason !== void 0 && instead && id && this.scenarios.has(id)) {
				instead();
				return false;
			}
			this.link.send({
				type: "scenario-done",
				id: id ?? "",
				ok: reason === void 0,
				...reason === void 0 ? {} : { reason }
			});
			if (reason !== void 0) return false;
			await this.settle();
			if (turn !== this.turn) return false;
			const png = id && await picture(this.running, 480);
			if (png) this.link.send({
				type: "scenario-shot",
				id,
				png
			});
			return turn === this.turn;
		};
		return this.time.runUntil(() => Promise.race([there(), left]));
	}
	/** Runs it; what comes back is why it isn't there. */
	async run(id, inputs, longest) {
		let late;
		let over = false;
		let what = "the game didn't start";
		const tooLong = new Promise((_, fail) => {
			late = clock.real.setTimeout(() => fail(/* @__PURE__ */ new Error(`${what} within ${longest / 1e3} s`)), longest);
		});
		const run = async () => {
			await this.running.up;
			what = id ? "it wasn't there" : "nothing was in the game";
			if (id) await this.scenarios.run(id, inputs);
			else await this.something(() => over);
		};
		try {
			await Promise.race([run(), tooLong]);
			return;
		} catch (error) {
			console.error(`[daichi] ${id ? `scenario "${id}"` : "the game's start"} failed`, error);
			return error instanceof Error ? error.message : String(error);
		} finally {
			over = true;
			clock.real.clearTimeout(late);
		}
	}
	/** Waits until the game shows something, where the engine can say what is in it. */
	async something(over) {
		while (this.running.hooks.tree && this.look.things.length === 0 && !over()) {
			await frame();
			await this.look.now();
		}
	}
	/** Waits until what it shows has finished coming in: a screen still sliding in would stop halfway. */
	async settle() {
		const start = performance.now();
		const passed = () => performance.now() - start;
		if (!this.running.hooks.busy) {
			while (passed() < UNSEEN_MS) await frame();
			return;
		}
		for (let still = 0; still < STILL_FRAMES && passed() < SETTLE_MS;) {
			await frame();
			still = await this.running.ask("busy") ? 0 : still + 1;
		}
	}
};
// runtime/src/content/patch.ts
function parsePointer(pointer) {
	if (pointer === "") return [];
	if (!pointer.startsWith("/")) throw new Error(`bad JSON pointer ${JSON.stringify(pointer)}`);
	return pointer.slice(1).split("/").map((p) => p.replace(/~1/g, "/").replace(/~0/g, "~"));
}
function get(doc, keys) {
	let v = doc;
	for (const k of keys) if (Array.isArray(v)) v = v[Number(k)];
	else if (v && typeof v === "object") v = v[k];
	else return void 0;
	return v;
}
function container(doc, keys) {
	const parent = get(doc, keys.slice(0, -1));
	const key = keys[keys.length - 1];
	if (parent === void 0 || parent === null || typeof parent !== "object" || key === void 0) throw new Error(`no parent for /${keys.join("/")}`);
	return {
		parent,
		key
	};
}
function put(doc, keys, value, insert) {
	if (keys.length === 0) return value;
	const { parent, key } = container(doc, keys);
	if (Array.isArray(parent)) {
		const i = key === "-" ? parent.length : Number(key);
		if (!Number.isInteger(i) || i < 0 || i > parent.length) throw new Error(`bad index ${key}`);
		if (insert) parent.splice(i, 0, value);
		else parent[i] = value;
	} else parent[key] = value;
	return doc;
}
function del(doc, keys) {
	const { parent, key } = container(doc, keys);
	if (Array.isArray(parent)) return parent.splice(Number(key), 1)[0];
	const o = parent;
	const v = o[key];
	delete o[key];
	return v;
}
/** Applies `ops` to a copy of `doc` and returns it. Throws on a bad op (nothing is changed). */
function applyPatch(doc, ops) {
	let out = structuredClone(doc);
	for (const op of ops) {
		const keys = parsePointer(op.path);
		switch (op.op) {
			case "add":
				out = put(out, keys, structuredClone(op.value), true);
				break;
			case "replace":
				if (keys.length > 0 && get(out, keys) === void 0) throw new Error(`nothing at ${op.path}`);
				out = put(out, keys, structuredClone(op.value), false);
				break;
			case "remove":
				del(out, keys);
				break;
			case "move": {
				const v = del(out, parsePointer(op.from));
				if (v === void 0) throw new Error(`nothing at ${op.from}`);
				out = put(out, keys, v, true);
				break;
			}
			case "copy": {
				const v = get(out, parsePointer(op.from));
				if (v === void 0) throw new Error(`nothing at ${op.from}`);
				out = put(out, keys, structuredClone(v), true);
				break;
			}
			case "test": if (JSON.stringify(get(out, keys)) !== JSON.stringify(op.value)) throw new Error(`test failed at ${op.path}`);
		}
	}
	return out;
}
// runtime/src/content/states.ts
var MAX_REPEAT = 500;
var MAX_DEPTH$1 = 16;
function parseRepeat(s) {
	if (!s.startsWith("@repeat(")) return null;
	const m = /^@repeat\(([^,]*),(.*)\)$/.exec(s);
	if (!m) return { error: "expected @repeat(n, path)" };
	const n = (m[1] ?? "").trim();
	const path = (m[2] ?? "").trim();
	if (!/^\d+$/.test(n)) return { error: `${JSON.stringify(n)} is not a count` };
	const count = Number(n);
	if (count > MAX_REPEAT) return { error: `at most ${MAX_REPEAT} copies` };
	if (!path) return { error: "missing path" };
	return {
		count,
		path
	};
}
function lookup(states, path) {
	const parts = path.replace(/\[/g, ".").replace(/\]/g, "").split(".").filter(Boolean);
	let v = states;
	for (const key of parts) if (Array.isArray(v)) v = v[Number(key)];
	else if (v && typeof v === "object") v = v[key];
	else return void 0;
	return v;
}
/** Expands every `@repeat` in a states file. Keys starting with `$` are dropped. */
function expandStates(states) {
	if (!states) return {};
	const expand = (value, depth) => {
		if (typeof value === "string") {
			const parsed = parseRepeat(value);
			if (!parsed || "error" in parsed || depth >= MAX_DEPTH$1) return value;
			const target = lookup(states, parsed.path);
			if (target === void 0) return value;
			const item = expand(target, depth + 1);
			if (item === target && typeof target === "string" && parseRepeat(target)) return value;
			return Array.from({ length: parsed.count }, () => item);
		}
		if (Array.isArray(value)) return value.map((v) => expand(v, depth));
		if (value && typeof value === "object") return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, expand(v, depth)]));
		return value;
	};
	const out = {};
	for (const [name, value] of Object.entries(states)) if (!name.startsWith("$")) out[name] = expand(value, 0);
	return out;
}
// runtime/src/content/ids.ts
/** Edit distance, for "did you mean". */
function distance(a, b) {
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const cur = [i];
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
		}
		prev = cur;
	}
	return prev[b.length] ?? 0;
}
/** The id closest to `id`, when one is close enough to be a typo. */
function closest(id, ids) {
	let best;
	let bestD = Math.max(2, Math.floor(id.length / 3)) + 1;
	for (const c of ids) {
		const d = distance(id.toLowerCase(), c.toLowerCase());
		if (d < bestD) {
			best = c;
			bestD = d;
		}
	}
	return best;
}
/** `; did you mean "hero"?` for a missed id (`heor`), or nothing when none is close. */
function didYouMean(id, ids) {
	const c = closest(id, ids);
	return c ? `; did you mean "${c}"?` : "";
}
// runtime/src/content/layout.ts
var MAX_DEPTH = 12;
/**
* Every `bind` name a layout can fire: its own nodes, the actors it places, and the
* templates its `repeat`s build (so binds on list rows count before the list has items).
*/
function layoutBinds(layout, actors) {
	const binds = /* @__PURE__ */ new Set();
	const seen = /* @__PURE__ */ new Set();
	const visit = (node, depth) => {
		if (!node || depth > MAX_DEPTH) return;
		const bind = str(node.bind);
		if (bind) binds.add(bind);
		for (const id of [str(node.actor), str(obj(node.repeat)?.actor)]) if (id && !seen.has(id)) {
			seen.add(id);
			visit(obj(actors[id]?.root), depth + 1);
		}
		if (Array.isArray(node.children)) for (const c of node.children) visit(obj(c), depth + 1);
	};
	visit(obj(layout.root), 0);
	return binds;
}
// runtime/src/content/store.ts
/** Most issues kept for a listener that arrives late. */
var MAX_ISSUES = 100;
var ContentStore = class {
	content;
	dev;
	mode;
	tag;
	listeners = /* @__PURE__ */ new Set();
	warned = /* @__PURE__ */ new Set();
	issued = [];
	issueListeners = /* @__PURE__ */ new Set();
	/** Files the editor is dragging: reloads from disk wait until it lets go. */
	held = /* @__PURE__ */ new Set();
	constructor(content, options = {}) {
		this.content = content;
		this.dev = options.dev ?? false;
		this.mode = options.mode ?? { mode: "off" };
		this.tag = options.tag ?? "content";
	}
	/** Logs once per message, in dev only, and keeps it as an issue for whoever listens. */
	warn(message, detail = { code: "runtime" }) {
		if (!this.dev || this.warned.has(message)) return;
		this.warned.add(message);
		console.warn(`[${this.tag}] ${message}`);
		const issue = {
			...detail,
			message
		};
		if (this.issued.length < MAX_ISSUES) this.issued.push(issue);
		for (const fn of this.issueListeners) fn(issue);
	}
	/** The issues so far. */
	issues() {
		return this.issued.slice();
	}
	/** Calls `fn` with every issue so far, then each new one; `null` means start over. */
	onIssue(fn) {
		for (const issue of this.issued) fn(issue);
		this.issueListeners.add(fn);
		return () => this.issueListeners.delete(fn);
	}
	/**
	* Forgets what was reported, so problems that remain are reported again as they recur and
	* fixed ones drop off. Called when content changes on disk.
	*/
	resetIssues() {
		this.warned.clear();
		this.issued = [];
		for (const fn of this.issueListeners) fn(null);
	}
	/** Warns for nodes whose bindings got no data (they show `@key`, an empty list, no image). */
	reportUnbound(layoutId, nodes) {
		if (!this.dev) return;
		for (const n of nodes) for (const key of n.unbound ?? []) this.warn(`screen "${layoutId}": ${n.trail} binds @${key}, but the data has no "${key}" (pass it when opening or with set, or fix the binding)`, {
			code: "data.missing",
			ref: `ui:${layoutId}`,
			node: n.trail,
			file: fileOf(this.content, "layout", layoutId)
		});
	}
	/** Warns when code listens to a `bind` the layout (or the actors it uses) doesn't have. */
	checkBind(layoutId, bind) {
		if (!this.dev) return;
		const layout = this.content.layouts[layoutId];
		if (!layout || layoutBinds(layout, this.content.actors).has(bind)) return;
		this.warn(`screen "${layoutId}" has no node with bind "${bind}", so on("${bind}") never fires`, {
			code: "bind.unknown",
			ref: `ui:${layoutId}`,
			node: bind,
			file: fileOf(this.content, "layout", layoutId)
		});
	}
	/** A layout file, warning in dev when it doesn't exist. */
	layout(id) {
		const l = this.content.layouts[id];
		if (!l) this.warn(`no screen "${id}" (${fileOf(this.content, "layout", id)})${didYouMean(id, Object.keys(this.content.layouts))}`, {
			code: "layout.missing",
			ref: `ui:${id}`
		});
		return l;
	}
	onChange(listener) {
		this.listeners.add(listener);
		return () => this.listeners.delete(listener);
	}
	/** Holds (or releases) a file: while held, `reload` skips it so a save can't undo a drag. */
	hold(file, on) {
		if (on) this.held.add(file);
		else this.held.delete(file);
	}
	/** Replaces files by path (`null` removes) and tells whatever was built from them. */
	reload(files, options = {}) {
		const changed = [];
		for (const [rel, json] of Object.entries(files)) {
			if (!options.force && this.held.has(rel)) continue;
			if (applyFile(this.content, rel, json ?? void 0)) changed.push(rel);
		}
		if (changed.length === 0) return;
		for (const l of this.listeners) l(changed);
	}
	/** Applies a live edit to one file in memory (the file on disk is written by the editor). */
	patch(file, ops, options = {}) {
		const current = this.fileJson(file);
		if (current === void 0) return;
		try {
			this.reload({ [file]: applyPatch(current, ops) }, options);
		} catch (err) {
			this.warn(`patch failed on ${file}: ${err instanceof Error ? err.message : String(err)}`);
		}
	}
	/** The current JSON of a content file. */
	fileJson(rel) {
		return this.content.files[rel];
	}
};
// kit/src/messages.ts
function readMode(search) {
	const q = new URLSearchParams(search);
	const raw = q.get("daichi");
	const mode = raw === "game" || raw === "scene" || raw === "actor" || raw === "layout" ? raw : "off";
	const out = { mode };
	for (const key of [
		"scene",
		"id",
		"state",
		"device",
		"scenario"
	]) {
		const v = q.get(key);
		if (v) out[key] = v;
	}
	const safe = q.get("safe")?.split(",").map((v) => Number(v));
	if (safe?.length === 4 && safe.every((v) => Number.isFinite(v) && v >= 0)) out.safe = safe;
	const frame = q.get("frame")?.split(",").map((v) => Number(v));
	if (frame?.length === 2 && frame.every((v) => Number.isFinite(v) && v > 0)) out.frame = frame;
	const link = q.get("daichiLink");
	if (link && /^wss?:\/\/(localhost|127\.0\.0\.1|\[::1\])(:\d+)?\//.test(link)) out.link = link;
	if (mode === "game" && q.get("daichiBot") === "1") out.bot = true;
	if (mode === "game" && q.get("edit") === "1") out.edit = true;
	const inputs = q.get("inputs");
	if (out.scenario && inputs) try {
		const v = JSON.parse(inputs);
		if (v && typeof v === "object" && !Array.isArray(v)) out.inputs = v;
	} catch {}
	return out;
}
// kit/src/page.ts
/**
* What Daichi knows of a page, whatever its engine: what it was opened to show, and the game's
* content files, kept current in place.
*/
var DaichiPage = class extends ContentStore {
	constructor(content, mode = readMode(location.search)) {
		super(content, {
			dev: true,
			mode,
			tag: "daichi"
		});
		globalThis.__daichiIssues = () => this.issues().map(names.issue);
	}
	/**
	* The page shows one scene, actor or screen of the game by itself, on Daichi's own stage. The
	* game isn't drawn, and needn't start.
	*/
	get alone() {
		return this.mode.mode !== "game";
	}
	/** A screen's sample states with `@repeat` expanded, keyed by state name. */
	states(id) {
		return expandStates(obj(this.content.layouts[id]?.states));
	}
	/** Changes a file that the picture shows already: nothing is built again. */
	note(file, ops) {
		const json = this.fileJson(file);
		if (json !== void 0) applyFile(this.content, file, applyPatch(json, ops));
	}
};
// kit/src/perf.ts
/** Frames a second and the time of each, once a second while the game runs. */
var EVERY_MS = 1e3;
function reportPerf(link, running, time) {
	let frames = 0;
	/** The game ran in the second before: the one it starts in isn't a whole one. */
	let ran = false;
	clock.after(() => frames++);
	clock.real.setInterval(() => {
		const drawn = frames;
		const whole = ran;
		frames = 0;
		ran = !time.still && drawn > 0;
		if (!ran || !whole) return;
		const { memory } = performance;
		const calls = attempt("numbers", () => running.hooks.numbers?.().draws);
		link.send({
			type: "perf",
			fps: Math.round(drawn * 1e3 / EVERY_MS),
			ms: Math.round(EVERY_MS / drawn * 10) / 10,
			...calls === void 0 ? {} : { draws: calls },
			...memory ? { mem: Math.round(memory.usedJSHeapSize / 1e6) } : {}
		});
	}, EVERY_MS);
}
// kit/src/soundFiles.ts
/**
* Which sound files a game plays through Web Audio, whatever library does it for its engine: the
* file's bytes are followed from the server to the speaker. Noted by the file's name, as an
* `<audio>` is: `daichi.happened("sound:jump")` for `/sfx/jump.ogg`.
*/
/** Notes a sound by its file: `jump` for `/sfx/jump.ogg?v=2`. */
function noteFile(address) {
	const [name] = /[^/]+(?=\.\w+$)/.exec(address.replace(/[?#].*/, "")) ?? ["?"];
	happened.note(`sound:${name}`);
}
/** Notes every sound file the game plays from here on. For an engine without sounds of its own. */
function noteSoundFiles() {
	/** The file that bytes, and the sound made of them, are from. */
	const files = /* @__PURE__ */ new WeakMap();
	const from = (made, address) => {
		if (address) files.set(made, address);
	};
	const { arrayBuffer } = Response.prototype;
	Response.prototype.arrayBuffer = async function() {
		const bytes = await arrayBuffer.call(this);
		from(bytes, this.url);
		return bytes;
	};
	const response = Object.getOwnPropertyDescriptor(XMLHttpRequest.prototype, "response");
	Object.defineProperty(XMLHttpRequest.prototype, "response", {
		...response,
		get() {
			const got = response?.get?.call(this);
			if (got instanceof ArrayBuffer) from(got, this.responseURL);
			return got;
		}
	});
	const { decodeAudioData } = BaseAudioContext.prototype;
	BaseAudioContext.prototype.decodeAudioData = function(bytes, done, failed) {
		const file = files.get(bytes);
		const decoded = (sound) => {
			from(sound, file);
			done?.(sound);
		};
		return decodeAudioData.call(this, bytes, decoded, failed).then((sound) => {
			from(sound, file);
			return sound;
		});
	};
	const { start } = AudioBufferSourceNode.prototype;
	AudioBufferSourceNode.prototype.start = function(...when) {
		const file = this.buffer && files.get(this.buffer);
		if (file) noteFile(file);
		start.apply(this, when);
	};
}
// kit/src/time.ts
/**
* The game's time as Daichi's buttons drive it: pause, one frame on, slower and faster. It is the
* page's (`clock.ts`), so this works in every engine; an engine whose time is its own has hooks for
* it.
*/
/** Most things are done by then without a frame. */
var SOON_MS = 50;
var GameTime = class {
	running;
	/** The user paused it. */
	paused = false;
	/** Scene view edits it. */
	edited = false;
	/** How many Scenarios are on their way: time runs until they are there. */
	opening = 0;
	/** A clip that must have every frame isn't ready for the next one. */
	waits = false;
	times = 1;
	stopped = false;
	constructor(running) {
		this.running = running;
		running.onReady(async () => {
			if (this.stopped) await running.ask("pause", true);
			if (this.times !== 1) await running.ask("speed", this.times);
		});
	}
	/** The game stands still: paused, or to be edited. */
	get still() {
		return (this.paused || this.edited) && this.opening === 0;
	}
	pause(on) {
		this.paused = on;
		this.apply();
	}
	/** The game stands still to be edited, from now on. */
	edit() {
		this.edited = true;
		this.apply();
	}
	wait(on) {
		this.waits = on;
		this.apply();
	}
	/** Lets time run until `there` has settled. */
	async runUntil(there) {
		this.opening++;
		this.apply();
		try {
			return await there();
		} finally {
			this.opening--;
			this.apply();
		}
	}
	async step() {
		if (!this.still) return;
		if (this.running.hooks.step) await this.running.ask("step");
		else await clock.step();
	}
	speed(times) {
		this.times = times;
		if (this.running.hooks.speed) this.running.ask("speed", times);
		else clock.setSpeed(times);
	}
	/** Draws this same moment again, after an edit. While time runs, the next frame does. */
	async draw() {
		if (!clock.held && !this.stopped) return;
		if (this.running.hooks.draw) await this.running.ask("draw");
		else await clock.step(0);
	}
	/**
	* Waits for something the game does, also while it stands still: an engine may do it only in a
	* frame, so it gets some in which no time passes.
	*/
	async untilDone(work) {
		let done = false;
		const end = work.finally(() => {
			done = true;
		});
		while (!done) {
			await Promise.race([end, new Promise((next) => clock.real.setTimeout(next, SOON_MS))]);
			if (!done) await this.draw();
		}
		return end;
	}
	apply() {
		if (this.running.hooks.pause) {
			if (this.stopped !== this.still) this.running.ask("pause", this.still);
		} else {
			clock.hold(this.still || this.waits);
			if (this.still && !this.stopped && !this.running.hooks.draw) clock.step(0);
		}
		sound.hold(this.still);
		this.stopped = this.still;
	}
};
// kit/src/watches.ts
/** A value as Play shows it: numbers to three decimals, anything that isn't plain as nothing. */
async function plain(read) {
	let v;
	try {
		v = await read();
	} catch {
		return null;
	}
	if (typeof v === "number") return Number.isFinite(v) ? Math.round(v * 1e3) / 1e3 : null;
	return typeof v === "string" || typeof v === "boolean" ? v : null;
}
var Watches = class {
	watches = /* @__PURE__ */ new Map();
	/** Reports a live number. A name used again replaces the one before. */
	add(name, read, options = {}) {
		this.watches.set(name, {
			read,
			...options
		});
	}
	async now() {
		const list = [...this.watches];
		const values = await Promise.all(list.map(async ([name, w]) => [name, await plain(w.read)]));
		const units = list.flatMap(([name, { unit }]) => unit ? [[name, unit]] : []);
		return {
			values: Object.fromEntries(values),
			units: Object.fromEntries(units)
		};
	}
};
/** The page's own: whatever joins the game adds to them, before or after it joins. */
var watches = new Watches();
/** Live numbers for Play, by name: `watch({ score: () => game.score })`. A promise will do too. */
function watch(numbers) {
	for (const [name, read] of Object.entries(numbers)) watches.add(name, read);
}
// kit/src/join.ts
function joinGame(engine, files) {
	const page = new DaichiPage(files.content);
	const { mode } = page;
	const running = new Running(files.side);
	const link = new Link(mode.link);
	link.tell({
		type: "hello",
		engine: engine.id,
		version: engine.version,
		mode: mode.mode
	});
	output.onLine((line) => link.send({
		type: "log",
		...line
	}));
	const time = new GameTime(running);
	const kit = () => makeKit({
		canvas: () => running.canvas,
		busy: async () => await running.ask("busy") ?? false,
		point: (thing) => attempt("point", () => running.hooks.point?.(thing)),
		watch: (name, read, options) => watches.add(name, read, options)
	});
	const actions = new Actions(files.actions, running, kit);
	const scenarios = new Scenarios(files.scenarios, running, actions, kit);
	const look = new Look(link, page, running, time, scenarios, watches);
	const editing = new Editing(link, page, running, time, look);
	const opener = new Opener(link, page, running, time, scenarios, look, editing);
	keepFiles(page, link, running, files.imported);
	noteWhatPlays();
	giveConfigs(page, running);
	reportPerf(link, running, time);
	answerCaptures(link, running, time);
	installCheck(scenarios, running);
	Object.defineProperty(globalThis.__daichiHead, "game", {
		configurable: true,
		get: () => running.hooks.game
	});
	if (mode.bot) installBot(scenarios, files.scenarios);
	else if (!page.alone) reportPlayer(link);
	if (mode.edit) sound.silence();
	trace.onTrace((t) => link.send({
		type: "scenario-trace",
		...t
	}));
	/** What needs the game waits for it, in the order it came. */
	const on = (type, run) => link.on(type, async (msg) => {
		await running.up;
		await run(msg);
	});
	const paused = (is) => {
		time.pause(is);
		return look.now();
	};
	on("pause", () => paused(true));
	on("play", () => paused(false));
	on("step", () => time.step().then(() => look.now()));
	on("timescale", (m) => time.speed(m.scale));
	on("scenario", (m) => opener.pick(m.id, m.inputs));
	on("replay", (m) => opener.play(m.take));
	on("action", async (m) => {
		const said = await time.untilDone(actions.run(m.id, m.inputs ?? {}));
		link.send({
			type: "action-done",
			id: m.id,
			...said
		});
		editing.look();
	});
	on("patch", (m) => page.patch(m.file, m.ops));
	on("asset", async (m) => {
		if (!running.hooks.asset) return location.reload();
		await Promise.all(m.files.map((file) => running.ask("asset", file)));
		editing.look();
	});
	on("code-set", (m) => editing.set(m.site, m.values, m.id));
	on("code-edit", (m) => editing.code(m));
	on("state", (m) => {
		const data = page.states(m.layout)[m.state];
		const { content } = running.hooks;
		for (const screen of attempt("content.screens", () => content?.screens()) ?? []) if (screen.id === m.layout) screen.show(data ?? {});
		editing.look();
	});
	on("moment", (m) => playMoment(running, m.id, m.at));
	if (!page.alone) opener.address();
	else if (mode.link) running.up.then(() => editing.begin());
	return {
		page,
		ready: (hooks) => running.ready(hooks),
		log: (level, message) => link.send({
			type: "log",
			level,
			message
		}),
		error: (message, stack) => link.send({
			type: "log",
			level: "error",
			message,
			...stack ? { stack } : {}
		})
	};
}
/** `player` for `/src/player.tuning.json`. */
function configId(file) {
	return /([^/]+)\.tuning\.json$/.exec(file)?.[1];
}
/**
* The game's content files as they change: an edit in Daichi, or a file saved on disk. The game's
* own loader and parts take each in place, or the engine does (`config`), or the numbers go into the
* object the game imported. What the game reads some other way it only has after a new start, so the
* page loads again once such a file is saved.
*/
function keepFiles(page, link, running, imported) {
	const missed = /* @__PURE__ */ new Set();
	page.onChange((files) => {
		for (const file of files) {
			const detail = {
				file,
				json: structuredClone(page.fileJson(file) ?? null)
			};
			let taken = !dispatchEvent(new CustomEvent(FILE_EVENT, {
				detail,
				cancelable: true
			}));
			if (!taken && configId(file)) {
				const [old, now] = [obj(imported[file]), obj(detail.json)];
				if (old && now) putInto(old, now);
				taken = !!running.hooks.config || !!(old && now);
			}
			if (taken) missed.delete(file);
			else missed.add(file);
		}
	});
	const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b);
	link.on("reload", ({ files, saved }) => {
		const changed = Object.entries(files).filter(([file, json]) => !same(page.fileJson(file), json));
		if (changed.length > 0) {
			page.resetIssues();
			page.reload(Object.fromEntries(changed));
		}
		if (saved && !page.alone && Object.keys(files).some((file) => missed.has(file))) location.reload();
	});
	link.on("reload-page", () => location.reload());
}
/**
* What the game's own loader and sound part say they play, and its `<audio>` files by name
* (`jump` for `/sfx/jump.ogg?v=2`): the same in every engine.
*/
function noteWhatPlays() {
	sound.onPlay(noteFile);
	addEventListener(BUILT_EVENT, (e) => {
		const { kind, id, object } = e.detail;
		if (kind === "sound") happened.note(`sound:${id}`);
		else if (kind === "feel") {
			trace.moment(id);
			happened.note(`moment:${id}`);
		} else if (kind === "layer") {
			const { label, of } = object;
			played.note("layer", id, label, of);
		}
	});
}
/** The numbers of a game that can't import them: all of them when it is up, then what changes. */
function giveConfigs(page, running) {
	const give = (id) => {
		const values = obj(page.content.configs[id]?.values);
		return values && running.ask("config", id, values);
	};
	running.onReady(() => Promise.all(Object.keys(page.content.configs).map(give)));
	page.onChange((files) => {
		for (const file of files) {
			const id = configId(file);
			if (id) give(id);
		}
	});
}
/** What the game's retention part marks while its maker plays. */
function reportPlayer(link) {
	onPart("retention", (retention) => {
		recordPlayer(retention, (play) => {
			if ("strip" in play) link.send({
				type: "retention-strip",
				...play
			});
			else link.send({
				type: "retention",
				...play
			});
		});
		link.on("retention-new-player", () => retention.newPlayer());
	});
}
/** The game plays it itself, with its own sound; on Daichi's stage there is only the stage. */
function playMoment(running, id, at) {
	const { content } = running.hooks;
	const { corner } = running;
	const inCanvas = (p) => ({
		x: p.x - corner.x,
		y: p.y - corner.y
	});
	const detail = {
		id,
		...attempt("content.place", () => content?.place(at && !("node" in at) ? inCanvas(at) : at))
	};
	if (dispatchEvent(new CustomEvent("content:play", {
		detail,
		cancelable: true
	}))) attempt("content.play", () => content?.play(detail));
}
// kit/src/stage.ts
/** Draws in `parent`, at its size, also when that changes. */
function drawIn(parent, draw, { daichi, rigs }) {
	const pixelRatio = Math.min(devicePixelRatio || 1, 2);
	const size = () => [Math.max(1, Math.round(parent.clientWidth * pixelRatio)), Math.max(1, Math.round(parent.clientHeight * pixelRatio))];
	const [width, height] = size();
	const resize = draw({
		daichi,
		rigs,
		parent,
		width,
		height,
		pixelRatio
	});
	new ResizeObserver(() => resize(...size())).observe(parent);
}
// kit/src/sites.ts
/**
* Which line of the game's code made a thing (`src/scenes/Level.ts:2:14`), so Daichi can say it, and
* change what is written there. Read from the stack while the thing is made, and mapped through the
* dev server's source map once for each line. For every JavaScript engine: its link calls `madeHere`.
*/
var sites = /* @__PURE__ */ new Map();
var things = /* @__PURE__ */ new WeakMap();
/** A library's code, the server's, or Daichi's own. */
var NOT_THE_GAMES = /node_modules|\/\.vite\/|\/@vite\/|\/@id\/|\/\.daichi\/(?:local|engine|game)\//;
/** Served by the game's own server, not by a library's. */
var isHere = (url) => !/^https?:/.test(url) || url.startsWith(`${location.origin}/`);
/** Nobody writes a line this long: a library made small, that lies in the game's own folder. */
var LONG_LINE = 500;
/** In the game's copy of Daichi's loader: the line that called it is the one that counts. */
var inLoader = (url) => {
	const path = decodeURI(url.replace(/^https?:\/\/[^/]+/, ""));
	return loaderFolders.some((folder) => path.startsWith(folder));
};
/** The first stack frame in the game's own source; with `direct`, only when no other code is before it. */
function gameFrame(stack, direct = false) {
	for (const line of stack.split("\n")) {
		const m = /((?:https?:\/\/[^/\s]+)?\/[^\s?)]*?)(?:\?[^:\s)]*)?:(\d+):(\d+)\)?\s*$/.exec(line);
		if (!m) continue;
		const url = m[1] ?? "";
		if (inLoader(url)) continue;
		const col = Number(m[3]);
		if (isHere(url) && !NOT_THE_GAMES.test(url) && names.served(url) && col < LONG_LINE) return {
			url,
			line: Number(m[2]),
			col
		};
		if (direct) return void 0;
	}
}
var B64_INDEX = new Map([..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/"].map((c, i) => [c, i]));
/** Decodes a source map's `mappings` into per-line segments `[genCol, src, line, col]`. */
function decodeMappings(mappings) {
	const lines = [];
	let src = 0;
	let srcLine = 0;
	let srcCol = 0;
	for (const text of mappings.split(";")) {
		const segs = [];
		let genCol = 0;
		for (const seg of text.split(",")) {
			if (!seg) continue;
			const vals = [];
			let value = 0;
			let shift = 0;
			for (const c of seg) {
				const d = B64_INDEX.get(c) ?? 0;
				value += (d & 31) << shift;
				if (d & 32) shift += 5;
				else {
					vals.push(value & 1 ? -(value >>> 1) : value >>> 1);
					value = 0;
					shift = 0;
				}
			}
			genCol += vals[0] ?? 0;
			if (vals.length >= 4) {
				src += vals[1] ?? 0;
				srcLine += vals[2] ?? 0;
				srcCol += vals[3] ?? 0;
				segs.push([
					genCol,
					src,
					srcLine,
					srcCol
				]);
			}
		}
		lines.push(segs);
	}
	return lines;
}
/** The original `[file, line, col]`, counted from 1, for a generated position, if mapped. */
function mapPosition({ lines, sources }, line, col) {
	const segs = lines[line - 1];
	if (!segs || segs.length === 0) return void 0;
	let best;
	for (const s of segs) if ((s[0] ?? 0) <= col - 1) best = s;
	else break;
	best ??= segs[0];
	return best && [
		sources[best[1] ?? 0] ?? "",
		(best[2] ?? 0) + 1,
		(best[3] ?? 0) + 1
	];
}
/** The inline source map Vite appends to a served module, and other bundlers when asked to. */
function inlineMap(code) {
	const m = /\/\/[#@] sourceMappingURL=data:application\/json;(?:charset=[^;,]+;)?base64,([A-Za-z0-9+/=]+)\s*$/.exec(code);
	if (!m?.[1]) return void 0;
	try {
		const bytes = Uint8Array.from(atob(m[1]), (c) => c.charCodeAt(0));
		const { mappings, sources } = JSON.parse(new TextDecoder().decode(bytes));
		return {
			sources,
			lines: decodeMappings(mappings)
		};
	} catch {
		return;
	}
}
var maps = /* @__PURE__ */ new Map();
function mapFor(url) {
	let p = maps.get(url);
	if (!p) {
		p = fetch(url).then((r) => r.ok ? r.text() : "").then(inlineMap).catch(() => void 0);
		maps.set(url, p);
	}
	return p;
}
function resolve(site, f) {
	mapFor(f.url).then((map) => {
		const pos = map && mapPosition(map, f.line, f.col);
		if (!pos) return;
		const [source, line, col] = pos;
		const path = source.replace(/^webpack:\/\/[^/]*/, "");
		const { href } = new URL(path, new URL(f.url, location.href));
		site.at = NOT_THE_GAMES.test(href) ? void 0 : `${names.served(href)}:${line}:${col}`;
	});
}
/** What V8 (Chrome, Electron) adds to `Error`. */
var v8 = Error;
/** The calls that led here, `depth` of them. */
function stackHere(depth, below) {
	const at = { stack: "" };
	const limit = v8.stackTraceLimit;
	v8.stackTraceLimit = depth;
	v8.captureStackTrace(at, below);
	v8.stackTraceLimit = limit;
	return at.stack;
}
/** The line that is making an object now. */
function lineNow(makers) {
	if (!makers) return gameFrame(stackHere(40));
	for (const maker of makers) {
		const stack = stackHere(8, maker);
		if (/\n\s+at /.test(stack)) return gameFrame(stack, true);
	}
}
function siteNow(makers) {
	const f = lineNow(makers);
	if (!f) return void 0;
	const at = `${names.served(f.url)}:${f.line}:${f.col}`;
	let site = sites.get(at);
	if (!site) {
		site = { at };
		sites.set(at, site);
		resolve(site, f);
	}
	return site;
}
/**
* Notes which line of the game's code is making `thing` now. Call it while that line still runs: from
* the engine's own "added" event, or a function of it that you wrapped.
*
* From inside the thing's constructor, say what makes such a thing: `makers` are the functions of the
* engine that do, its class first and then the ones above it. The line is the one that called them,
* also when the game's own class is one of them; and what a library makes for itself has none.
*/
function madeHere(thing, makers) {
	if (things.has(thing)) return;
	const site = siteNow(makers);
	if (site) things.set(thing, site);
}
/** The line that made a thing (`src/scenes/Level.ts:2:14`), if the game's code did: its `source.code`. */
function madeBy(thing) {
	return things.get(thing)?.at;
}
// kit/src/index.ts
/**
* `@daichi/kit`: what an engine's link is written with. `hooks.ts` is the contract; read that.
* This is the page's side: `files.ts` finds the game's files for a page on Vite, `serveFolder.ts`
* for any other.
*/
/** Joins this page to Daichi. Call it at once: the game needn't be there yet. */
function join(engine) {
	return joinGame(engine, {
		content: contentFromFiles(contentFiles),
		imported,
		scenarios: scenarioFiles,
		actions: actionFiles,
		side: gameSide()
	});
}
/** Settles when this game's own side of the link has run, if it has one (the script after the engine's). */
function gameSide() {
	const [, side] = document.querySelectorAll("script[data-daichi-folder]");
	return side ? import(
		/* @vite-ignore */
		side.src
).catch(() => {}) : Promise.resolve();
}
/** The page shows one of the game's files alone: draws it over the page, once that has loaded. */
function drawAlone(daichi, draw) {
	const start = () => {
		const parent = document.createElement("div");
		parent.style.cssText = "position:fixed;inset:0;z-index:2147483647;background:#1b1d24";
		document.body.append(parent);
		drawIn(parent, draw, {
			daichi,
			rigs: rigFiles
		});
	};
	if (document.readyState === "complete") start();
	else addEventListener("load", start, { once: true });
}
export { drawAlone, join, madeBy, madeHere, noteSoundFiles, watch };

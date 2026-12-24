// Generated from kit/src/head.ts by `npm run gen:bundles`. Do not edit.
var __daichiHead = (function(exports) {
	Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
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
	exports.clock = clock;
	exports.output = output;
	exports.sound = sound;
	return exports;
})({});

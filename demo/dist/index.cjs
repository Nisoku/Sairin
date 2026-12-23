Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });
//#region src/kernel/dependency.ts
let globalActiveComputation = null;
let globalIdCounter = 0;
function getGlobalActiveComputation() {
	return globalActiveComputation;
}
function setGlobalActiveComputation(computation) {
	globalActiveComputation = computation;
}
function generateId() {
	return ++globalIdCounter;
}
let uniqueIdCounter = 0;
let uniqueIdRandom = Math.random().toString(36).slice(2, 8);
function generateUniqueId() {
	uniqueIdCounter++;
	return `${uniqueIdRandom}${uniqueIdCounter.toString(36)}`;
}
function trackDependency(signal) {
	if (globalActiveComputation) signal.subscribe(globalActiveComputation);
}
//#endregion
//#region src/kernel/path.ts
function serializePath(segments) {
	return "/" + segments.join("/");
}
function path(...parts) {
	const segments = [];
	let globType = "none";
	for (const part of parts) {
		const str = String(part);
		if (str === "*") {
			if (globType === "deep") throw new Error("Cannot use * after ** in path");
			globType = "shallow";
			segments.push("*");
		} else if (str === "**") {
			if (globType === "shallow") throw new Error("Cannot use ** after * in path");
			globType = "deep";
			segments.push("**");
		} else if (str === "") throw new Error("Path segment cannot be empty");
		else {
			if (str.includes("/")) throw new Error("Path segment cannot contain '/'");
			segments.push(str);
		}
	}
	return {
		segments,
		raw: serializePath(segments),
		isGlob: globType !== "none",
		globType
	};
}
function isPathKey(value) {
	return typeof value === "object" && value !== null && "segments" in value && "raw" in value;
}
function matchesPath(pattern, target) {
	if (pattern.globType === "none") return pattern.raw === target.raw;
	if (pattern.globType === "deep") {
		const p = pattern.segments;
		const t = target.segments;
		function match(pi, ti) {
			if (pi >= p.length && ti >= t.length) return true;
			if (pi >= p.length) return false;
			if (ti >= t.length) {
				if (p[pi] === "**") return match(pi + 1, ti);
				return false;
			}
			const pSeg = p[pi];
			if (pSeg === "*") return match(pi + 1, ti + 1);
			if (pSeg === "**") {
				if (match(pi + 1, ti)) return true;
				return match(pi, ti + 1);
			}
			if (pSeg === t[ti]) return match(pi + 1, ti + 1);
			return false;
		}
		return match(0, 0);
	}
	if (pattern.globType === "shallow") {
		if (pattern.segments.length !== target.segments.length) return false;
		for (let i = 0; i < pattern.segments.length; i++) {
			const pSeg = pattern.segments[i];
			if (pSeg !== "*" && pSeg !== target.segments[i]) return false;
		}
		return true;
	}
	return false;
}
function getParentPath(p) {
	const nonGlobSegments = p.segments.filter((s) => s !== "*" && s !== "**");
	if (nonGlobSegments.length === 0) return null;
	if (nonGlobSegments.length === 1) return path(...nonGlobSegments);
	return path(...nonGlobSegments.slice(0, -1));
}
function joinPath(base, ...parts) {
	return path(...base.segments.filter((s) => s !== "*" && s !== "**"), ...parts);
}
//#endregion
//#region node_modules/@nisoku/satori/dist/satori.mjs
var RateLimiter = class {
	config;
	eventTimestamps = [];
	buffer = [];
	droppedCount = 0;
	sampledCount = 0;
	constructor(config) {
		this.config = config;
	}
	/**
	* Check if an event should be allowed through
	* Returns: { allowed: boolean, sampled?: boolean }
	*/
	shouldAllow(entry) {
		if (!this.config.enabled) return {
			allowed: true,
			sampled: false
		};
		const now = Date.now();
		this.eventTimestamps = this.eventTimestamps.filter((ts) => now - ts < 1e3);
		if (this.eventTimestamps.length < this.config.maxEventsPerSecond) {
			this.eventTimestamps.push(now);
			return {
				allowed: true,
				sampled: false
			};
		}
		switch (this.config.strategy) {
			case "drop":
				this.droppedCount++;
				return {
					allowed: false,
					sampled: false
				};
			case "sample":
				if (Math.random() < this.config.samplingRate) {
					this.eventTimestamps.push(now);
					this.sampledCount++;
					return {
						allowed: true,
						sampled: true
					};
				}
				this.droppedCount++;
				return {
					allowed: false,
					sampled: false
				};
			case "buffer":
				if (this.buffer.length < (this.config.bufferSize || 100)) this.buffer.push(entry);
				else this.droppedCount++;
				return {
					allowed: false,
					sampled: false
				};
			default: return {
				allowed: true,
				sampled: false
			};
		}
	}
	/**
	* Get buffered events and clear the buffer
	*/
	flushBuffer() {
		const entries = [...this.buffer];
		this.buffer = [];
		return entries;
	}
	/**
	* Get current rate (events per second)
	*/
	getCurrentRate() {
		const now = Date.now();
		this.eventTimestamps = this.eventTimestamps.filter((ts) => now - ts < 1e3);
		return this.eventTimestamps.length;
	}
	/**
	* Get statistics
	*/
	getStats() {
		return {
			dropped: this.droppedCount,
			sampled: this.sampledCount,
			buffered: this.buffer.length,
			currentRate: this.getCurrentRate()
		};
	}
	/**
	* Reset statistics
	*/
	reset() {
		this.eventTimestamps = [];
		this.buffer = [];
		this.droppedCount = 0;
		this.sampledCount = 0;
	}
	/**
	* Update configuration
	*/
	updateConfig(config) {
		this.config = {
			...this.config,
			...config
		};
	}
};
/**
* Deep equality comparison utility
* Compares two values for structural equality, handling:
* - Primitives (including NaN)
* - Objects and nested objects
* - Arrays (including sparse arrays and arrays with extra properties)
* - Date and RegExp objects
* - Map and Set collections
* - Circular references (detected and handled safely)
*/
function deepEqual(a, b, seen = /* @__PURE__ */ new WeakMap()) {
	if (a === b) return true;
	if (typeof a === "number" && typeof b === "number") {
		if (Number.isNaN(a) && Number.isNaN(b)) return true;
		return a === b;
	}
	if (a === null || b === null) return a === b;
	if (a === void 0 || b === void 0) return a === b;
	if (typeof a !== typeof b) return false;
	if (typeof a !== "object") return false;
	const aObj = a;
	const bObj = b;
	if (seen.has(aObj)) return seen.get(aObj) === bObj;
	seen.set(aObj, bObj);
	if (a instanceof Date && b instanceof Date) return a.getTime() === b.getTime();
	if (a instanceof Date || b instanceof Date) return false;
	if (a instanceof RegExp && b instanceof RegExp) return a.source === b.source && a.flags === b.flags;
	if (a instanceof RegExp || b instanceof RegExp) return false;
	if (a instanceof Map && b instanceof Map) {
		if (a.size !== b.size) return false;
		for (const [key, value] of a) if (!b.has(key) || !deepEqual(value, b.get(key), seen)) return false;
		return true;
	}
	if (a instanceof Map || b instanceof Map) return false;
	if (a instanceof Set && b instanceof Set) {
		if (a.size !== b.size) return false;
		const aArr = Array.from(a);
		const bArr = Array.from(b);
		for (const aVal of aArr) {
			let found = false;
			for (const bVal of bArr) if (deepEqual(aVal, bVal, seen)) {
				found = true;
				break;
			}
			if (!found) return false;
		}
		return true;
	}
	if (a instanceof Set || b instanceof Set) return false;
	if (Array.isArray(a) && Array.isArray(b)) {
		if (a.length !== b.length) return false;
		const aIndices = Object.keys(a).filter((k) => /^\d+$/.test(k)).map(Number);
		const bIndices = Object.keys(b).filter((k) => /^\d+$/.test(k)).map(Number);
		if (aIndices.length !== bIndices.length) return false;
		for (const idx of aIndices) if (!bIndices.includes(idx)) return false;
		for (let i = 0; i < a.length; i++) {
			const aHas = Object.prototype.hasOwnProperty.call(a, i);
			if (aHas !== Object.prototype.hasOwnProperty.call(b, i)) return false;
			if (aHas && !deepEqual(a[i], b[i], seen)) return false;
		}
		const aKeys = Object.keys(a).filter((k) => !/^\d+$/.test(k));
		const bKeys = Object.keys(b).filter((k) => !/^\d+$/.test(k));
		if (aKeys.length !== bKeys.length) return false;
		for (const key of aKeys) {
			if (!Object.prototype.hasOwnProperty.call(b, key)) return false;
			if (!deepEqual(a[key], b[key], seen)) return false;
		}
		return true;
	}
	if (Array.isArray(a) !== Array.isArray(b)) return false;
	const aRecord = a;
	const bRecord = b;
	const aKeys = Object.keys(aRecord);
	const bKeys = Object.keys(bRecord);
	if (aKeys.length !== bKeys.length) return false;
	for (const key of aKeys) {
		if (!Object.prototype.hasOwnProperty.call(bRecord, key)) return false;
		if (!deepEqual(aRecord[key], bRecord[key], seen)) return false;
	}
	return true;
}
/**
* Deep clone utility
* Creates a deep copy of a value, handling:
* - Primitives
* - Objects and nested objects
* - Arrays (including sparse arrays)
* - Date and RegExp objects
* - Map and Set collections
* - Circular references (detected and preserved)
*/
function deepClone(value, seen = /* @__PURE__ */ new WeakMap()) {
	if (value === null || value === void 0) return value;
	if (typeof value !== "object") return value;
	const objValue = value;
	if (seen.has(objValue)) return seen.get(objValue);
	if (value instanceof Date) return new Date(value.getTime());
	if (value instanceof RegExp) return new RegExp(value.source, value.flags);
	if (value instanceof Map) {
		const cloned = /* @__PURE__ */ new Map();
		seen.set(objValue, cloned);
		for (const [k, v] of value) cloned.set(deepClone(k, seen), deepClone(v, seen));
		return cloned;
	}
	if (value instanceof Set) {
		const cloned = /* @__PURE__ */ new Set();
		seen.set(objValue, cloned);
		for (const v of value) cloned.add(deepClone(v, seen));
		return cloned;
	}
	if (Array.isArray(value)) {
		const cloned = [];
		seen.set(objValue, cloned);
		for (let i = 0; i < value.length; i++) if (Object.prototype.hasOwnProperty.call(value, i)) cloned[i] = deepClone(value[i], seen);
		for (const key of Object.keys(value)) if (!/^\d+$/.test(key)) cloned[key] = deepClone(value[key], seen);
		return cloned;
	}
	const cloned = {};
	seen.set(objValue, cloned);
	for (const key of Object.keys(value)) cloned[key] = deepClone(value[key], seen);
	return cloned;
}
/**
* Compute a hash for a value (for deduplication)
* Handles circular references safely
*/
function computeHash(value, seen = /* @__PURE__ */ new WeakSet()) {
	if (value === null) return "null";
	if (value === void 0) return "undefined";
	if (typeof value === "string") return `s:${value}`;
	if (typeof value === "number") {
		if (Number.isNaN(value)) return "n:NaN";
		return `n:${value}`;
	}
	if (typeof value === "boolean") return `b:${value}`;
	if (typeof value !== "object") return String(value);
	if (seen.has(value)) return "[Circular]";
	seen.add(value);
	if (value instanceof Date) return `d:${value.getTime()}`;
	if (value instanceof RegExp) return `r:${value.source}:${value.flags}`;
	if (value instanceof Map) return `m:{${Array.from(value.entries()).map(([k, v]) => `${computeHash(k, seen)}=>${computeHash(v, seen)}`).sort().join(",")}}`;
	if (value instanceof Set) return `set:{${Array.from(value).map((v) => computeHash(v, seen)).sort().join(",")}}`;
	if (Array.isArray(value)) return `a:[${value.map((v, i) => {
		if (!Object.prototype.hasOwnProperty.call(value, i)) return "<empty>";
		return computeHash(v, seen);
	}).join(",")}]`;
	return `o:{${Object.entries(value).sort(([a], [b]) => a.localeCompare(b)).map(([k, v]) => `${k}:${computeHash(v, seen)}`).join(",")}}`;
}
var Deduplicator = class {
	config;
	cache = /* @__PURE__ */ new Map();
	deduplicatedCount = 0;
	constructor(config) {
		this.config = config;
	}
	/**
	* Compute a deduplication key for an entry based on configured fields
	*/
	computeDedupKey(entry) {
		const parts = [];
		for (const field of this.config.fields) switch (field) {
			case "message":
				parts.push(`m:${entry.message}`);
				break;
			case "scope":
				parts.push(`s:${entry.scope}`);
				break;
			case "level":
				parts.push(`l:${entry.level}`);
				break;
			case "tags":
				parts.push(`t:${entry.tags.sort().join(",")}`);
				break;
			case "state": if (entry.state) parts.push(`st:${computeHash(entry.state)}`);
		}
		return parts.join("|");
	}
	/**
	* Check if an event is a duplicate
	* Returns: { isDuplicate: boolean, originalId?: string, duplicateCount: number }
	*/
	isDuplicate(entry) {
		if (!this.config.enabled) return {
			isDuplicate: false,
			duplicateCount: 0
		};
		const now = Date.now();
		const dedupKey = this.computeDedupKey(entry);
		this.cleanExpired(now);
		const existing = this.cache.get(dedupKey);
		if (existing && now - existing.timestamp < this.config.windowMs) {
			existing.count++;
			this.deduplicatedCount++;
			return {
				isDuplicate: true,
				duplicateCount: existing.count
			};
		}
		this.cache.set(dedupKey, {
			hash: dedupKey,
			timestamp: now,
			count: 1
		});
		if (this.cache.size > this.config.maxCacheSize) this.evictOldest();
		return {
			isDuplicate: false,
			duplicateCount: 1
		};
	}
	/**
	* Clean expired entries from cache
	*/
	cleanExpired(now) {
		for (const [key, entry] of this.cache.entries()) if (now - entry.timestamp >= this.config.windowMs) this.cache.delete(key);
	}
	/**
	* Evict oldest entries when cache is full
	*/
	evictOldest() {
		let oldest = null;
		let oldestTime = Infinity;
		for (const [key, entry] of this.cache.entries()) if (entry.timestamp < oldestTime) {
			oldestTime = entry.timestamp;
			oldest = key;
		}
		if (oldest) this.cache.delete(oldest);
	}
	/**
	* Get statistics
	*/
	getStats() {
		return {
			cacheSize: this.cache.size,
			deduplicatedCount: this.deduplicatedCount
		};
	}
	/**
	* Reset the deduplicator
	*/
	reset() {
		this.cache.clear();
		this.deduplicatedCount = 0;
	}
	/**
	* Update configuration
	*/
	updateConfig(config) {
		this.config = {
			...this.config,
			...config
		};
	}
};
var CircuitBreaker = class {
	config;
	events;
	state = "closed";
	failureCount = 0;
	successCount = 0;
	lastFailureTime = 0;
	totalFailures = 0;
	totalSuccesses = 0;
	constructor(config, events = {}) {
		this.config = config;
		this.events = events;
	}
	/**
	* Execute a function with circuit breaker protection
	*/
	async execute(fn) {
		if (!this.config.enabled) return fn();
		if (!this.canExecute()) throw new CircuitOpenError("Circuit breaker is open");
		try {
			const result = await fn();
			this.recordSuccess();
			return result;
		} catch (error) {
			this.recordFailure(error instanceof Error ? error : new Error(String(error)));
			throw error;
		}
	}
	/**
	* Execute synchronously with circuit breaker protection
	*/
	executeSync(fn) {
		if (!this.config.enabled) return fn();
		if (!this.canExecute()) throw new CircuitOpenError("Circuit breaker is open");
		try {
			const result = fn();
			this.recordSuccess();
			return result;
		} catch (error) {
			this.recordFailure(error instanceof Error ? error : new Error(String(error)));
			throw error;
		}
	}
	/**
	* Check if execution is allowed
	*/
	canExecute() {
		if (this.state === "closed") return true;
		if (this.state === "open") {
			if (Date.now() - this.lastFailureTime >= this.config.resetTimeout) {
				this.transitionTo("half-open");
				return true;
			}
			return false;
		}
		return true;
	}
	/**
	* Record a successful execution
	*/
	recordSuccess() {
		this.totalSuccesses++;
		this.events.onSuccess?.(this.successCount + 1);
		if (this.state === "half-open") {
			this.successCount++;
			if (this.successCount >= this.config.successThreshold) this.transitionTo("closed");
		} else if (this.state === "closed") this.failureCount = 0;
	}
	/**
	* Record a failed execution
	*/
	recordFailure(error) {
		this.totalFailures++;
		this.failureCount++;
		this.lastFailureTime = Date.now();
		this.events.onFailure?.(error, this.failureCount);
		if (this.state === "half-open") this.transitionTo("open");
		else if (this.state === "closed") {
			if (this.failureCount >= this.config.failureThreshold) this.transitionTo("open");
		}
	}
	/**
	* Transition to a new state
	*/
	transitionTo(newState) {
		const previousState = this.state;
		this.state = newState;
		if (newState === "closed") {
			this.failureCount = 0;
			this.successCount = 0;
			this.events.onClose?.();
		} else if (newState === "open") {
			this.successCount = 0;
			this.events.onOpen?.();
		} else if (newState === "half-open") {
			this.successCount = 0;
			this.events.onHalfOpen?.();
		}
		this.events.onStateChange?.(newState, previousState);
	}
	/**
	* Get current state
	*/
	getState() {
		return this.state;
	}
	/**
	* Get statistics
	*/
	getStats() {
		return {
			state: this.state,
			failureCount: this.failureCount,
			successCount: this.successCount,
			totalFailures: this.totalFailures,
			totalSuccesses: this.totalSuccesses,
			lastFailureTime: this.lastFailureTime
		};
	}
	/**
	* Manually reset the circuit breaker
	*/
	reset() {
		this.transitionTo("closed");
		this.failureCount = 0;
		this.successCount = 0;
		this.totalFailures = 0;
		this.totalSuccesses = 0;
		this.lastFailureTime = 0;
	}
	/**
	* Force the circuit open (for testing/manual intervention)
	*/
	forceOpen() {
		this.transitionTo("open");
		this.lastFailureTime = Date.now();
	}
	/**
	* Force the circuit closed (for testing/manual intervention)
	*/
	forceClose() {
		this.transitionTo("closed");
	}
};
/**
* Error thrown when circuit is open
*/
var CircuitOpenError = class extends Error {
	constructor(message) {
		super(message);
		this.name = "CircuitOpenError";
	}
};
var MetricsCollector = class {
	startTime;
	totalPublished = 0;
	totalDropped = 0;
	totalSampled = 0;
	totalDeduplicated = 0;
	recentEvents = [];
	loggerCount = 0;
	watcherCount = 0;
	subscriberCount = 0;
	bufferSize = 0;
	circuitState = "closed";
	eventTimestamps = [];
	snapshots = [];
	maxSnapshots = 60;
	constructor() {
		this.startTime = Date.now();
	}
	/**
	* Record a published event
	*/
	recordPublished() {
		this.totalPublished++;
		const now = Date.now();
		this.eventTimestamps.push(now);
		this.eventTimestamps = this.eventTimestamps.filter((ts) => now - ts < 1e3);
	}
	/**
	* Record a dropped event
	*/
	recordDropped() {
		this.totalDropped++;
	}
	/**
	* Record a sampled event
	*/
	recordSampled() {
		this.totalSampled++;
	}
	/**
	* Record a deduplicated event
	*/
	recordDeduplicated() {
		this.totalDeduplicated++;
	}
	/**
	* Update logger count
	*/
	setLoggerCount(count) {
		this.loggerCount = count;
	}
	/**
	* Update watcher count
	*/
	setWatcherCount(count) {
		this.watcherCount = count;
	}
	/**
	* Update subscriber count
	*/
	setSubscriberCount(count) {
		this.subscriberCount = count;
	}
	/**
	* Update buffer size
	*/
	setBufferSize(size) {
		this.bufferSize = size;
	}
	/**
	* Update circuit state
	*/
	setCircuitState(state) {
		this.circuitState = state;
	}
	/**
	* Get current events per second
	*/
	getEventsPerSecond() {
		const now = Date.now();
		this.eventTimestamps = this.eventTimestamps.filter((ts) => now - ts < 1e3);
		return this.eventTimestamps.length;
	}
	/**
	* Get current bus metrics
	*/
	getBusMetrics() {
		return {
			totalPublished: this.totalPublished,
			totalDropped: this.totalDropped,
			totalSampled: this.totalSampled,
			totalDeduplicated: this.totalDeduplicated,
			eventsPerSecond: this.getEventsPerSecond(),
			bufferSize: this.bufferSize,
			subscriberCount: this.subscriberCount
		};
	}
	/**
	* Get full Satori metrics
	*/
	getMetrics() {
		return {
			bus: this.getBusMetrics(),
			loggerCount: this.loggerCount,
			watcherCount: this.watcherCount,
			circuitState: this.circuitState,
			uptime: Date.now() - this.startTime
		};
	}
	/**
	* Take a snapshot for historical tracking
	*/
	takeSnapshot() {
		const snapshot = {
			timestamp: Date.now(),
			bus: this.getBusMetrics(),
			loggerCount: this.loggerCount,
			watcherCount: this.watcherCount,
			circuitState: this.circuitState,
			uptime: Date.now() - this.startTime
		};
		this.snapshots.push(snapshot);
		if (this.snapshots.length > this.maxSnapshots) this.snapshots = this.snapshots.slice(-this.maxSnapshots);
		return snapshot;
	}
	/**
	* Get historical snapshots
	*/
	getSnapshots() {
		return [...this.snapshots];
	}
	/**
	* Get average events per second over time
	*/
	getAverageEventsPerSecond() {
		if (this.snapshots.length === 0) return 0;
		return this.snapshots.reduce((acc, s) => acc + s.bus.eventsPerSecond, 0) / this.snapshots.length;
	}
	/**
	* Reset all metrics
	*/
	reset() {
		this.startTime = Date.now();
		this.totalPublished = 0;
		this.totalDropped = 0;
		this.totalSampled = 0;
		this.totalDeduplicated = 0;
		this.eventTimestamps = [];
		this.snapshots = [];
	}
};
const DEFAULT_RATE_LIMIT_CONFIG = {
	enabled: false,
	maxEventsPerSecond: 1e3,
	samplingRate: .1,
	strategy: "sample",
	bufferSize: 100
};
const DEFAULT_DEDUP_CONFIG = {
	enabled: false,
	windowMs: 5e3,
	fields: [
		"message",
		"scope",
		"level"
	],
	maxCacheSize: 1e3
};
const DEFAULT_CIRCUIT_BREAKER_CONFIG = {
	enabled: false,
	failureThreshold: 5,
	resetTimeout: 3e4,
	successThreshold: 3
};
const DEFAULT_CONFIG = {
	enableCallsite: true,
	enableEnvInfo: true,
	enableStateSnapshot: false,
	enableCausalLinks: true,
	enableMetrics: true,
	enableConsole: true,
	stateSelectors: [],
	maxBufferSize: 1e3,
	logLevel: "info",
	appVersion: "1.0.0",
	pollingInterval: 250,
	customLevels: [],
	rateLimiting: DEFAULT_RATE_LIMIT_CONFIG,
	deduplication: DEFAULT_DEDUP_CONFIG,
	circuitBreaker: DEFAULT_CIRCUIT_BREAKER_CONFIG
};
var SimpleEventBus = class {
	subscribers = [];
	middleware = [];
	buffer = [];
	maxBufferSize;
	rateLimiter;
	deduplicator;
	circuitBreaker;
	metrics;
	enableMetrics;
	constructor(config = {}) {
		if (typeof config === "number") config = { maxBufferSize: config };
		this.maxBufferSize = config.maxBufferSize || 1e3;
		this.enableMetrics = config.enableMetrics ?? true;
		this.rateLimiter = new RateLimiter({
			...DEFAULT_RATE_LIMIT_CONFIG,
			...config.rateLimiting
		});
		this.deduplicator = new Deduplicator({
			...DEFAULT_DEDUP_CONFIG,
			...config.deduplication
		});
		this.circuitBreaker = new CircuitBreaker({
			...DEFAULT_CIRCUIT_BREAKER_CONFIG,
			...config.circuitBreaker
		}, { onStateChange: (state) => {
			if (this.enableMetrics) this.metrics.setCircuitState(state);
		} });
		this.metrics = new MetricsCollector();
	}
	publish(entry) {
		if (!entry.__internal?.isReplay && !entry.skipDedup) {
			if (this.deduplicator.isDuplicate(entry).isDuplicate) {
				if (this.enableMetrics) this.metrics.recordDeduplicated();
				return;
			}
		}
		if (!entry.__internal?.isReplay && !entry.skipRateLimit) {
			const rateLimitResult = this.rateLimiter.shouldAllow(entry);
			if (!rateLimitResult.allowed) {
				if (this.enableMetrics) this.metrics.recordDropped();
				return;
			}
			if (rateLimitResult.sampled) {
				entry.__internal = entry.__internal || {};
				entry.__internal.sampled = true;
				if (this.enableMetrics) this.metrics.recordSampled();
			}
		}
		try {
			this.circuitBreaker.executeSync(() => {
				this.doPublish(entry);
			});
			if (this.enableMetrics) {
				this.metrics.recordPublished();
				this.metrics.setBufferSize(this.buffer.length);
				this.metrics.setSubscriberCount(this.subscribers.length);
			}
		} catch {
			if (this.enableMetrics) this.metrics.recordDropped();
		}
	}
	doPublish(entry) {
		let index = 0;
		const runNext = () => {
			if (index >= this.middleware.length) {
				this.subscribers.forEach((sub) => sub(entry));
				this.addToBuffer(entry);
				return;
			}
			const mw = this.middleware[index];
			index++;
			mw(entry, runNext);
		};
		runNext();
	}
	subscribe(fn) {
		this.subscribers.push(fn);
		if (this.enableMetrics) this.metrics.setSubscriberCount(this.subscribers.length);
		return () => {
			const idx = this.subscribers.indexOf(fn);
			if (idx >= 0) {
				this.subscribers.splice(idx, 1);
				if (this.enableMetrics) this.metrics.setSubscriberCount(this.subscribers.length);
			}
		};
	}
	use(middleware) {
		this.middleware.push(middleware);
	}
	getReplayBuffer() {
		return [...this.buffer];
	}
	getMetrics() {
		return this.metrics.getBusMetrics();
	}
	/**
	* Get the rate limiter instance for advanced configuration
	*/
	getRateLimiter() {
		return this.rateLimiter;
	}
	/**
	* Get the deduplicator instance for advanced configuration
	*/
	getDeduplicator() {
		return this.deduplicator;
	}
	/**
	* Get the circuit breaker instance for advanced configuration
	*/
	getCircuitBreaker() {
		return this.circuitBreaker;
	}
	/**
	* Clear the event buffer
	*/
	clearBuffer() {
		this.buffer.length = 0;
		if (this.enableMetrics) this.metrics.setBufferSize(0);
	}
	/**
	* Reset all state
	*/
	reset() {
		this.buffer.length = 0;
		this.middleware.length = 0;
		this.rateLimiter.reset();
		this.deduplicator.reset();
		this.circuitBreaker.reset();
		this.metrics.reset();
	}
	addToBuffer(entry) {
		this.buffer.push(entry);
		if (this.buffer.length > this.maxBufferSize) this.buffer.shift();
	}
};
let counter = 0;
const base = Date.now().toString(36);
function generateId$1() {
	return `${base}-${++counter}`;
}
function now() {
	return Date.now();
}
function extractCallsite(depth = 2) {
	try {
		const stack = (/* @__PURE__ */ new Error()).stack;
		if (!stack) return void 0;
		const callerLine = stack.split("\n")[depth];
		if (!callerLine) return void 0;
		const match = callerLine.match(/at\s+(.+?)\s+\((.+?):(\d+):(\d+)\)/) || callerLine.match(/at\s+(.+?):(\d+):(\d+)/);
		if (match) {
			const [, func, file, line, column] = match;
			return `${file}:${line}:${column}${func ? ` (${func})` : ""}`;
		}
		return callerLine.trim();
	} catch {
		return;
	}
}
/**
* Detect the current runtime platform
*/
function detectPlatform() {
	if (typeof globalThis !== "undefined" && "Deno" in globalThis) return "deno";
	if (typeof globalThis !== "undefined" && "Bun" in globalThis) return "bun";
	if (typeof globalThis !== "undefined" && "caches" in globalThis && typeof globalThis.caches === "object" && !("window" in globalThis)) return "cloudflare-workers";
	if (typeof globalThis !== "undefined" && "EdgeRuntime" in globalThis) return "edge";
	if (typeof window !== "undefined" && typeof document !== "undefined") return "browser";
	if (typeof process !== "undefined" && process.versions && process.versions.node) return "node";
	return "unknown";
}
/**
* Get environment information based on the current platform
*/
function getEnvInfo(config) {
	const platform = detectPlatform();
	const env = {
		platform,
		appVersion: config.appVersion
	};
	switch (platform) {
		case "browser":
			if (typeof navigator !== "undefined") env.userAgent = navigator.userAgent;
			if (typeof window !== "undefined") {
				env.url = window.location?.href;
				if (typeof document !== "undefined") env.referrer = document.referrer;
			}
			break;
		case "node":
			if (typeof process !== "undefined") {
				env.nodeVersion = process.version;
				env.arch = process.arch;
				if (process.env.NODE_ENV) env.nodeEnv = process.env.NODE_ENV;
			}
			break;
		case "deno":
			try {
				const Deno = globalThis.Deno;
				if (Deno?.version) {
					env.denoVersion = Deno.version.deno;
					env.v8Version = Deno.version.v8;
					env.typescriptVersion = Deno.version.typescript;
				}
				if (Deno?.build) {
					env.os = Deno.build.os;
					env.arch = Deno.build.arch;
				}
			} catch {}
			break;
		case "bun":
			try {
				const Bun = globalThis.Bun;
				if (Bun?.version) env.bunVersion = Bun.version;
				if (Bun?.revision) env.bunRevision = Bun.revision;
			} catch {}
			break;
		case "cloudflare-workers":
			env.runtime = "cloudflare-workers";
			break;
		case "edge": try {
			env.edgeRuntime = globalThis.EdgeRuntime;
		} catch {}
	}
	return env;
}
/**
* Capture a snapshot of application state using configured selectors
* Now supports named selectors for better organization
*/
function captureStateSnapshot(config) {
	if (!config.stateSelectors || config.stateSelectors.length === 0) return;
	const snapshot = {};
	for (let index = 0; index < config.stateSelectors.length; index++) {
		const selectorConfig = config.stateSelectors[index];
		const selector = typeof selectorConfig === "function" ? selectorConfig : selectorConfig.selector;
		const name = typeof selectorConfig === "function" ? `selector_${index}` : selectorConfig.name || `selector_${index}`;
		try {
			const state = selector();
			if (state !== void 0 && state !== null) snapshot[name] = deepClone(state);
		} catch (err) {
			snapshot[`${name}_error`] = err instanceof Error ? err.message : String(err);
		}
	}
	return Object.keys(snapshot).length > 0 ? snapshot : void 0;
}
var CausalGraph = class {
	nodes = /* @__PURE__ */ new Map();
	scopeLastEvent = /* @__PURE__ */ new Map();
	globalLastEvent;
	maxNodes = 1e4;
	/**
	* Add a new event to the causal graph
	*/
	addEvent(eventId, scope, causeEventIds) {
		const node = {
			eventId,
			scope,
			timestamp: Date.now(),
			causes: causeEventIds || [],
			effects: []
		};
		if (causeEventIds) for (const causeId of causeEventIds) {
			const causeNode = this.nodes.get(causeId);
			if (causeNode) causeNode.effects.push(eventId);
		}
		this.nodes.set(eventId, node);
		this.scopeLastEvent.set(scope, eventId);
		this.globalLastEvent = eventId;
		if (this.nodes.size > this.maxNodes) this.pruneOldest(Math.floor(this.maxNodes * .1));
	}
	/**
	* Get the causal link for a new event
	*/
	getCausalLink(scope, previousEventId) {
		if (previousEventId) return previousEventId;
		return this.scopeLastEvent.get(scope) || this.globalLastEvent;
	}
	/**
	* Get all causes (direct and transitive) for an event
	*/
	getCauses(eventId, depth = Infinity) {
		const causes = /* @__PURE__ */ new Set();
		const visited = /* @__PURE__ */ new Set();
		const traverse = (id, currentDepth) => {
			if (visited.has(id) || currentDepth > depth) return;
			visited.add(id);
			const node = this.nodes.get(id);
			if (!node) return;
			for (const causeId of node.causes) {
				causes.add(causeId);
				traverse(causeId, currentDepth + 1);
			}
		};
		traverse(eventId, 0);
		return Array.from(causes);
	}
	/**
	* Get all effects (direct and transitive) for an event
	*/
	getEffects(eventId, depth = Infinity) {
		const effects = /* @__PURE__ */ new Set();
		const visited = /* @__PURE__ */ new Set();
		const traverse = (id, currentDepth) => {
			if (visited.has(id) || currentDepth > depth) return;
			visited.add(id);
			const node = this.nodes.get(id);
			if (!node) return;
			for (const effectId of node.effects) {
				effects.add(effectId);
				traverse(effectId, currentDepth + 1);
			}
		};
		traverse(eventId, 0);
		return Array.from(effects);
	}
	/**
	* Get the causal chain from root to an event
	*/
	getCausalChain(eventId) {
		const chain = [];
		let currentId = eventId;
		const visited = /* @__PURE__ */ new Set();
		while (currentId && !visited.has(currentId)) {
			visited.add(currentId);
			chain.unshift(currentId);
			const node = this.nodes.get(currentId);
			if (!node || node.causes.length === 0) break;
			currentId = node.causes[0];
		}
		return chain;
	}
	/**
	* Get node information
	*/
	getNode(eventId) {
		return this.nodes.get(eventId);
	}
	/**
	* Check if two events are causally related
	*/
	areCausallyRelated(eventId1, eventId2) {
		const causes1 = this.getCauses(eventId1);
		const effects1 = this.getEffects(eventId1);
		return causes1.includes(eventId2) || effects1.includes(eventId2);
	}
	/**
	* Get events in the same scope
	*/
	getEventsByScope(scope) {
		const events = [];
		for (const [id, node] of this.nodes) if (node.scope === scope) events.push(id);
		return events;
	}
	/**
	* Prune oldest nodes to stay within memory limits
	*/
	pruneOldest(count) {
		const sortedNodes = Array.from(this.nodes.entries()).sort(([, a], [, b]) => a.timestamp - b.timestamp).slice(0, count);
		for (const [id] of sortedNodes) {
			const node = this.nodes.get(id);
			if (node) {
				for (const causeId of node.causes) {
					const causeNode = this.nodes.get(causeId);
					if (causeNode) causeNode.effects = causeNode.effects.filter((e) => e !== id);
				}
				for (const effectId of node.effects) {
					const effectNode = this.nodes.get(effectId);
					if (effectNode) effectNode.causes = effectNode.causes.filter((c) => c !== id);
				}
			}
			this.nodes.delete(id);
		}
	}
	/**
	* Clear all causal links
	*/
	clear() {
		this.nodes.clear();
		this.scopeLastEvent.clear();
		this.globalLastEvent = void 0;
	}
	/**
	* Get statistics about the causal graph
	*/
	getStats() {
		let totalCauses = 0;
		let totalEffects = 0;
		for (const node of this.nodes.values()) {
			totalCauses += node.causes.length;
			totalEffects += node.effects.length;
		}
		const count = this.nodes.size || 1;
		return {
			nodeCount: this.nodes.size,
			avgCauses: totalCauses / count,
			avgEffects: totalEffects / count
		};
	}
};
const globalCausalGraph = new CausalGraph();
const scopeLastEvent = /* @__PURE__ */ new Map();
function getCausalLink(scope, previousEventId) {
	return globalCausalGraph.getCausalLink(scope, previousEventId);
}
function updateCausalLink(scope, eventId, causeEventIds) {
	globalCausalGraph.addEvent(eventId, scope, causeEventIds);
	scopeLastEvent.set(scope, eventId);
}
function enrichEvent(input, config, previousEventId) {
	const id = generateId$1();
	const timestamp = now();
	const tags = [...input.inheritedTags || [], ...input.options?.tags || []];
	const entry = {
		id,
		timestamp,
		level: input.level,
		scope: input.scope,
		message: input.message,
		tags,
		cause: input.inheritedCause || input.options?.cause,
		causeEventId: input.inheritedCauseEventId || input.options?.causeEventId,
		suggest: input.options?.suggest
	};
	if (input.options?.state) entry.state = { ...input.options.state };
	if (config.enableCallsite && !entry.__internal?.isReplay) entry.callsite = extractCallsite(4);
	if (config.enableEnvInfo && !entry.__internal?.isReplay) entry.env = getEnvInfo(config);
	if (config.enableStateSnapshot && !entry.__internal?.isReplay) {
		const snapshot = captureStateSnapshot(config);
		if (snapshot) entry.state = {
			...entry.state,
			...snapshot
		};
	}
	if (config.enableCausalLinks && !entry.__internal?.isReplay) {
		const causalLink = getCausalLink(input.scope, previousEventId);
		if (causalLink) entry.previousEventId = causalLink;
	}
	return entry;
}
var WatcherEngine = class {
	logger;
	config;
	watchers = /* @__PURE__ */ new Map();
	whenHandlers = /* @__PURE__ */ new Map();
	circuitBreaker;
	disposed = false;
	constructor(logger, config) {
		this.logger = logger;
		this.config = config;
		this.circuitBreaker = new CircuitBreaker({
			...DEFAULT_CIRCUIT_BREAKER_CONFIG,
			enabled: config.circuitBreaker?.enabled ?? false,
			...config.circuitBreaker
		}, {
			onOpen: () => {
				this.logger.warn("WatcherEngine circuit breaker opened: too many errors", { tags: ["watcher", "circuit-breaker"] });
			},
			onClose: () => {
				this.logger.info("WatcherEngine circuit breaker closed: recovered", { tags: ["watcher", "circuit-breaker"] });
			}
		});
	}
	watch(source, label) {
		if (this.disposed) throw new Error("WatcherEngine has been disposed");
		const id = this.generateId();
		const getValue = typeof source === "function" ? source : () => source;
		const handle = {
			id,
			getValue,
			label,
			lastValue: void 0,
			errorCount: 0,
			disposed: false
		};
		const check = () => {
			if (handle.disposed || this.disposed) return;
			try {
				this.circuitBreaker.executeSync(() => {
					const currentValue = getValue();
					if (!deepEqual(currentValue, handle.lastValue)) {
						const changeLabel = label || `watch_${id}`;
						let message;
						if (typeof currentValue === "object" && currentValue !== null) message = `${changeLabel}: state changed`;
						else message = `${changeLabel}: ${this.formatValue(handle.lastValue)} -> ${this.formatValue(currentValue)}`;
						this.logger.info(message, {
							tags: ["watch"],
							state: {
								[`${changeLabel}_prev`]: deepClone(handle.lastValue),
								[`${changeLabel}_current`]: deepClone(currentValue)
							}
						});
						handle.lastValue = deepClone(currentValue);
					}
					handle.errorCount = 0;
				});
			} catch (err) {
				handle.errorCount++;
				if (handle.errorCount <= 3 || handle.errorCount % 10 === 0) this.logger.error(`Watch error for ${label || id} (count: ${handle.errorCount})`, {
					tags: ["watch", "error"],
					state: { error: err instanceof Error ? err.message : String(err) }
				});
				if (handle.errorCount >= 50) {
					this.logger.error(`Watch ${label || id} disposed due to repeated errors`, { tags: [
						"watch",
						"error",
						"auto-disposed"
					] });
					this.disposeWatcher(id);
				}
			}
		};
		check();
		handle.intervalId = setInterval(check, this.config.pollingInterval || 250);
		this.watchers.set(id, handle);
		return { dispose: () => this.disposeWatcher(id) };
	}
	when(source, predicate, onTrigger) {
		if (this.disposed) throw new Error("WatcherEngine has been disposed");
		const id = this.generateId();
		const getValue = typeof source === "function" ? source : () => source;
		const handler = {
			id,
			getValue,
			predicate,
			onTrigger,
			lastValue: void 0,
			intervalId: null,
			errorCount: 0,
			disposed: false
		};
		const check = () => {
			if (handler.disposed || this.disposed) return;
			try {
				this.circuitBreaker.executeSync(() => {
					const currentValue = getValue();
					const prevClone = handler.lastValue !== void 0 ? deepClone(handler.lastValue) : void 0;
					const currClone = deepClone(currentValue);
					if (predicate(prevClone, currClone)) onTrigger(currClone, prevClone);
					handler.lastValue = currClone;
					handler.errorCount = 0;
				});
			} catch (err) {
				handler.errorCount++;
				if (handler.errorCount <= 3 || handler.errorCount % 10 === 0) this.logger.error(`When condition error for ${id} (count: ${handler.errorCount})`, {
					tags: ["when", "error"],
					state: { error: err instanceof Error ? err.message : String(err) }
				});
				if (handler.errorCount >= 50) {
					this.logger.error(`When handler ${id} disposed due to repeated errors`, { tags: [
						"when",
						"error",
						"auto-disposed"
					] });
					this.disposeWhenHandler(id);
				}
			}
		};
		handler.intervalId = setInterval(check, this.config.pollingInterval || 250);
		this.whenHandlers.set(id, handler);
		return { dispose: () => this.disposeWhenHandler(id) };
	}
	disposeWatcher(id) {
		const watcher = this.watchers.get(id);
		if (watcher) {
			watcher.disposed = true;
			if (watcher.intervalId) clearInterval(watcher.intervalId);
			this.watchers.delete(id);
		}
	}
	disposeWhenHandler(id) {
		const handler = this.whenHandlers.get(id);
		if (handler) {
			handler.disposed = true;
			if (handler.intervalId) clearInterval(handler.intervalId);
			this.whenHandlers.delete(id);
		}
	}
	generateId() {
		return Math.random().toString(36).substring(2, 11);
	}
	formatValue(value) {
		if (value === void 0) return "undefined";
		if (value === null) return "null";
		if (typeof value === "string") return `"${value}"`;
		if (typeof value === "number" || typeof value === "boolean") return String(value);
		if (Array.isArray(value)) return `Array(${value.length})`;
		if (typeof value === "object") return `Object(${Object.keys(value).length} keys)`;
		return String(value);
	}
	/**
	* Get the number of active watchers
	*/
	getWatcherCount() {
		return this.watchers.size + this.whenHandlers.size;
	}
	/**
	* Get circuit breaker state
	*/
	getCircuitState() {
		return this.circuitBreaker.getState();
	}
	/**
	* Dispose all watchers and clean up
	*/
	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		this.watchers.forEach((watcher) => {
			watcher.disposed = true;
			if (watcher.intervalId) clearInterval(watcher.intervalId);
		});
		this.whenHandlers.forEach((handler) => {
			handler.disposed = true;
			if (handler.intervalId) clearInterval(handler.intervalId);
		});
		this.watchers.clear();
		this.whenHandlers.clear();
	}
	/**
	* Check if the engine has been disposed
	*/
	isDisposed() {
		return this.disposed;
	}
};
const BUILTIN_LEVELS$1 = {
	debug: 0,
	info: 1,
	warn: 2,
	error: 3
};
var ScopedLogger = class ScopedLogger {
	scope;
	config;
	bus;
	lastEventId;
	inheritedTags = [];
	inheritedCause;
	inheritedCauseEventId;
	watcherEngine;
	disposed = false;
	levelSeverities;
	constructor(scope, config, bus, lastEventId) {
		this.scope = scope;
		this.config = config;
		this.bus = bus;
		this.lastEventId = lastEventId;
		this.watcherEngine = new WatcherEngine(this, config);
		this.levelSeverities = { ...BUILTIN_LEVELS$1 };
		if (config.customLevels) for (const level of config.customLevels) this.levelSeverities[level.name] = level.severity;
	}
	event(message, options) {
		this.log("info", message, options);
	}
	info(message, options) {
		this.log("info", message, options);
	}
	warn(message, options) {
		this.log("warn", message, options);
	}
	error(message, options) {
		this.log("error", message, options);
	}
	debug(message, options) {
		this.log("debug", message, options);
	}
	/**
	* Log with any level (built-in or custom)
	*/
	log(level, message, options) {
		if (this.disposed) {
			console.warn(`Attempted to log on disposed logger (scope: ${this.scope})`);
			return;
		}
		if (!(level in this.levelSeverities)) {
			console.warn(`Unknown log level: ${level}, defaulting to info`);
			level = "info";
		}
		const minLevel = this.config.logLevel || "info";
		const minSeverity = this.levelSeverities[minLevel] ?? 1;
		if ((this.levelSeverities[level] ?? 1) < minSeverity) return;
		const entry = enrichEvent({
			level,
			scope: this.scope,
			message,
			options,
			inheritedTags: this.inheritedTags,
			inheritedCause: this.inheritedCause,
			inheritedCauseEventId: this.inheritedCauseEventId
		}, this.config, this.lastEventId);
		const causeEventIds = this.inheritedCauseEventId ? [this.inheritedCauseEventId] : void 0;
		updateCausalLink(this.scope, entry.id, causeEventIds);
		this.lastEventId = entry.id;
		this.bus.publish(entry);
	}
	tag(...tags) {
		const newLogger = new ScopedLogger(this.scope, this.config, this.bus, this.lastEventId);
		newLogger.inheritedTags = [...this.inheritedTags, ...tags];
		newLogger.inheritedCause = this.inheritedCause;
		newLogger.inheritedCauseEventId = this.inheritedCauseEventId;
		return newLogger;
	}
	causedBy(messageOrEvent) {
		const newLogger = new ScopedLogger(this.scope, this.config, this.bus, this.lastEventId);
		newLogger.inheritedTags = [...this.inheritedTags];
		if (typeof messageOrEvent === "string") newLogger.inheritedCause = messageOrEvent;
		else {
			newLogger.inheritedCause = messageOrEvent.message;
			newLogger.inheritedCauseEventId = messageOrEvent.id;
		}
		return newLogger;
	}
	watch(source, label) {
		if (this.disposed) throw new Error(`Cannot create watch on disposed logger (scope: ${this.scope})`);
		return this.watcherEngine.watch(source, label);
	}
	when(source, predicate, onTrigger) {
		if (this.disposed) throw new Error(`Cannot create when handler on disposed logger (scope: ${this.scope})`);
		return this.watcherEngine.when(source, predicate, onTrigger);
	}
	/**
	* Get the number of active watchers on this logger
	*/
	getWatcherCount() {
		return this.watcherEngine.getWatcherCount();
	}
	/**
	* Dispose this logger and all its watchers
	*/
	dispose() {
		if (this.disposed) return;
		this.disposed = true;
		this.watcherEngine.dispose();
	}
	/**
	* Check if this logger has been disposed
	*/
	isDisposed() {
		return this.disposed;
	}
};
const VALID_LOG_LEVELS = [
	"debug",
	"info",
	"warn",
	"error"
];
function validateConfig(config) {
	const errors = [];
	const warnings = [];
	if (config.enableCallsite !== void 0 && typeof config.enableCallsite !== "boolean") errors.push("enableCallsite must be a boolean");
	if (config.enableEnvInfo !== void 0 && typeof config.enableEnvInfo !== "boolean") errors.push("enableEnvInfo must be a boolean");
	if (config.enableStateSnapshot !== void 0 && typeof config.enableStateSnapshot !== "boolean") errors.push("enableStateSnapshot must be a boolean");
	if (config.enableCausalLinks !== void 0 && typeof config.enableCausalLinks !== "boolean") errors.push("enableCausalLinks must be a boolean");
	if (config.stateSelectors !== void 0) if (!Array.isArray(config.stateSelectors)) errors.push("stateSelectors must be an array");
	else config.stateSelectors.forEach((selector, index) => {
		if (typeof selector !== "function") errors.push(`stateSelectors[${index}] must be a function`);
	});
	if (config.maxBufferSize !== void 0) {
		if (typeof config.maxBufferSize !== "number") errors.push("maxBufferSize must be a number");
		else if (config.maxBufferSize < 1) errors.push("maxBufferSize must be at least 1");
		else if (config.maxBufferSize > 1e5) warnings.push("maxBufferSize is very large (>100000), this may cause memory issues");
	}
	if (config.logLevel !== void 0) {
		if (!VALID_LOG_LEVELS.includes(config.logLevel)) errors.push(`logLevel must be one of: ${VALID_LOG_LEVELS.join(", ")}`);
	}
	if (config.appVersion !== void 0 && typeof config.appVersion !== "string") errors.push("appVersion must be a string");
	if (config.pollingInterval !== void 0) {
		if (typeof config.pollingInterval !== "number") errors.push("pollingInterval must be a number");
		else if (config.pollingInterval < 10) errors.push("pollingInterval must be at least 10ms");
		else if (config.pollingInterval < 50) warnings.push("pollingInterval is very low (<50ms), this may impact performance");
	}
	if (config.rateLimiting !== void 0) if (typeof config.rateLimiting !== "object" || config.rateLimiting === null) errors.push("rateLimiting must be an object");
	else {
		const rl = config.rateLimiting;
		if (rl.enabled !== void 0 && typeof rl.enabled !== "boolean") errors.push("rateLimiting.enabled must be a boolean");
		if (rl.maxEventsPerSecond !== void 0) {
			if (typeof rl.maxEventsPerSecond !== "number") errors.push("rateLimiting.maxEventsPerSecond must be a number");
			else if (rl.maxEventsPerSecond < 1) errors.push("rateLimiting.maxEventsPerSecond must be at least 1");
		}
		if (rl.samplingRate !== void 0) {
			if (typeof rl.samplingRate !== "number") errors.push("rateLimiting.samplingRate must be a number");
			else if (rl.samplingRate < 0 || rl.samplingRate > 1) errors.push("rateLimiting.samplingRate must be between 0 and 1");
		}
	}
	if (config.deduplication !== void 0) if (typeof config.deduplication !== "object" || config.deduplication === null) errors.push("deduplication must be an object");
	else {
		const dd = config.deduplication;
		if (dd.enabled !== void 0 && typeof dd.enabled !== "boolean") errors.push("deduplication.enabled must be a boolean");
		if (dd.windowMs !== void 0) {
			if (typeof dd.windowMs !== "number") errors.push("deduplication.windowMs must be a number");
			else if (dd.windowMs < 100) errors.push("deduplication.windowMs must be at least 100ms");
		}
		if (dd.fields !== void 0) if (!Array.isArray(dd.fields)) errors.push("deduplication.fields must be an array");
		else {
			const validFields = [
				"message",
				"scope",
				"level",
				"tags",
				"state"
			];
			dd.fields.forEach((field, index) => {
				if (typeof field !== "string") errors.push(`deduplication.fields[${index}] must be a string`);
				else if (!validFields.includes(field)) errors.push(`deduplication.fields[${index}] "${field}" is not a valid field. Valid fields: ${validFields.join(", ")}`);
			});
		}
	}
	if (config.customLevels !== void 0) if (!Array.isArray(config.customLevels)) errors.push("customLevels must be an array");
	else {
		const seenNames = /* @__PURE__ */ new Set();
		const reservedNames = ["log", "event"];
		config.customLevels.forEach((level, index) => {
			if (typeof level.name !== "string" || level.name.trim() === "") errors.push(`customLevels[${index}].name must be a non-empty string`);
			else {
				if (seenNames.has(level.name)) errors.push(`customLevels[${index}].name "${level.name}" is a duplicate`);
				seenNames.add(level.name);
				if (reservedNames.includes(level.name.toLowerCase())) errors.push(`customLevels[${index}].name "${level.name}" is a reserved method name`);
				if (VALID_LOG_LEVELS.includes(level.name)) warnings.push(`customLevels[${index}].name "${level.name}" shadows a built-in level`);
			}
			if (typeof level.severity !== "number") errors.push(`customLevels[${index}].severity must be a number`);
		});
	}
	return {
		valid: errors.length === 0,
		errors,
		warnings
	};
}
/**
* Persistence manager for batched writes
*/
var PersistenceManager = class {
	buffer = [];
	flushTimer = null;
	config;
	constructor(config) {
		this.config = config;
		if (config.enabled && config.flushInterval) this.startAutoFlush();
	}
	/**
	* Add an entry to the persistence buffer
	*/
	add(entry) {
		if (!this.config.enabled) return;
		this.buffer.push(entry);
		if (this.config.batchSize && this.buffer.length >= this.config.batchSize) this.flush();
	}
	/**
	* Flush the buffer to the adapter
	*/
	async flush() {
		if (this.buffer.length === 0) return;
		const toFlush = [...this.buffer];
		this.buffer = [];
		try {
			await this.config.adapter.write(toFlush);
		} catch (error) {
			if (this.buffer.length < 1e4) this.buffer = [...toFlush, ...this.buffer];
			throw error;
		}
	}
	/**
	* Start auto-flush timer
	*/
	startAutoFlush() {
		if (this.flushTimer) return;
		this.flushTimer = setInterval(() => {
			this.flush().catch(console.error);
		}, this.config.flushInterval);
	}
	/**
	* Stop auto-flush and close adapter
	*/
	async close() {
		if (this.flushTimer) {
			clearInterval(this.flushTimer);
			this.flushTimer = null;
		}
		await this.flush();
		await this.config.adapter.close?.();
	}
	/**
	* Get buffer size
	*/
	getBufferSize() {
		return this.buffer.length;
	}
};
function createSatori(config = {}) {
	const validation = validateConfig(config);
	if (!validation.valid) throw new Error(`Invalid Satori configuration:\n${validation.errors.join("\n")}`);
	if (validation.warnings.length > 0) console.warn("Satori configuration warnings:", validation.warnings);
	const resolvedConfig = {
		...DEFAULT_CONFIG,
		...config,
		rateLimiting: {
			...DEFAULT_CONFIG.rateLimiting,
			...config.rateLimiting
		},
		deduplication: {
			...DEFAULT_CONFIG.deduplication,
			...config.deduplication
		},
		circuitBreaker: {
			...DEFAULT_CONFIG.circuitBreaker,
			...config.circuitBreaker
		}
	};
	const bus = new SimpleEventBus({
		maxBufferSize: resolvedConfig.maxBufferSize,
		rateLimiting: resolvedConfig.rateLimiting,
		deduplication: resolvedConfig.deduplication,
		circuitBreaker: resolvedConfig.circuitBreaker,
		enableMetrics: resolvedConfig.enableMetrics
	});
	if (!(typeof process !== "undefined" && process.env?.NODE_ENV === "test") && resolvedConfig.enableConsole !== false && typeof console !== "undefined") bus.subscribe((entry) => {
		const level = entry.level;
		(console[level === "debug" ? "log" : level] ?? console.log)(`[${entry.scope}] ${entry.message}`, entry);
	});
	const rootLogger = new ScopedLogger("root", resolvedConfig, bus);
	const loggers = /* @__PURE__ */ new Map();
	loggers.set("root", rootLogger);
	let persistenceManager = null;
	if (resolvedConfig.persistence?.enabled) {
		persistenceManager = new PersistenceManager(resolvedConfig.persistence);
		bus.subscribe((entry) => {
			persistenceManager?.add(entry);
		});
	}
	const metrics = new MetricsCollector();
	const startTime = Date.now();
	return {
		config: resolvedConfig,
		bus,
		rootLogger,
		createLogger(scope) {
			const logger = new ScopedLogger(scope, resolvedConfig, bus);
			loggers.set(scope, logger);
			metrics.setLoggerCount(loggers.size);
			return logger;
		},
		getMetrics() {
			let watcherCount = 0;
			for (const logger of loggers.values()) if (!logger.isDisposed()) watcherCount += logger.getWatcherCount();
			metrics.setWatcherCount(watcherCount);
			return {
				bus: bus.getMetrics(),
				loggerCount: loggers.size,
				watcherCount,
				circuitState: bus.getCircuitBreaker().getState(),
				uptime: Date.now() - startTime
			};
		},
		async flush() {
			if (persistenceManager) await persistenceManager.flush();
		},
		dispose() {
			for (const logger of loggers.values()) logger.dispose();
			loggers.clear();
			const buffer = bus.getReplayBuffer?.();
			if (buffer) buffer.length = 0;
			bus.reset();
			if (persistenceManager) persistenceManager.close().catch(console.error);
		}
	};
}
//#endregion
//#region src/kernel/config.ts
let currentConfig = {
	lockViolation: "throw",
	satori: createSatori({ logLevel: "debug" })
};
function configureSairin(config) {
	if (config.lockViolation !== void 0) currentConfig.lockViolation = config.lockViolation;
	if (config.satori !== void 0) currentConfig.satori = config.satori;
}
function getSairinConfig() {
	return currentConfig;
}
function getSairinLogger() {
	return currentConfig.satori.createLogger("sairin");
}
//#endregion
//#region src/kernel/graph.ts
const nodeRegistry = /* @__PURE__ */ new Map();
function pathToString(p) {
	return p.raw;
}
function getOrCreateNode(p, kind) {
	const key = pathToString(p);
	let node = nodeRegistry.get(key);
	if (!node) {
		node = createNode(p, kind);
		nodeRegistry.set(key, node);
	}
	if (node.kind !== kind) throw new TypeError(`Node kind mismatch for path "${key}": existing=${node.kind} requested=${kind}`);
	return node;
}
function createNode(p, kind) {
	const node = {
		path: p,
		kind,
		version: 0,
		subscribers: /* @__PURE__ */ new Set()
	};
	if (kind === "signal") return {
		...node,
		kind: "signal",
		value: void 0
	};
	if (kind === "derived") return {
		...node,
		kind: "derived",
		compute: void 0,
		cached: void 0,
		dirty: true
	};
	return {
		...node,
		kind: "effect",
		fn: void 0,
		cleanup: void 0,
		disposed: false
	};
}
function getNode(p) {
	return nodeRegistry.get(pathToString(p));
}
function hasNode(p) {
	return nodeRegistry.has(pathToString(p));
}
function deleteNode(p) {
	return nodeRegistry.delete(pathToString(p));
}
function getAllNodes() {
	return nodeRegistry.values();
}
function getNodesUnder(prefix) {
	const result = [];
	const prefixStr = prefix.raw;
	for (const node of nodeRegistry.values()) {
		const isExactMatch = node.path.raw === prefixStr;
		const hasProperPrefix = prefixStr === "/" ? node.path.raw.startsWith("/") : node.path.raw.startsWith(prefixStr + "/");
		if (isExactMatch || hasProperPrefix || matchesPath(prefix, node.path)) result.push(node);
	}
	return result;
}
function subscribe(node, fn) {
	node.subscribers.add(fn);
	return () => {
		node.subscribers.delete(fn);
	};
}
function unsubscribe(node, fn) {
	node.subscribers.delete(fn);
}
function notifySubscribers(node) {
	node.version++;
	const called = /* @__PURE__ */ new Set();
	for (const fn of node.subscribers) {
		if (called.has(fn)) continue;
		called.add(fn);
		fn();
	}
}
function watch(pattern, callback) {
	const nodeHandlers = /* @__PURE__ */ new Map();
	const checkAndSubscribe = (node) => {
		if (matchesPath(pattern, node.path)) {
			const handler = () => callback(node.path, node.kind);
			node.subscribers.add(handler);
			const handlers = nodeHandlers.get(node);
			if (handlers) handlers.add(handler);
			else nodeHandlers.set(node, /* @__PURE__ */ new Set([handler]));
		}
	};
	for (const node of nodeRegistry.values()) checkAndSubscribe(node);
	return () => {
		for (const [node, handlers] of nodeHandlers) for (const handler of handlers) node.subscribers.delete(handler);
		nodeHandlers.clear();
	};
}
const aliases = /* @__PURE__ */ new Map();
function alias(aliasPath, targetPath) {
	aliases.set(aliasPath.raw, targetPath);
}
function resolveAlias(path) {
	return aliases.get(path.raw);
}
function unalias(aliasPath) {
	return aliases.delete(aliasPath.raw);
}
function isAlias(path) {
	return aliases.has(path.raw);
}
function trackNode(node) {
	const computation = getGlobalActiveComputation();
	if (computation) {
		if (!computation.__circularCheck) computation.__circularCheck = /* @__PURE__ */ new Set();
		const nodes = computation.__circularCheck;
		if (nodes.has(node)) {
			getSairinLogger().error(`Circular dependency detected: ${node.path.raw}`, { tags: ["graph", "cycle"] });
			return;
		}
		nodes.add(node);
		subscribe(node, computation);
		nodes.delete(node);
	}
}
function __resetRegistryForTesting() {
	nodeRegistry.clear();
	lockedPaths.clear();
	aliases.clear();
	scheduledCleanupNodes.length = 0;
	cleanupScheduled = false;
	cleanupIndex = 0;
}
const lockedPaths = /* @__PURE__ */ new Map();
function lock(path, options) {
	const key = path.raw;
	lockedPaths.set(key, {
		owner: options.owner,
		shallow: options.shallow ?? false
	});
}
function unlock(path) {
	lockedPaths.delete(path.raw);
}
function isLocked(path) {
	const key = path.raw;
	for (const [lockedKey, lock] of lockedPaths) if (lock.shallow) {
		if (key === lockedKey) return true;
	} else if (key.startsWith(lockedKey + "/") || key === lockedKey) return true;
	return false;
}
function checkLock(path, owner) {
	const key = path.raw;
	for (const [lockedKey, lock] of lockedPaths) {
		if (lock.owner === owner) continue;
		if (lock.shallow) {
			if (key === lockedKey) return false;
		} else if (key.startsWith(lockedKey + "/") || key === lockedKey) return false;
	}
	return true;
}
function handleLockViolation(path, owner, attemptedOwner) {
	const config = getSairinConfig();
	const logger = getSairinLogger();
	const message = `Lock violation: cannot write to "${path.raw}", owned by different scope${attemptedOwner ? ` (attempted by: ${attemptedOwner})` : ""}`;
	if (config.lockViolation === "throw") logger.error(message, { tags: ["lock", "write"] });
	else if (config.lockViolation === "warn") logger.warn(message, { tags: ["lock", "write"] });
	else if (config.lockViolation === "silent") logger.debug(message, { tags: ["lock", "write"] });
	if (config.lockViolation === "throw") throw new Error(message);
}
function assertLock(path, owner, attemptedOwner) {
	if (!checkLock(path, owner)) {
		handleLockViolation(path, owner, attemptedOwner);
		return getSairinConfig().lockViolation === "warn";
	}
	return true;
}
let cleanupScheduled = false;
let cleanupIndex = 0;
const scheduledCleanupNodes = [];
const CLEANUP_CHUNK_SIZE = 10;
const CLEANUP_WARN_THRESHOLD_MS = 100;
function scheduleIncrementalCleanup(nodes, options = {}) {
	const chunkSize = options.chunkSize ?? CLEANUP_CHUNK_SIZE;
	scheduledCleanupNodes.push(...nodes);
	const startTime = Date.now();
	const logger = getSairinLogger();
	const cleanupChunk = () => {
		const chunk = scheduledCleanupNodes.slice(cleanupIndex, cleanupIndex + chunkSize);
		for (const node of chunk) {
			node.subscribers.clear();
			if (node.kind === "derived") {
				node.dirty = true;
				node.cached = void 0;
			}
		}
		cleanupIndex += chunkSize;
		if (cleanupIndex < scheduledCleanupNodes.length) {
			const elapsed = Date.now() - startTime;
			if (elapsed > CLEANUP_WARN_THRESHOLD_MS) logger.warn(`Incremental cleanup falling behind: ${elapsed}ms elapsed`, { tags: ["memory", "gc"] });
			queueMicrotask(cleanupChunk);
		} else {
			scheduledCleanupNodes.length = 0;
			cleanupIndex = 0;
			cleanupScheduled = false;
		}
	};
	if (!cleanupScheduled) {
		cleanupScheduled = true;
		queueMicrotask(cleanupChunk);
	}
}
function capRetainedMemory(nodes) {
	for (const node of nodes) {
		node.subscribers.clear();
		if (node.kind === "derived") {
			node.cached = void 0;
			node.dirty = true;
		}
	}
}
//#endregion
//#region src/kernel/signal.ts
var Signal = class {
	id;
	path;
	_node;
	constructor(path, initial, forceSet = false) {
		this.id = parseInt(generateUniqueId(), 36);
		this.path = path;
		this._node = getOrCreateNode(path, "signal");
		if (forceSet || initial !== void 0) this._node.value = initial;
	}
	get() {
		trackNode(this._node);
		return this._node.value;
	}
	set(next, options) {
		if (isLocked(this.path)) {
			const attempted = options?.owner ?? "";
			if (!assertLock(this.path, attempted, attempted)) return;
		}
		if (Object.is(this._node.value, next)) return;
		this._node.value = next;
		notifySubscribers(this._node);
	}
	update(fn, options) {
		this.set(fn(this._node.value), options);
	}
	subscribe(fn) {
		return subscribe(this._node, fn);
	}
	unsubscribe(fn) {
		unsubscribe(this._node, fn);
	}
	getSubscriberCount() {
		return this._node.subscribers.size;
	}
	peek() {
		return this._node.value;
	}
	get version() {
		return this._node.version;
	}
};
function signal(pathOrInitial, initial) {
	if (isPathKey(pathOrInitial)) {
		let path = pathOrInitial;
		const resolved = resolveAlias(path);
		if (resolved) path = resolved;
		const existingNode = getNode(path);
		if (existingNode && existingNode.kind === "signal") return new Signal(path, existingNode.value, false);
		return new Signal(path, initial, true);
	}
	throw new Error("signal() requires a path as first argument in Sairin");
}
function isSignal(value) {
	return value instanceof Signal;
}
//#endregion
//#region src/kernel/derived.ts
var Derived = class {
	id;
	path;
	_node;
	_tracker = null;
	_sources = /* @__PURE__ */ new Set();
	_isComputing = false;
	constructor(path, fn, options = {}) {
		this.id = parseInt(generateUniqueId(), 36);
		this.path = path;
		this._node = getOrCreateNode(path, "derived");
		this._node.compute = fn;
		if (options.eager) this.recompute();
	}
	recompute() {
		if (this._tracker) for (const source of this._sources) source.subscribers.delete(this._tracker);
		this._sources.clear();
		this._isComputing = true;
		let trackerInitialized = false;
		const trackedVersions = /* @__PURE__ */ new Map();
		const tracker = () => {
			if (this._isComputing || !trackerInitialized) return;
			for (const [source, prevVersion] of trackedVersions) if (source.version !== prevVersion) {
				if (!this._node.dirty) {
					this._node.dirty = true;
					notifySubscribers(this._node);
				}
				return;
			}
		};
		this._tracker = tracker;
		const prevComputation = getGlobalActiveComputation();
		setGlobalActiveComputation(tracker);
		try {
			this._node.cached = this._node.compute();
			this._node.dirty = false;
		} finally {
			const nodes = getAllNodes();
			const newSources = [];
			for (const node of nodes) if (node.subscribers.has(tracker)) {
				newSources.push(node);
				trackedVersions.set(node, node.version);
			}
			trackerInitialized = true;
			this._isComputing = false;
			for (const node of newSources) this._sources.add(node);
			setGlobalActiveComputation(prevComputation);
		}
	}
	get() {
		if (this._node.dirty) this.recompute();
		trackNode(this._node);
		return this._node.cached;
	}
	subscribe(fn) {
		return subscribe(this._node, fn);
	}
	unsubscribe(fn) {
		unsubscribe(this._node, fn);
	}
	getSubscriberCount() {
		return this._node.subscribers.size;
	}
	isDirty() {
		return this._node.dirty;
	}
	peek() {
		if (this._node.dirty) this.recompute();
		return this._node.cached;
	}
	get version() {
		return this._node.version;
	}
};
function derived(path, fn, options) {
	return new Derived(path, fn, options);
}
//#endregion
//#region src/kernel/batch.ts
let pendingEffects = /* @__PURE__ */ new Set();
let flushScheduled = false;
let flushGeneration = 0;
let batchDepth = 0;
function scheduleEffect(fn) {
	pendingEffects.add(fn);
	if (!flushScheduled) {
		flushScheduled = true;
		const capturedGen = flushGeneration;
		queueMicrotask(() => {
			if (capturedGen !== flushGeneration) return;
			flushScheduled = false;
			const effects = [...pendingEffects];
			pendingEffects.clear();
			effects.forEach((effect) => effect());
		});
	}
}
function batch(fn) {
	batchDepth++;
	try {
		fn();
	} finally {
		batchDepth--;
		if (batchDepth === 0 && pendingEffects.size > 0) {
			const effects = [...pendingEffects];
			pendingEffects.clear();
			effects.forEach((effect) => effect());
		}
	}
}
function isFlushing() {
	return flushScheduled;
}
function hasPendingEffects() {
	return pendingEffects.size > 0;
}
function __resetBatchForTesting() {
	pendingEffects.clear();
	flushScheduled = false;
	batchDepth = 0;
	flushGeneration++;
}
//#endregion
//#region src/kernel/effect.ts
let currentEffect = null;
function onCleanup(fn) {
	if (currentEffect) currentEffect.cleanups.push(fn);
}
function runCleanup(cleanups) {
	while (cleanups.length > 0) {
		const fn = cleanups.pop();
		if (fn) fn();
	}
}
function createEffect$1(fn, schedule) {
	let cleanupFn;
	let disposed = false;
	const logger = getSairinLogger();
	const effectContext = { cleanups: [] };
	const runner = () => {
		if (disposed) return;
		runCleanup(effectContext.cleanups);
		if (typeof cleanupFn === "function") cleanupFn();
		const prev = getGlobalActiveComputation();
		const prevEffect = currentEffect;
		currentEffect = effectContext;
		effectContext.cleanups = [];
		setGlobalActiveComputation(runner);
		try {
			cleanupFn = fn();
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error);
			logger.error(`Effect threw: ${message}`, { tags: ["effect", "runtime"] });
		} finally {
			setGlobalActiveComputation(prev);
			currentEffect = prevEffect;
		}
	};
	schedule(runner);
	return () => {
		disposed = true;
		runCleanup(effectContext.cleanups);
		if (typeof cleanupFn === "function") cleanupFn();
	};
}
const effect = (fn) => createEffect$1(fn, scheduleEffect);
const effectSync = (fn) => createEffect$1(fn, (r) => r());
const effectIdle = (fn) => createEffect$1(fn, (runner) => {
	if (typeof requestIdleCallback !== "undefined") requestIdleCallback(() => runner());
	else setTimeout(() => runner(), 0);
});
function untracked(fn) {
	const previousComputation = getGlobalActiveComputation();
	setGlobalActiveComputation(null);
	try {
		return fn();
	} finally {
		setGlobalActiveComputation(previousComputation);
	}
}
//#endregion
//#region src/kernel/index.ts
function createSignal(path, value) {
	return new Signal(path, value);
}
function createMemo(path, fn, options) {
	return new Derived(path, fn, options);
}
function createEffect(fn) {
	return effect(fn);
}
function createEffectSync(fn) {
	return effectSync(fn);
}
function onDispose(fn) {
	onCleanup(fn);
}
function untrack(fn) {
	return untracked(fn);
}
function batched(fn) {
	batch(fn);
}
//#endregion
//#region src/store/reactive.ts
let storeId = 0;
function nextStoreId() {
	return (++storeId).toString(36);
}
function isObject(value) {
	return value !== null && typeof value === "object";
}
function reactive(obj, basePath) {
	const id = nextStoreId();
	const storePath = isPathKey(basePath) ? basePath.raw : basePath || `store_${id}`;
	const result = {};
	const signal$ = signal(path(storePath, "$"), obj);
	for (const key of Object.keys(obj)) {
		const value = obj[key];
		if (Array.isArray(value)) {
			const arrSignal = signal(path(storePath, String(key)), value);
			result[key] = new Proxy(arrSignal, {
				get(target, prop) {
					if (prop === "length") return target.get().length;
					if (typeof prop === "number") return target.get()[prop];
					if (prop === "get") return () => target.get();
					return target.get()[prop];
				},
				set(target, prop, newValue) {
					if (prop === "length") {
						const arr = [...target.get()];
						arr.length = newValue;
						target.set(arr);
						return true;
					}
					if (typeof prop === "number") {
						const arr = [...target.get()];
						arr[prop] = newValue;
						target.set(arr);
						return true;
					}
					return false;
				}
			});
		} else if (isObject(value)) result[key] = reactive(value, path(storePath, String(key)));
		else result[key] = signal(path(storePath, String(key)), value);
	}
	result.$ = signal$;
	result.$raw = obj;
	return new Proxy(result, {
		get(target, prop) {
			if (prop === "$") return target.$;
			if (prop === "$raw") return target.$raw;
			return target[prop];
		},
		set(target, prop, newValue) {
			if (prop === "$" || prop === "$raw") throw new Error("Cannot set $ or $raw directly");
			const existingProp = target[prop];
			if (existingProp && existingProp instanceof Signal) existingProp.set(newValue);
			else if (isObject(newValue) && newValue !== null) {
				const parentSegments = target.$.path.segments;
				target[prop] = reactive(newValue, path(...parentSegments, String(prop)));
			} else {
				const parentSegments = target.$.path.segments;
				target[prop] = signal(path(...parentSegments, String(prop)), newValue);
			}
			return true;
		}
	});
}
function isReactive(value) {
	return isObject(value) && "$" in value && value.$ instanceof Signal;
}
function toRaw(reactiveObj) {
	return reactiveObj.$raw;
}
function setReactive(reactiveObj, value) {
	for (const key of Object.keys(value)) {
		const propSignal = reactiveObj[key];
		if (propSignal && propSignal instanceof Signal) propSignal.set(value[key]);
	}
	reactiveObj.$.set(value);
}
//#endregion
//#region src/store/array.ts
let arrayId = 0;
function nextArrayId() {
	return (++arrayId).toString(36);
}
var ReactiveArray = class {
	id;
	itemsSignal;
	lengthSignal;
	subscribers = /* @__PURE__ */ new Set();
	constructor(initial = []) {
		this.id = nextArrayId();
		this.itemsSignal = signal(path("array", this.id, "items"), initial);
		this.lengthSignal = signal(path("array", this.id, "length"), initial.length);
	}
	notify() {
		for (const fn of this.subscribers) fn();
	}
	update(fn) {
		const newItems = fn(this.itemsSignal.peek());
		this.itemsSignal.set(newItems);
		this.lengthSignal.set(newItems.length);
		this.notify();
	}
	get length() {
		return this.lengthSignal.get();
	}
	get(index) {
		return this.itemsSignal.get()[index];
	}
	set(index, value) {
		const items = [...this.itemsSignal.peek()];
		items[index] = value;
		this.itemsSignal.set(items);
		this.lengthSignal.set(items.length);
		this.notify();
	}
	push(...values) {
		this.update((arr) => [...arr, ...values]);
		return this.lengthSignal.get();
	}
	pop() {
		let result;
		this.update((arr) => {
			result = arr[arr.length - 1];
			return arr.slice(0, -1);
		});
		return result;
	}
	shift() {
		let result;
		this.update((arr) => {
			result = arr[0];
			return arr.slice(1);
		});
		return result;
	}
	unshift(...values) {
		this.update((arr) => [...values, ...arr]);
		return this.lengthSignal.get();
	}
	clear() {
		this.update(() => []);
	}
	splice(start, deleteCount, ...items) {
		const deleted = [];
		this.update((arr) => {
			const result = [...arr];
			const effectiveDelete = deleteCount === void 0 ? Math.max(0, result.length - start) : deleteCount;
			deleted.push(...result.splice(start, effectiveDelete, ...items));
			return result;
		});
		return deleted;
	}
	filter(predicate) {
		return this.itemsSignal.get().filter(predicate);
	}
	map(fn) {
		return this.itemsSignal.get().map(fn);
	}
	reduce(fn, initial) {
		return this.itemsSignal.get().reduce(fn, initial);
	}
	find(predicate) {
		return this.itemsSignal.get().find(predicate);
	}
	findIndex(predicate) {
		return this.itemsSignal.get().findIndex(predicate);
	}
	includes(searchElement) {
		return this.itemsSignal.get().includes(searchElement);
	}
	indexOf(searchElement) {
		return this.itemsSignal.get().indexOf(searchElement);
	}
	some(predicate) {
		return this.itemsSignal.get().some(predicate);
	}
	every(predicate) {
		return this.itemsSignal.get().every(predicate);
	}
	toArray() {
		return [...this.itemsSignal.get()];
	}
	subscribe(fn) {
		this.subscribers.add(fn);
		return () => {
			this.subscribers.delete(fn);
		};
	}
	unsubscribe(fn) {
		this.subscribers.delete(fn);
	}
	[Symbol.iterator]() {
		return this.itemsSignal.get()[Symbol.iterator]();
	}
};
function reactiveArray(items) {
	return new ReactiveArray(items);
}
//#endregion
//#region src/store/map.ts
let mapId = 0;
function nextMapId() {
	return (++mapId).toString(36);
}
var ReactiveMap = class {
	id;
	entries = /* @__PURE__ */ new Map();
	keyIds = /* @__PURE__ */ new WeakMap();
	primKeyIds = /* @__PURE__ */ new Map();
	nextKeyId = 0;
	sizeSignal;
	subscribers = /* @__PURE__ */ new Set();
	constructor(initial = []) {
		this.id = nextMapId();
		this.sizeSignal = signal(path("map", this.id, "size"), 0);
		for (const [key, value] of initial) {
			const kid = this.getKeyId(key);
			this.entries.set(key, signal(path("map", this.id, kid), value));
		}
		this.sizeSignal.set(this.entries.size);
	}
	getKeyId(key) {
		if ((typeof key === "object" || typeof key === "function") && key !== null) {
			let id = this.keyIds.get(key);
			if (!id) {
				id = (this.nextKeyId++).toString(36);
				this.keyIds.set(key, id);
			}
			return id;
		}
		const prim = key;
		let id = this.primKeyIds.get(prim);
		if (!id) {
			id = (this.nextKeyId++).toString(36);
			this.primKeyIds.set(prim, id);
		}
		return id;
	}
	removeKeyId(key) {
		if ((typeof key === "object" || typeof key === "function") && key !== null) this.keyIds.delete(key);
		else {
			const prim = key;
			this.primKeyIds.delete(prim);
		}
	}
	notify() {
		for (const fn of this.subscribers) fn();
	}
	get(key) {
		this.sizeSignal.get();
		return this.entries.get(key)?.get();
	}
	set(key, value) {
		const existing = this.entries.get(key);
		if (existing) existing.set(value);
		else {
			const kid = this.getKeyId(key);
			this.entries.set(key, signal(path("map", this.id, kid), value));
			this.sizeSignal.set(this.entries.size);
		}
		this.notify();
	}
	has(key) {
		this.sizeSignal.get();
		return this.entries.has(key);
	}
	delete(key) {
		const result = this.entries.delete(key);
		if (result) {
			this.removeKeyId(key);
			this.sizeSignal.set(this.entries.size);
			this.notify();
		}
		return result;
	}
	clear() {
		for (const key of this.entries.keys()) this.removeKeyId(key);
		this.entries.clear();
		this.sizeSignal.set(0);
		this.notify();
	}
	get size() {
		return this.sizeSignal.get();
	}
	keys() {
		return this.entries.keys();
	}
	values() {
		this.sizeSignal.get();
		function* gen() {
			for (const sig of this.entries.values()) yield sig.get();
		}
		return gen.call(this);
	}
	entriesIterable() {
		this.sizeSignal.get();
		function* gen() {
			for (const [key, sig] of this.entries.entries()) yield [key, sig.get()];
		}
		return gen.call(this);
	}
	forEach(fn) {
		this.sizeSignal.get();
		for (const [key, sig] of this.entries.entries()) fn(sig.get(), key, this);
	}
	toArray() {
		this.sizeSignal.get();
		const result = [];
		for (const [key, sig] of this.entries.entries()) result.push([key, sig.get()]);
		return result;
	}
	subscribe(fn) {
		this.subscribers.add(fn);
		return () => {
			this.subscribers.delete(fn);
		};
	}
	unsubscribe(fn) {
		this.subscribers.delete(fn);
	}
	[Symbol.iterator]() {
		return this.entriesIterable();
	}
};
function reactiveMap(entries) {
	return new ReactiveMap(entries);
}
//#endregion
//#region src/store/index.ts
function createStore(initial) {
	return reactive(initial);
}
function updateStore(store, value) {
	setReactive(store, {
		...toRaw(store),
		...value
	});
}
function createList(items) {
	return reactiveArray(items);
}
function createMap(entries) {
	return reactiveMap(entries);
}
//#endregion
//#region src/flow/index.ts
let flowId = 0;
function nextFlowId() {
	return (++flowId).toString(36);
}
function flow(fn) {
	const id = nextFlowId();
	const running = signal(path("flow", id, "running"), false);
	const result = signal(path("flow", id, "result"), null);
	const error = signal(path("flow", id, "error"), null);
	let abortController = null;
	let currentPromise = null;
	return {
		running,
		result,
		error,
		start: async () => {
			/**
			* Concurrent behavior: when running.peek() is true, start will await
			* currentPromise (if set) and return without re-executing the operation.
			* Callers should not expect re-triggering and can treat it as an
			* idempotent no-op during active runs.
			*/
			if (running.peek()) {
				if (currentPromise) await currentPromise;
				return;
			}
			const runController = new AbortController();
			abortController = runController;
			running.set(true);
			error.set(null);
			const perform = async () => {
				try {
					const data = await fn(runController.signal);
					if (!runController.signal.aborted && abortController === runController) result.set(data);
				} catch (e) {
					if (!runController.signal.aborted && abortController === runController) error.set(e instanceof Error ? e : new Error(String(e)));
				} finally {
					if (abortController === runController) running.set(false);
				}
			};
			currentPromise = perform();
			try {
				await currentPromise;
			} catch (e) {}
		},
		cancel: () => {
			abortController?.abort();
			running.set(false);
		}
	};
}
function pipeline(fn) {
	/**
	* Pipeline function, last-write-wins behavior.
	* Concurrent calls to start() will not be queued or merged.
	* Earlier runs may be orphaned (their results/errors discarded).
	* Callers must manage concurrency.
	*/
	const id = nextFlowId();
	const running = signal(path("pipeline", id, "running"), false);
	const result = signal(path("pipeline", id, "result"), null);
	const error = signal(path("pipeline", id, "error"), null);
	let abortController = null;
	let currentPromise = null;
	return {
		running,
		result,
		error,
		start: async (input) => {
			if (running.peek()) {
				if (currentPromise) await currentPromise;
				return;
			}
			const runController = new AbortController();
			abortController = runController;
			running.set(true);
			error.set(null);
			const perform = async () => {
				try {
					const data = await fn(input, runController.signal);
					if (!runController.signal.aborted && abortController === runController) result.set(data);
				} catch (e) {
					if (!runController.signal.aborted && abortController === runController) error.set(e instanceof Error ? e : new Error(String(e)));
				} finally {
					if (abortController === runController) running.set(false);
				}
			};
			currentPromise = perform();
			try {
				await currentPromise;
			} catch (e) {}
		},
		cancel: () => {
			abortController?.abort();
			running.set(false);
		}
	};
}
function sequence(...fns) {
	/**
	* Executes functions in sequence, collecting all results and errors.
	* Does NOT fail fast, continues executing all functions even if some fail.
	* Uses abortController.signal to allow cancellation.
	*/
	const id = nextFlowId();
	const running = signal(path("sequence", id, "running"), false);
	const results = signal(path("sequence", id, "results"), []);
	const errors = signal(path("sequence", id, "errors"), []);
	let abortController = null;
	return {
		running,
		results,
		errors,
		start: async () => {
			const runController = new AbortController();
			abortController = runController;
			running.set(true);
			const allResults = [];
			const allErrors = [];
			for (const fn of fns) {
				if (runController.signal.aborted) break;
				try {
					const result = await fn(runController.signal);
					allResults.push(result);
				} catch (e) {
					allErrors.push(e instanceof Error ? e : new Error(String(e)));
				}
			}
			if (abortController === runController) {
				results.set(allResults);
				errors.set(allErrors);
				running.set(false);
			}
		},
		cancel: () => {
			abortController?.abort();
			running.set(false);
		}
	};
}
function parallel(...fns) {
	const id = nextFlowId();
	const running = signal(path("parallel", id, "running"), false);
	const results = signal(path("parallel", id, "results"), []);
	const errors = signal(path("parallel", id, "errors"), []);
	let abortController = null;
	return {
		running,
		results,
		errors,
		start: async () => {
			const runController = new AbortController();
			abortController = runController;
			running.set(true);
			const promises = fns.map((fn) => fn(runController.signal));
			const settled = await Promise.allSettled(promises);
			const allResults = [];
			const allErrors = [];
			for (const res of settled) if (res.status === "fulfilled") allResults.push(res.value);
			else {
				const reason = res.reason;
				allErrors.push(reason instanceof Error ? reason : new Error(String(reason)));
			}
			if (abortController === runController) {
				results.set(allResults);
				errors.set(allErrors);
				running.set(false);
			}
		},
		cancel: () => {
			abortController?.abort();
			running.set(false);
		}
	};
}
function race(...fns) {
	/**
	* Executes functions in parallel and returns the first to settle.
	* If the first to settle is a rejection, winner remains at -1.
	* Once a winner resolves, other pending promises are aborted.
	*/
	const id = nextFlowId();
	const running = signal(path("race", id, "running"), false);
	const result = signal(path("race", id, "result"), null);
	const error = signal(path("race", id, "error"), null);
	const winner = signal(path("race", id, "winner"), -1);
	let abortController = null;
	return {
		running,
		result,
		error,
		winner,
		start: async () => {
			const runController = new AbortController();
			abortController = runController;
			running.set(true);
			error.set(null);
			const promises = fns.map((fn, index) => fn(runController.signal).then((value) => ({
				index,
				value
			})).catch((e) => ({
				index,
				error: e instanceof Error ? e : new Error(String(e))
			})));
			const outcome = await Promise.race(promises);
			if (abortController !== runController) return;
			if ("error" in outcome) error.set(outcome.error);
			else {
				result.set(outcome.value);
				winner.set(outcome.index);
			}
			abortController?.abort();
			running.set(false);
		},
		cancel: () => {
			abortController?.abort();
			running.set(false);
		}
	};
}
//#endregion
//#region src/async/resource.ts
let resourceId = 0;
function nextResourceId() {
	return (++resourceId).toString(36);
}
function resource(loader, initialValue = null) {
	const id = nextResourceId();
	const value = signal(path("resource", id, "value"), initialValue);
	const loading = signal(path("resource", id, "loading"), true);
	const error = signal(path("resource", id, "error"), null);
	let abortController = null;
	const load = () => {
		abortController?.abort();
		const currentController = new AbortController();
		abortController = currentController;
		loading.set(true);
		error.set(null);
		loader().then((data) => {
			if (!currentController.signal.aborted && abortController === currentController) value.set(data);
		}).catch((e) => {
			if (!currentController.signal.aborted && abortController === currentController) error.set(e instanceof Error ? e : new Error(String(e)));
		}).finally(() => {
			if (abortController === currentController) loading.set(false);
		});
	};
	load();
	return {
		value,
		loading,
		error,
		refetch: load,
		abort: () => {
			abortController?.abort();
			loading.set(false);
			error.set(null);
		}
	};
}
function resourceWithSignal(source, initialValue = null) {
	const id = nextResourceId();
	const value = signal(path("resource", id, "value"), initialValue);
	const loading = signal(path("resource", id, "loading"), false);
	const error = signal(path("resource", id, "error"), null);
	let abortController = null;
	let currentLoader = null;
	const load = (loader) => {
		abortController?.abort();
		const currentController = new AbortController();
		abortController = currentController;
		currentLoader = loader;
		loading.set(true);
		error.set(null);
		loader().then((data) => {
			if (!currentController.signal.aborted && abortController === currentController && currentLoader === loader) value.set(data);
		}).catch((e) => {
			if (!currentController.signal.aborted && abortController === currentController && currentLoader === loader) error.set(e instanceof Error ? e : new Error(String(e)));
		}).finally(() => {
			if (abortController === currentController && currentLoader === loader) loading.set(false);
		});
	};
	effect(() => {
		const loader = source.get();
		if (loader) load(loader);
	});
	onCleanup(() => {
		abortController?.abort();
	});
	return {
		value,
		loading,
		error,
		refetch: () => {
			const loader = source.get();
			if (loader) load(loader);
		},
		abort: () => {
			abortController?.abort();
			abortController = null;
			loading.set(false);
			error.set(null);
		}
	};
}
var SuspenseBoundary = class {
	id = nextResourceId();
	loading = signal(path("suspense", this.id, "loading"), false);
	error = signal(path("suspense", this.id, "error"), null);
	fallback;
	constructor(config) {
		this.fallback = config.fallback;
	}
	get loadingSignal() {
		return this.loading;
	}
	get errorSignal() {
		return this.error;
	}
	getFallback() {
		return this.fallback;
	}
	showFallback(show) {
		this.loading.set(show);
	}
	handleError(e) {
		this.error.set(e);
	}
};
//#endregion
//#region src/async/transition.ts
let isTransition = false;
const transitionStack = [];
function startTransition(fn) {
	transitionStack.push(isTransition);
	isTransition = true;
	try {
		fn();
	} finally {
		isTransition = transitionStack.pop() ?? false;
	}
}
function getIsTransition() {
	return isTransition;
}
function useTransition(timeout = 0) {
	const pending = signal(path("transition", "pending", generateUniqueId()), false);
	const start = (fn) => {
		pending.set(true);
		const performTransition = () => {
			try {
				startTransition(fn);
			} finally {
				pending.set(false);
			}
		};
		if (timeout > 0) setTimeout(performTransition, timeout);
		else queueMicrotask(performTransition);
	};
	return {
		pending,
		start
	};
}
function deferred(value, options = {}) {
	const { timeoutMs = 0, equals = Object.is } = options;
	const deferredValue = signal(path("transition", "deferred", generateUniqueId()), value.peek());
	return {
		signal: deferredValue,
		dispose: effect(() => {
			const newValue = value.get();
			if (equals(deferredValue.peek(), newValue)) return;
			if (timeoutMs > 0) setTimeout(() => {
				if (!equals(deferredValue.peek(), newValue)) deferredValue.set(newValue);
			}, timeoutMs);
			else queueMicrotask(() => {
				if (!equals(deferredValue.peek(), newValue)) deferredValue.set(newValue);
			});
		})
	};
}
function useDeferred(value, timeoutMs = 0) {
	let deferredSignal;
	effectSync(() => {
		const result = deferred(value, { timeoutMs });
		deferredSignal = result.signal;
		onCleanup(result.dispose);
	});
	return deferredSignal;
}
function useDeferredValue(value, timeoutMs = 0) {
	if (value instanceof Signal) {
		let deferredSignal;
		effectSync(() => {
			const result = deferred(value, { timeoutMs });
			deferredSignal = result.signal;
			onCleanup(result.dispose);
		});
		return deferredSignal;
	}
	const sig = signal(path("transition", "deferredValue", generateUniqueId()), value);
	let deferredSignal;
	effectSync(() => {
		const result = deferred(sig, { timeoutMs });
		deferredSignal = result.signal;
		onCleanup(result.dispose);
	});
	return deferredSignal;
}
//#endregion
//#region src/async/index.ts
function createResource(loader, initialValue) {
	return resource(loader, initialValue ?? null);
}
function createResourceFromSignal(source, initialValue) {
	return resourceWithSignal(source, initialValue ?? null);
}
function useTransitionResult() {
	return useTransition();
}
function deferValue(value, timeoutMs) {
	return useDeferredValue(new Signal(path("async", "deferred", generateUniqueId()), value), timeoutMs);
}
//#endregion
//#region src/context/index.ts
const contextStacks = /* @__PURE__ */ new Map();
function createContext(defaultValue, name) {
	const contextId = Symbol(name);
	contextStacks.set(contextId, [defaultValue]);
	return {
		defaultValue,
		Provider: ({ value }) => {
			const stack = contextStacks.get(contextId);
			stack.push(value);
			return () => {
				stack.pop();
			};
		},
		consume: () => {
			const stack = contextStacks.get(contextId);
			if (!stack || stack.length === 0) return defaultValue;
			return stack[stack.length - 1];
		}
	};
}
function useContext(context) {
	return context.consume();
}
function useContextProvider(context, value) {
	return context.Provider({ value });
}
function createContextWithOptions(defaultValue, options) {
	return createContext(defaultValue, options?.name);
}
//#endregion
//#region src/debug/index.ts
const defaultHooks = {
	onSignalCreated: () => {},
	onSignalRead: () => {},
	onSignalWritten: () => {},
	onEffectCreated: () => {},
	onEffectRun: () => {},
	onDerivedInvalidated: () => {}
};
let debugHooks = { ...defaultHooks };
function enableDebug(hooks) {
	debugHooks = {
		...defaultHooks,
		...hooks
	};
}
function disableDebug() {
	debugHooks = { ...defaultHooks };
}
function getDebugHooks() {
	return debugHooks;
}
function notifySignalCreated(signal, name) {
	debugHooks.onSignalCreated?.(signal, name);
}
function notifySignalRead(signal) {
	debugHooks.onSignalRead?.(signal);
}
function notifySignalWritten(signal, oldValue, newValue) {
	debugHooks.onSignalWritten?.(signal, oldValue, newValue);
}
function notifyEffectCreated(effect) {
	debugHooks.onEffectCreated?.(effect);
}
function notifyEffectRun(effect) {
	debugHooks.onEffectRun?.(effect);
}
function notifyDerivedInvalidated(derived) {
	debugHooks.onDerivedInvalidated?.(derived);
}
const registeredSignals = /* @__PURE__ */ new Map();
const registeredEffects = /* @__PURE__ */ new Map();
const registeredDerived = /* @__PURE__ */ new Map();
function registerSignal(signal) {
	registeredSignals.set(signal.id, signal);
}
function registerEffect(effect, id) {
	registeredEffects.set(id, effect);
}
function registerDerived(derived) {
	registeredDerived.set(derived.id, derived);
}
function captureGraph() {
	const signals = [];
	const effects = [];
	const derived = [];
	registeredSignals.forEach((signal) => {
		signals.push({
			id: signal.id,
			value: signal.peek(),
			subscriberCount: signal.getSubscriberCount()
		});
	});
	registeredEffects.forEach((effect) => {
		effects.push({
			id: 0,
			dependencies: []
		});
	});
	registeredDerived.forEach((d) => {
		derived.push({
			id: d.id,
			cached: d.peek(),
			dirty: d.isDirty(),
			dependencies: []
		});
	});
	return {
		signals,
		effects,
		derived
	};
}
function clearGraph() {
	registeredSignals.clear();
	registeredEffects.clear();
	registeredDerived.clear();
}
//#endregion
//#region src/dom/bindings.ts
function bindText(el, readable) {
	const update = () => {
		const value = readable.get();
		if (el.textContent !== value) el.textContent = value;
	};
	return effect(() => {
		update();
	});
}
function bindHtml(el, readable) {
	return effect(() => {
		const value = readable.get();
		if (el.innerHTML !== value) el.innerHTML = value;
	});
}
function bindAttribute(el, attr, readable) {
	return effect(() => {
		const value = readable.get();
		if (value == null) el.removeAttribute(attr);
		else el.setAttribute(attr, String(value));
	});
}
function bindProperty(el, prop, readable) {
	return effect(() => {
		const value = readable.get();
		if (el[prop] !== value) el[prop] = value;
	});
}
function bindClass(el, readable) {
	return effect(() => {
		el.className = readable.get();
	});
}
function bindStyle(el, styleProp, readable) {
	return effect(() => {
		const value = readable.get();
		el.style[styleProp] = value;
	});
}
function bindEvent(el, eventName, handler, options) {
	el.addEventListener(eventName, handler, options);
	return () => {
		el.removeEventListener(eventName, handler, options);
	};
}
function bindInputValue(input, sig) {
	const updateValue = () => {
		const value = sig.get();
		if (input.value !== value) input.value = value;
	};
	return effect(() => {
		updateValue();
	});
}
function bindInputChecked(input, sig) {
	const updateChecked = () => {
		input.checked = sig.get();
	};
	const handleChange = () => {
		if ("set" in sig && typeof sig.set === "function") sig.set(input.checked);
	};
	input.addEventListener("change", handleChange);
	return effect(() => {
		updateChecked();
		return () => {
			input.removeEventListener("change", handleChange);
		};
	});
}
function bindSelectValue(select, sig) {
	const updateValue = () => {
		const value = sig.get();
		if (select.value !== value) select.value = value;
	};
	const handleChange = () => {
		if ("set" in sig && typeof sig.set === "function") sig.set(select.value);
	};
	select.addEventListener("change", handleChange);
	return effect(() => {
		updateValue();
		return () => {
			select.removeEventListener("change", handleChange);
		};
	});
}
function bindVisibility(el, readable) {
	return effect(() => {
		if (readable.get()) el.removeAttribute("hidden");
		else el.setAttribute("hidden", "");
	});
}
function bindDisabled(el, readable) {
	return effect(() => {
		if (readable.get()) el.setAttribute("disabled", "");
		else el.removeAttribute("disabled");
	});
}
function bindBooleanAttribute(el, attr, readable) {
	return effect(() => {
		if (readable.get()) el.setAttribute(attr, "");
		else el.removeAttribute(attr);
	});
}
function bindElementSignal(el, sig, parent) {
	return effect(() => {
		if (sig.get() === el) {
			if (!parent.contains(el)) parent.appendChild(el);
		}
	});
}
function createBinding(destroyFn) {
	return { destroy: destroyFn };
}
//#endregion
exports.Derived = Derived;
exports.ReactiveArray = ReactiveArray;
exports.ReactiveMap = ReactiveMap;
exports.Signal = Signal;
exports.SuspenseBoundary = SuspenseBoundary;
exports.__resetBatchForTesting = __resetBatchForTesting;
exports.__resetRegistryForTesting = __resetRegistryForTesting;
exports.alias = alias;
exports.assertLock = assertLock;
exports.batch = batch;
exports.batched = batched;
exports.bindAttribute = bindAttribute;
exports.bindBooleanAttribute = bindBooleanAttribute;
exports.bindClass = bindClass;
exports.bindDisabled = bindDisabled;
exports.bindElementSignal = bindElementSignal;
exports.bindEvent = bindEvent;
exports.bindHtml = bindHtml;
exports.bindInputChecked = bindInputChecked;
exports.bindInputValue = bindInputValue;
exports.bindProperty = bindProperty;
exports.bindSelectValue = bindSelectValue;
exports.bindStyle = bindStyle;
exports.bindText = bindText;
exports.bindVisibility = bindVisibility;
exports.capRetainedMemory = capRetainedMemory;
exports.captureGraph = captureGraph;
exports.checkLock = checkLock;
exports.clearGraph = clearGraph;
exports.configureSairin = configureSairin;
exports.createBinding = createBinding;
exports.createContext = createContext;
exports.createContextWithOptions = createContextWithOptions;
exports.createEffect = createEffect;
exports.createEffectSync = createEffectSync;
exports.createList = createList;
exports.createMap = createMap;
exports.createMemo = createMemo;
exports.createPath = path;
exports.createResource = createResource;
exports.createResourceFromSignal = createResourceFromSignal;
exports.createSignal = createSignal;
exports.createStore = createStore;
exports.deferValue = deferValue;
exports.deferred = deferred;
exports.deleteNode = deleteNode;
exports.derived = derived;
exports.disableDebug = disableDebug;
exports.effect = effect;
exports.effectIdle = effectIdle;
exports.effectSync = effectSync;
exports.enableDebug = enableDebug;
exports.flow = flow;
exports.generateId = generateId;
exports.generateUniqueId = generateUniqueId;
exports.getAllNodes = getAllNodes;
exports.getDebugHooks = getDebugHooks;
exports.getGlobalActiveComputation = getGlobalActiveComputation;
exports.getIsTransition = getIsTransition;
exports.getNode = getNode;
exports.getNodesUnder = getNodesUnder;
exports.getOrCreateNode = getOrCreateNode;
exports.getParentPath = getParentPath;
exports.getSairinConfig = getSairinConfig;
exports.hasNode = hasNode;
exports.hasPendingEffects = hasPendingEffects;
exports.isAlias = isAlias;
exports.isFlushing = isFlushing;
exports.isLocked = isLocked;
exports.isPathKey = isPathKey;
exports.isReactive = isReactive;
exports.isSignal = isSignal;
exports.joinPath = joinPath;
exports.lock = lock;
exports.matchesPath = matchesPath;
exports.notifyDerivedInvalidated = notifyDerivedInvalidated;
exports.notifyEffectCreated = notifyEffectCreated;
exports.notifyEffectRun = notifyEffectRun;
exports.notifySignalCreated = notifySignalCreated;
exports.notifySignalRead = notifySignalRead;
exports.notifySignalWritten = notifySignalWritten;
exports.notifySubscribers = notifySubscribers;
exports.onCleanup = onCleanup;
exports.onDispose = onDispose;
exports.parallel = parallel;
exports.path = path;
exports.pipeline = pipeline;
exports.race = race;
exports.reactive = reactive;
exports.reactiveArray = reactiveArray;
exports.reactiveMap = reactiveMap;
exports.registerDerived = registerDerived;
exports.registerEffect = registerEffect;
exports.registerSignal = registerSignal;
exports.resolveAlias = resolveAlias;
exports.resource = resource;
exports.resourceWithSignal = resourceWithSignal;
exports.scheduleEffect = scheduleEffect;
exports.scheduleIncrementalCleanup = scheduleIncrementalCleanup;
exports.sequence = sequence;
exports.setGlobalActiveComputation = setGlobalActiveComputation;
exports.setReactive = setReactive;
exports.signal = signal;
exports.startTransition = startTransition;
exports.subscribe = subscribe;
exports.toRaw = toRaw;
exports.trackDependency = trackDependency;
exports.trackNode = trackNode;
exports.unalias = unalias;
exports.unlock = unlock;
exports.unsubscribe = unsubscribe;
exports.untrack = untrack;
exports.untracked = untracked;
exports.updateStore = updateStore;
exports.useContext = useContext;
exports.useContextProvider = useContextProvider;
exports.useDeferred = useDeferred;
exports.useDeferredValue = useDeferredValue;
exports.useTransition = useTransition;
exports.useTransitionResult = useTransitionResult;
exports.watch = watch;

//# sourceMappingURL=index.cjs.map
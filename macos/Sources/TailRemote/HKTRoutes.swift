// HKT fork routes served by the host itself (formerly the Node side door,
// scripts/hkt/mac-proxy.mjs, on Tailscale Serve :7444). Behavior follows that
// proxy:
//
//   GET  /hkt-config.json          {layoutStore}: Info.plist HKTLayoutStore, else /hkt/game-layout
//   GET  /hkt/front                {app}: frontmost app name
//   GET  /hkt/windows              {displays, windows} in global display points
//   POST /hkt/windows/focus        {pid, id}: own origin only
//   GET  /hkt/input-source         {id, keyText}: current keyboard input source
//   POST /hkt/input-source         {id}: own origin only
//   GET/PUT/OPTIONS /hkt/game-layout
//                                  shared game-mode layout; pages from this
//                                  tailnet (https://<node>.<tailnet>.ts.net) get CORS
//   GET  /hkt/health               {fork, host, builtFor, commit, reason, layoutBackup}
//   GET/HEAD /hkt/updates/<name>   read-only files from <base>/updates
//
// <base> is ~/Library/Application Support/TailRemoteHKT, the folder the Node
// side door used, so game-layout.json, backups/ and updates/ carry over.
import AppKit
import ApplicationServices
import Carbon
import Foundation

struct HKTRequest: Sendable {
    let method: String
    let path: String
    /// The request's Origin header.
    let origin: String?
    /// The origin a page served by this host has on this connection.
    let ownOrigin: String
    /// ".<tailnet>.ts.net" of this host's Serve URL, when known.
    let tailnetSuffix: String?
    let body: Data
}

/// Machine access behind the routes, swapped out in tests.
protocol HKTPlatform: Sendable {
    func frontApp() async -> String
    /// JSON {displays:[{id,x,y,w,h,main}], windows:[{id,pid,app,title,x,y,w,h}]}, or nil on failure.
    func windowsJSON() async -> Data?
    /// "raised", "activated" or "missing".
    func focusWindow(pid: Int32, windowID: Int) async -> String
    /// Current input source ID; empty on failure.
    func currentInputSource() async -> String
    /// "ok", "missing" or "error <status>".
    func selectInputSource(_ id: String) async -> String
}

actor HKTRoutes {
    struct Config: Sendable {
        /// Holds game-layout.json, backups/ and updates/.
        var baseDirectory: URL
        /// hkt-build.json written into Web/ by scripts/hkt/build-web.sh.
        var buildInfoURL: URL
        /// CFBundleShortVersionString of this app.
        var appVersion: String?
        var layoutStore: String

        static let defaultLayoutStore = "/hkt/game-layout"

        static func live(webRoot: URL, bundle: Bundle = .main) -> Config {
            let support = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first
                ?? URL(fileURLWithPath: NSHomeDirectory()).appendingPathComponent("Library/Application Support")
            let store = (bundle.object(forInfoDictionaryKey: "HKTLayoutStore") as? String)?
                .trimmingCharacters(in: .whitespacesAndNewlines)
            return Config(
                baseDirectory: support.appendingPathComponent("TailRemoteHKT", isDirectory: true),
                buildInfoURL: webRoot.appendingPathComponent("hkt-build.json"),
                appVersion: bundle.object(forInfoDictionaryKey: "CFBundleShortVersionString") as? String,
                layoutStore: store?.isEmpty == false ? store! : defaultLayoutStore
            )
        }
    }

    /// Read limit for every HKT request: the game-layout PUT may carry 256 KB
    /// (macros and profiles); other routes stop at 16 KB, as in the proxy.
    static let maxBodyBytes = 262144
    static let maxSmallBodyBytes = 16384
    static let backupKeep = 60

    static func handles(_ path: String) -> Bool {
        path == "/hkt-config.json" || path.hasPrefix("/hkt/")
    }

    /// ".<tailnet>.ts.net" from this host's Serve URL (https://<node>.<tailnet>.ts.net:7443).
    static func tailnetSuffix(fromRemoteOrigin origin: String?) -> String? {
        guard let origin, let host = URL(string: origin)?.host?.lowercased(),
              let dot = host.firstIndex(of: ".") else { return nil }
        let suffix = String(host[dot...])
        return suffix.count > 1 ? suffix : nil
    }

    let config: Config
    private let platform: HKTPlatform
    private var windowsCache: (at: Date, data: Data?)?
    private var frontCache: (at: Date, app: String)?

    init(config: Config, platform: HKTPlatform) {
        self.config = config
        self.platform = platform
    }

    var layoutFile: URL { config.baseDirectory.appendingPathComponent("game-layout.json") }
    var backupDirectory: URL { config.baseDirectory.appendingPathComponent("backups", isDirectory: true) }
    var updatesDirectory: URL { config.baseDirectory.appendingPathComponent("updates", isDirectory: true) }

    // MARK: - Routing

    func handle(_ req: HKTRequest) async -> HostResponse {
        let method = req.method
        if req.path != "/hkt/game-layout", req.body.count > Self.maxSmallBodyBytes {
            return .error("Request body too large.", status: 413)
        }
        switch req.path {
        case "/hkt-config.json" where method == "GET" || method == "HEAD":
            return json(["layoutStore": config.layoutStore])
        case "/hkt/front" where method == "GET":
            return json(["app": await frontApp()])
        case "/hkt/health" where method == "GET":
            return health()
        case "/hkt/game-layout":
            return await gameLayout(req)
        case "/hkt/windows" where method == "GET":
            guard let data = await windows() else { return json(["error": "windows"], status: 500) }
            return HostResponse(status: 200, type: "application/json", body: data)
        case "/hkt/windows/focus" where method == "POST":
            guard req.origin == req.ownOrigin else { return json(["error": "origin"], status: 403) }
            let body = Self.object(req.body)
            guard let pid = Self.integer(body?["pid"]), let id = Self.integer(body?["id"]),
                  pid > 0, id > 0, pid <= Int(Int32.max) else {
                return json(["error": "window"], status: 400)
            }
            let result = await platform.focusWindow(pid: Int32(pid), windowID: id)
            windowsCache = nil
            return json(["result": result])
        case "/hkt/input-source" where method == "GET":
            let id = await platform.currentInputSource()
            // keyText: a "key" message may carry "char" (PlatformInput.postKey).
            return json(["id": id, "keyText": true], status: id.isEmpty ? 500 : 200)
        case "/hkt/input-source" where method == "POST":
            // A state change: accept only this host's own pages.
            guard req.origin == req.ownOrigin else { return json(["error": "origin"], status: 403) }
            let id = Self.object(req.body)?["id"] as? String ?? ""
            guard Self.matches(id, Self.inputSourceIDPattern) else { return json(["error": "id"], status: 400) }
            let result = await platform.selectInputSource(id)
            return json(["ok": result == "ok", "result": result], status: result == "ok" ? 200 : 409)
        default:
            if req.path.hasPrefix("/hkt/updates/"), method == "GET" || method == "HEAD" {
                return update(String(req.path.dropFirst("/hkt/updates/".count)))
            }
            return .error("Not found.", status: 404)
        }
    }

    // MARK: - Front app and windows (short caches, as in the proxy)

    private func frontApp() async -> String {
        if let frontCache, Date().timeIntervalSince(frontCache.at) < 0.4 { return frontCache.app }
        let app = await platform.frontApp()
        frontCache = (Date(), app)
        return app
    }

    private func windows() async -> Data? {
        if let windowsCache, Date().timeIntervalSince(windowsCache.at) < 0.3 { return windowsCache.data }
        let data = await platform.windowsJSON()
        windowsCache = (Date(), data)
        return data
    }

    // MARK: - Shared game-mode layout

    private func corsHeaders(_ req: HKTRequest) -> [String: String] {
        guard let origin = req.origin, let suffix = req.tailnetSuffix,
              Self.isTailnetOrigin(origin, suffix: suffix) else { return [:] }
        return [
            "access-control-allow-origin": origin,
            "access-control-allow-methods": "GET, PUT, OPTIONS",
            "access-control-allow-headers": "content-type",
            "access-control-max-age": "600",
            "vary": "Origin"
        ]
    }

    /// https://<label>.<tailnet>.ts.net[:port] on this host's tailnet.
    static func isTailnetOrigin(_ origin: String, suffix: String) -> Bool {
        let lower = origin.lowercased()
        let suffix = suffix.lowercased()
        guard lower.hasPrefix("https://") else { return false }
        let rest = lower.dropFirst("https://".count)
        guard let range = rest.range(of: suffix) else { return false }
        let label = rest[..<range.lowerBound]
        let tail = rest[range.upperBound...]
        guard !label.isEmpty, label.allSatisfy({ $0.isASCII && ($0.isLetter || $0.isNumber || $0 == "-") }) else { return false }
        if tail.isEmpty { return true }
        guard tail.first == ":" else { return false }
        let port = tail.dropFirst()
        return !port.isEmpty && port.allSatisfy { $0.isASCII && $0.isNumber }
    }

    private func gameLayout(_ req: HKTRequest) async -> HostResponse {
        let cors = corsHeaders(req)
        let allowed = req.origin == nil || req.origin == req.ownOrigin || !cors.isEmpty
        switch req.method {
        case "OPTIONS":
            return HostResponse(status: allowed ? 204 : 403, headers: cors)
        case "GET":
            let layout = readLayout()
                ?? ["keys": NSNull(), "pad": NSNull(), "pos": NSNull(), "macros": NSNull(), "profiles": NSNull(), "rev": 0]
            return json(layout, extraHeaders: cors)
        case "PUT":
            // A write: only pages served from this tailnet.
            guard req.origin != nil, allowed else { return json(["error": "origin"], status: 403, extraHeaders: cors) }
            guard let saved = writeLayout(Self.object(req.body)) else {
                return json(["error": "layout"], status: 400, extraHeaders: cors)
            }
            return json(saved, extraHeaders: cors)
        default:
            return .error("Method not supported.", status: 405)
        }
    }

    func readLayout() -> [String: Any]? {
        guard let data = try? Data(contentsOf: layoutFile) else { return nil }
        return Self.object(data)
    }

    private static let codePattern = "^[A-Za-z0-9]{1,24}$"
    private static let padIDPattern = "^(b[0-9]{1,2}|a[0-9][+-])$"
    private static let inputSourceIDPattern = "^[A-Za-z0-9._-]{3,128}$"
    static let updateNamePattern = "^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$"

    private static let macroIDPattern = "^M[0-9]{1,3}$"
    private static let profileIDPattern = "^P[0-9]{1,3}$"
    static let maxLayoutKeys = 200
    static let maxMacros = 60
    static let maxProfiles = 20
    static let layoutFields = ["keys", "pad", "pos", "macros", "profiles"]

    /// Length in code points, as JavaScript's [...text].length.
    private static func chars(_ text: String) -> Int { text.unicodeScalars.count }

    private static func label(_ value: Any?, min: Int = 0) -> String? {
        guard let text = value as? String, chars(text) >= min, chars(text) <= 24 else { return nil }
        return text
    }

    private static func boundedInt(_ value: Any?, max: Int) -> Int? {
        guard let n = integer(value), n >= 0, n <= max else { return nil }
        return n
    }

    /// Distinct key codes in order, at most 200.
    static func cleanKeys(_ value: Any?) -> [String]? {
        guard let list = value as? [Any], list.count <= maxLayoutKeys else { return nil }
        var keys: [String] = []
        for item in list {
            guard let code = item as? String, matches(code, codePattern) else { return nil }
            if !keys.contains(code) { keys.append(code) }
        }
        return keys
    }

    /// Control -> [x, y] screen fractions, at most 201 (every key plus the arrow cross).
    static func cleanPos(_ value: Any?) -> [String: Any]? {
        guard let map = value as? [String: Any], map.count <= maxLayoutKeys + 1 else { return nil }
        var pos: [String: Any] = [:]
        for (code, xy) in map {
            guard matches(code, codePattern), let pair = xy as? [Any], pair.count == 2,
                  let x = fraction(pair[0]), let y = fraction(pair[1]) else { return nil }
            pos[code] = [x, y]
        }
        return pos
    }

    static func cleanPad(_ value: Any?) -> [String: Any]? {
        guard let map = value as? [String: Any], map.count <= 40 else { return nil }
        var pad: [String: Any] = [:]
        for (id, code) in map {
            guard matches(id, padIDPattern), let code = code as? String, matches(code, codePattern) else { return nil }
            pad[id] = code
        }
        return pad
    }

    /// A user-made button: a key combo or a saved sentence. Unknown fields are dropped.
    static func cleanMacro(_ value: Any?) -> [String: Any]? {
        guard let m = value as? [String: Any], let label = label(m["label"]) else { return nil }
        switch m["kind"] as? String {
        case "combo":
            guard let steps = m["steps"] as? [Any], (1...16).contains(steps.count) else { return nil }
            var codes: [String] = []
            for step in steps {
                guard let code = step as? String, matches(code, codePattern) else { return nil }
                codes.append(code)
            }
            guard let gap = boundedInt(m["gap"], max: 5000), let hold = boundedInt(m["hold"], max: 2000) else { return nil }
            return ["kind": "combo", "label": label, "steps": codes, "gap": gap, "hold": hold]
        case "text":
            guard let text = m["text"] as? String, (1...500).contains(chars(text)),
                  let enter = m["enter"] as? String, ["none", "after", "both"].contains(enter) else { return nil }
            return ["kind": "text", "label": label, "text": text, "enter": enter]
        default:
            return nil
        }
    }

    static func cleanMacros(_ value: Any?) -> [String: Any]? {
        guard let map = value as? [String: Any], map.count <= maxMacros else { return nil }
        var out: [String: Any] = [:]
        for (id, macro) in map {
            guard matches(id, macroIDPattern), let clean = cleanMacro(macro) else { return nil }
            out[id] = clean
        }
        return out
    }

    /// More button layouts. P0 is the top-level keys/pos and only carries its
    /// name; the others carry keys and pos (missing: empty).
    static func cleanProfiles(_ value: Any?) -> [String: Any]? {
        guard let map = value as? [String: Any], map.count <= maxProfiles else { return nil }
        var out: [String: Any] = [:]
        for (id, profile) in map {
            guard matches(id, profileIDPattern), let p = profile as? [String: Any],
                  let name = label(p["name"], min: 1) else { return nil }
            var item: [String: Any] = ["name": name]
            if id != "P0" {
                let rawKeys = p["keys"].flatMap { $0 is NSNull ? nil : $0 } ?? [Any]()
                let rawPos = p["pos"].flatMap { $0 is NSNull ? nil : $0 } ?? [String: Any]()
                guard let keys = cleanKeys(rawKeys), let pos = cleanPos(rawPos) else { return nil }
                item["keys"] = keys
                item["pos"] = pos
            }
            out[id] = item
        }
        return out
    }

    /// A PUT carries `keys` (game-mode buttons), `pad` (joystick id -> key code),
    /// `pos` (control -> [x, y] screen fractions), `macros` (user-made buttons),
    /// `profiles` (more button layouts) or any mix; a missing field keeps the
    /// stored one. Any invalid value rejects the whole write. Follows
    /// writeLayout in scripts/hkt/mac-proxy.mjs.
    func writeLayout(_ body: [String: Any]?) -> [String: Any]? {
        guard let body else { return nil }
        let present = Self.layoutFields.filter { body.keys.contains($0) }
        guard !present.isEmpty else { return nil }
        var next: [String: Any] = [:]
        for field in present {
            let clean: Any?
            switch field {
            case "keys": clean = Self.cleanKeys(body[field])
            case "pad": clean = Self.cleanPad(body[field])
            case "pos": clean = Self.cleanPos(body[field])
            case "macros": clean = Self.cleanMacros(body[field])
            default: clean = Self.cleanProfiles(body[field])
            }
            guard let clean else { return nil }
            next[field] = clean
        }

        let previous = readLayout() ?? [:]
        let previousRev = Self.integer(previous["rev"]) ?? 0
        var layout: [String: Any] = [:]
        for field in Self.layoutFields {
            layout[field] = next[field] ?? previous[field] ?? NSNull()
        }
        layout["rev"] = previousRev + 1
        layout["updatedAt"] = Self.isoTimestamp(Date())
        do {
            try FileManager.default.createDirectory(at: config.baseDirectory, withIntermediateDirectories: true)
            let data = try JSONSerialization.data(withJSONObject: layout)
            try data.write(to: layoutFile, options: .atomic)
        } catch {
            NSLog("HKT layout write failed: %@", error.localizedDescription)
            return nil
        }
        return layout
    }

    // MARK: - Daily backup of the shared layout

    private static let backupNamePattern = "^game-layout-[0-9]{4}-[0-9]{2}-[0-9]{2}\\.json$"

    private func backupFiles() -> [String] {
        let names = (try? FileManager.default.contentsOfDirectory(atPath: backupDirectory.path)) ?? []
        return names.filter { Self.matches($0, Self.backupNamePattern) }.sorted()
    }

    /// Copies game-layout.json to backups/game-layout-YYYY-MM-DD.json when it
    /// changed since the newest copy; keeps the 60 newest. Nil when this Mac
    /// holds no layout.
    @discardableResult
    func backupLayout(now: Date = Date()) -> String? {
        guard let current = try? Data(contentsOf: layoutFile) else { return nil }
        let fm = FileManager.default
        do {
            try fm.createDirectory(at: backupDirectory, withIntermediateDirectories: true)
            if let last = backupFiles().last,
               (try? Data(contentsOf: backupDirectory.appendingPathComponent(last))) == current {
                return last
            }
            let today = "game-layout-\(Self.localDate(now)).json"
            let tmp = backupDirectory.appendingPathComponent(".\(today).tmp")
            try current.write(to: tmp)
            let target = backupDirectory.appendingPathComponent(today)
            if fm.fileExists(atPath: target.path) { try fm.removeItem(at: target) }
            try fm.moveItem(at: tmp, to: target)
            let all = backupFiles()
            for old in all.prefix(max(0, all.count - Self.backupKeep)) {
                try fm.removeItem(at: backupDirectory.appendingPathComponent(old))
            }
            NSLog("HKT layout backup %@", today)
            return today
        } catch {
            NSLog("HKT layout backup failed: %@", error.localizedDescription)
            return nil
        }
    }

    /// First run after 5 s, then hourly, as in the proxy.
    nonisolated func startBackups() -> Task<Void, Never> {
        Task.detached(priority: .utility) { [self] in
            try? await Task.sleep(nanoseconds: 5_000_000_000)
            while !Task.isCancelled {
                await self.backupLayout()
                try? await Task.sleep(nanoseconds: 3_600_000_000_000)
            }
        }
    }

    // MARK: - Health and updates

    private static let versionPattern = "^[0-9A-Za-z.+-]{1,32}$"

    func healthState() -> [String: Any] {
        let build = (try? Data(contentsOf: config.buildInfoURL)).flatMap(Self.object)
        let builtFor = (build?["tailremote"] as? String).flatMap { Self.matches($0, Self.versionPattern) ? $0 : nil }
        let host = config.appVersion.flatMap { Self.matches($0, Self.versionPattern) ? $0 : nil }
        var fork = "active"
        var reason: String?
        if builtFor == nil {
            reason = "build-version-unknown"
        } else if host == nil {
            reason = "host-version-unknown"
        } else if host != builtFor {
            fork = "official"
            reason = "version-mismatch"
        }
        return [
            "fork": fork,
            "host": host ?? NSNull(),
            "builtFor": builtFor ?? NSNull(),
            "commit": (build?["commit"] as? String) ?? NSNull(),
            "reason": reason ?? NSNull(),
            "layoutBackup": backupFiles().last ?? NSNull()
        ]
    }

    private func health() -> HostResponse {
        let state = healthState()
        return json(state, status: state["fork"] as? String == "active" ? 200 : 503)
    }

    private func update(_ rawName: String) -> HostResponse {
        let name = rawName.removingPercentEncoding ?? ""
        guard Self.matches(name, Self.updateNamePattern) else { return json(["error": "not found"], status: 404) }
        let url = updatesDirectory.appendingPathComponent(name)
        guard let body = try? HTTPFileBody(url: url) else { return json(["error": "not found"], status: 404) }
        return HostResponse(status: 200, headers: [
            "content-type": name.hasSuffix(".json") ? "application/json" : "application/octet-stream",
            "cache-control": "no-store",
            "x-content-type-options": "nosniff"
        ], file: body)
    }

    // MARK: - Helpers

    private func json(_ value: Any, status: Int = 200, extraHeaders: [String: String] = [:]) -> HostResponse {
        (try? HostResponse.json(value, status: status, extraHeaders: extraHeaders))
            ?? .error("Encoding failed.", status: 500)
    }

    static func object(_ data: Data) -> [String: Any]? {
        (try? JSONSerialization.jsonObject(with: data)) as? [String: Any]
    }

    static func matches(_ value: String, _ pattern: String) -> Bool {
        value.range(of: pattern, options: .regularExpression) != nil
    }

    private static func isBool(_ value: Any) -> Bool {
        guard let number = value as? NSNumber else { return false }
        return CFGetTypeID(number) == CFBooleanGetTypeID()
    }

    /// A JSON integer (not a boolean, not fractional).
    static func integer(_ value: Any?) -> Int? {
        guard let value, !isBool(value), let number = value as? NSNumber else { return nil }
        let double = number.doubleValue
        guard double.isFinite, double == double.rounded(), abs(double) < 9_007_199_254_740_992 else { return nil }
        return Int(double)
    }

    /// A JSON number in 0...1 (not a boolean).
    static func fraction(_ value: Any) -> Double? {
        guard !isBool(value), let number = value as? NSNumber else { return nil }
        let double = number.doubleValue
        return double.isFinite && double >= 0 && double <= 1 ? double : nil
    }

    static func isoTimestamp(_ date: Date) -> String {
        let formatter = ISO8601DateFormatter()
        formatter.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        formatter.timeZone = TimeZone(identifier: "UTC")
        return formatter.string(from: date)
    }

    static func localDate(_ date: Date) -> String {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = .current
        formatter.dateFormat = "yyyy-MM-dd"
        return formatter.string(from: date)
    }
}

// MARK: - The real Mac (ported from scripts/hkt/windows.swift and inputsource.swift)

struct HKTSystemPlatform: HKTPlatform {
    func frontApp() async -> String {
        await MainActor.run { NSWorkspace.shared.frontmostApplication?.localizedName ?? "" }
    }

    func windowsJSON() async -> Data? {
        await Task.detached(priority: .userInitiated) {
            try? JSONSerialization.data(withJSONObject: ["displays": Self.displays(), "windows": Self.windows()])
        }.value
    }

    func focusWindow(pid: Int32, windowID: Int) async -> String {
        // Off the main thread: AX calls wait on the target app.
        await Task.detached(priority: .userInitiated) { Self.focus(pid: pid, windowID: windowID) }.value
    }

    func currentInputSource() async -> String {
        await MainActor.run { HKTInputSource.current() }
    }

    func selectInputSource(_ id: String) async -> String {
        await HKTInputSource.select(id)
    }

    static func displays() -> [[String: Any]] {
        var count: UInt32 = 0
        CGGetActiveDisplayList(0, nil, &count)
        var ids = [CGDirectDisplayID](repeating: 0, count: Int(count))
        CGGetActiveDisplayList(count, &ids, &count)
        return ids.prefix(Int(count)).map { id in
            let b = CGDisplayBounds(id)
            let uuid = CGDisplayCreateUUIDFromDisplayID(id).map { CFUUIDCreateString(nil, $0.takeRetainedValue()) as String } ?? ""
            return ["id": uuid.lowercased(), "x": b.origin.x, "y": b.origin.y, "w": b.width, "h": b.height, "main": CGDisplayIsMain(id) != 0]
        }
    }

    /// On-screen normal windows, front-most first, without this app's own.
    static func windows() -> [[String: Any]] {
        let me = ProcessInfo.processInfo.processIdentifier
        let list = CGWindowListCopyWindowInfo([.optionOnScreenOnly, .excludeDesktopElements], kCGNullWindowID) as? [[String: Any]] ?? []
        var out: [[String: Any]] = []
        for w in list {
            guard (w[kCGWindowLayer as String] as? Int) == 0,
                  let pid = w[kCGWindowOwnerPID as String] as? Int32, pid != me,
                  let id = w[kCGWindowNumber as String] as? Int,
                  let bounds = w[kCGWindowBounds as String] as? [String: CGFloat],
                  let width = bounds["Width"], let height = bounds["Height"], width >= 120, height >= 80,
                  ((w[kCGWindowAlpha as String] as? Double) ?? 1) > 0.05 else { continue }
            let app = w[kCGWindowOwnerName as String] as? String ?? ""
            if app == "TailRemote" || app == "Window Server" { continue }
            out.append(["id": id, "pid": pid, "app": app, "title": w[kCGWindowName as String] as? String ?? "",
                        "x": bounds["X"] ?? 0, "y": bounds["Y"] ?? 0, "w": width, "h": height])
        }
        return out
    }

    /// Brings the app to the front and, with Accessibility, raises the window
    /// whose frame matches (AX has no public window number).
    static func focus(pid: pid_t, windowID: Int) -> String {
        guard let app = NSRunningApplication(processIdentifier: pid) else { return "missing" }
        var raised = false
        if AXIsProcessTrusted() {
            let axApp = AXUIElementCreateApplication(pid)
            AXUIElementSetMessagingTimeout(axApp, 1.0)
            var value: AnyObject?
            if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &value) == .success,
               let wins = value as? [AXUIElement],
               let target = windows().first(where: { ($0["id"] as? Int) == windowID }),
               let tx = target["x"] as? CGFloat, let ty = target["y"] as? CGFloat,
               let tw = target["w"] as? CGFloat, let th = target["h"] as? CGFloat {
                for win in wins {
                    var pos: AnyObject?, size: AnyObject?
                    AXUIElementCopyAttributeValue(win, kAXPositionAttribute as CFString, &pos)
                    AXUIElementCopyAttributeValue(win, kAXSizeAttribute as CFString, &size)
                    var p = CGPoint.zero, s = CGSize.zero
                    if let pos, CFGetTypeID(pos) == AXValueGetTypeID() { AXValueGetValue(pos as! AXValue, .cgPoint, &p) }
                    if let size, CFGetTypeID(size) == AXValueGetTypeID() { AXValueGetValue(size as! AXValue, .cgSize, &s) }
                    if abs(p.x - tx) < 2, abs(p.y - ty) < 2, abs(s.width - tw) < 2, abs(s.height - th) < 2 {
                        AXUIElementPerformAction(win, kAXRaiseAction as CFString)
                        raised = true
                        break
                    }
                }
            }
        }
        app.activate()
        return raised ? "raised" : "activated"
    }
}

/// Keyboard input source, so the viewer can type Hangul as real 2-set key
/// presses through the Korean IME. Apps only pick up a CJK input method change
/// when they are activated, so after selecting, a tiny transparent window takes
/// focus for a moment and hands it straight back to the app in front (the
/// macism trick the old helper used).
@MainActor
enum HKTInputSource {
    private static var bounceWindow: NSWindow?

    static func sourceID(_ source: TISInputSource) -> String {
        guard let raw = TISGetInputSourceProperty(source, kTISPropertyInputSourceID) else { return "" }
        return Unmanaged<CFString>.fromOpaque(raw).takeUnretainedValue() as String
    }

    static func current() -> String {
        sourceID(TISCopyCurrentKeyboardInputSource().takeRetainedValue())
    }

    private static func window() -> NSWindow {
        if let bounceWindow { return bounceWindow }
        let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 2, height: 2), styleMask: [.borderless], backing: .buffered, defer: false)
        window.isOpaque = false
        window.backgroundColor = .clear
        window.alphaValue = 0.01
        window.level = .floating
        window.ignoresMouseEvents = true
        window.isReleasedWhenClosed = false
        bounceWindow = window
        return window
    }

    static func select(_ id: String) async -> String {
        guard let list = TISCreateInputSourceList(nil, false)?.takeRetainedValue() as? [TISInputSource],
              let source = list.first(where: { sourceID($0) == id }) else { return "missing" }
        let status = TISSelectInputSource(source)
        guard status == noErr else { return "error \(status)" }
        let front = NSWorkspace.shared.frontmostApplication
        let window = window()
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        try? await Task.sleep(nanoseconds: 30_000_000)
        window.orderOut(nil)
        if let front, front.processIdentifier != ProcessInfo.processInfo.processIdentifier {
            front.activate()
        }
        try? await Task.sleep(nanoseconds: 30_000_000)
        return "ok"
    }
}

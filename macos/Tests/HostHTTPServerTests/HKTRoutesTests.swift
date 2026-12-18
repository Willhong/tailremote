import Foundation
import XCTest
@testable import TailRemote

/// Stands in for the Mac: records calls, answers fixed values.
final class FakeHKTPlatform: HKTPlatform, @unchecked Sendable {
    private let lock = NSLock()
    private var _focused: [(Int32, Int)] = []
    private var _selected: [String] = []
    private var _windowCalls = 0
    var selectResult = "ok"
    var inputSource = "com.apple.keylayout.ABC"
    var windows: Data? = Data(#"{"displays":[{"id":"d1","x":0,"y":0,"w":1512,"h":982,"main":true}],"windows":[{"id":7,"pid":42,"app":"Safari","title":"Start","x":10,"y":20,"w":800,"h":600}]}"#.utf8)

    var focused: [(Int32, Int)] { lock.withLock { _focused } }
    var selected: [String] { lock.withLock { _selected } }
    var windowCalls: Int { lock.withLock { _windowCalls } }

    func frontApp() async -> String { "MapleStory" }
    func windowsJSON() async -> Data? {
        lock.withLock { _windowCalls += 1 }
        return windows
    }
    func focusWindow(pid: Int32, windowID: Int) async -> String {
        lock.withLock { _focused.append((pid, windowID)) }
        return "raised"
    }
    func currentInputSource() async -> String { inputSource }
    func selectInputSource(_ id: String) async -> String {
        lock.withLock { _selected.append(id) }
        return selectResult
    }
}

final class HKTRoutesTests: XCTestCase {
    private var root: URL!
    private var base: URL!
    private var webRoot: URL!
    private var platform: FakeHKTPlatform!
    private var hkt: HKTRoutes!
    private var server: HostHTTPServer!
    private var task: Task<Void, Error>!
    private var port: UInt16 = 0

    private let serveHost = "host-a.tailnet-example.ts.net:7443"
    private var serveOrigin: String { "https://\(serveHost)" }
    private var localOrigin: String { "http://127.0.0.1:\(port)" }

    override func setUp() async throws {
        root = FileManager.default.temporaryDirectory.appendingPathComponent("TailRemote-hkt-\(UUID())")
        base = root.appendingPathComponent("TailRemoteHKT")
        webRoot = root.appendingPathComponent("Web")
        try FileManager.default.createDirectory(at: webRoot, withIntermediateDirectories: true)
        try FileManager.default.createDirectory(at: base, withIntermediateDirectories: true)
        try Data("<!doctype html><title>hkt</title>".utf8).write(to: webRoot.appendingPathComponent("index.html"))
        try Data(#"{"tailremote":"2.2.0","commit":"abc1234","dirty":false,"built":"2026-12-18T00:00:00Z"}"#.utf8)
            .write(to: webRoot.appendingPathComponent("hkt-build.json"))
        try await start(appVersion: "2.2.0", layoutStore: HKTRoutes.Config.defaultLayoutStore)
    }

    private func start(appVersion: String?, layoutStore: String) async throws {
        if let server { await server.stop(); task?.cancel(); _ = await task?.result }
        platform = FakeHKTPlatform()
        hkt = HKTRoutes(config: .init(
            baseDirectory: base,
            buildInfoURL: webRoot.appendingPathComponent("hkt-build.json"),
            appVersion: appVersion,
            layoutStore: layoutStore
        ), platform: platform)
        server = HostHTTPServer(webRoot: webRoot, port: 0, handler: { _ in
            .error("Unknown endpoint.", status: 404)
        }, createUpload: { _, _, _, _, _, _ in
            throw PlatformError("unused", status: 400)
        }, downloadLookup: { _ in nil }, hkt: hkt)
        await server.setRemoteURL(URL(string: "https://\(serveHost)"))
        let instance = server!
        task = Task { try await instance.run() }
        try await instance.waitUntilListening()
        let boundPort = await instance.listeningPort
        port = try XCTUnwrap(boundPort)
    }

    override func tearDown() async throws {
        await server?.stop()
        task?.cancel()
        _ = await task?.result
        if let root { try? FileManager.default.removeItem(at: root) }
    }

    /// `serve: true` sends the request the way Tailscale Serve forwards it.
    private func request(_ path: String, method: String = "GET", origin: String? = nil, serve: Bool = false,
                         json: Any? = nil, raw: Data? = nil) throws -> WireResponse {
        let client = try TCPClient(port: port)
        let body = try raw ?? json.map { try JSONSerialization.data(withJSONObject: $0) } ?? Data()
        var fields = ["Host": serve ? serveHost : "127.0.0.1:\(port)", "Content-Length": String(body.count)]
        if serve { fields["X-Forwarded-For"] = "100.64.0.9" }
        if let origin { fields["Origin"] = origin }
        if json != nil || raw != nil { fields["Content-Type"] = "application/json" }
        try client.write("\(method) \(path) HTTP/1.1\r\n" + fields.map { "\($0.key): \($0.value)\r\n" }.joined() + "\r\n")
        try client.write(body)
        return try client.response(head: method == "HEAD")
    }

    // MARK: - Config, front, health, static json

    func testConfigNamesSameOriginStoreByDefault() throws {
        let res = try request("/hkt-config.json")
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.json["layoutStore"] as? String, "/hkt/game-layout")
    }

    func testConfigUsesBuildTimeStore() async throws {
        try await start(appVersion: "2.2.0", layoutStore: "https://host-a.tailnet-example.ts.net:7443/hkt/game-layout")
        XCTAssertEqual(try request("/hkt-config.json").json["layoutStore"] as? String,
                       "https://host-a.tailnet-example.ts.net:7443/hkt/game-layout")
    }

    func testConfigFromInfoPlistKey() {
        let missing = HKTRoutes.Config.live(webRoot: webRoot, bundle: Bundle(for: Self.self))
        XCTAssertEqual(missing.layoutStore, "/hkt/game-layout")
        XCTAssertTrue(missing.baseDirectory.path.hasSuffix("Application Support/TailRemoteHKT"))
    }

    func testFrontApp() throws {
        let res = try request("/hkt/front", serve: true)
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.json["app"] as? String, "MapleStory")
    }

    func testHealthActiveWhenBuildMatchesApp() throws {
        let res = try request("/hkt/health")
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.json["fork"] as? String, "active")
        XCTAssertEqual(res.json["host"] as? String, "2.2.0")
        XCTAssertEqual(res.json["builtFor"] as? String, "2.2.0")
        XCTAssertEqual(res.json["commit"] as? String, "abc1234")
        XCTAssertTrue(res.json["layoutBackup"] is NSNull)
    }

    func testHealthReportsVersionMismatch() async throws {
        try await start(appVersion: "2.3.0", layoutStore: HKTRoutes.Config.defaultLayoutStore)
        let res = try request("/hkt/health")
        XCTAssertEqual(res.status, 503)
        XCTAssertEqual(res.json["fork"] as? String, "official")
        XCTAssertEqual(res.json["reason"] as? String, "version-mismatch")
    }

    func testBuildInfoIsServedAsStaticJSON() throws {
        let res = try request("/hkt-build.json")
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.headers["content-type"], "application/json")
        XCTAssertEqual(res.json["commit"] as? String, "abc1234")
    }

    func testUnknownHKTPathIs404() throws {
        XCTAssertEqual(try request("/hkt/nope").status, 404)
        XCTAssertEqual(try request("/hkt/front", method: "POST", origin: localOrigin).status, 404)
    }

    // MARK: - Windows

    func testWindowListAndShortCache() throws {
        let first = try request("/hkt/windows")
        XCTAssertEqual(first.status, 200)
        XCTAssertEqual((first.json["windows"] as? [[String: Any]])?.first?["app"] as? String, "Safari")
        _ = try request("/hkt/windows")
        XCTAssertEqual(platform.windowCalls, 1, "a second call within 300 ms uses the cache")
    }

    func testWindowListFailureIs500() throws {
        platform.windows = nil
        let res = try request("/hkt/windows")
        XCTAssertEqual(res.status, 500)
        XCTAssertEqual(res.json["error"] as? String, "windows")
    }

    func testFocusNeedsOwnOrigin() throws {
        XCTAssertEqual(try request("/hkt/windows/focus", method: "POST", json: ["pid": 42, "id": 7]).status, 403)
        XCTAssertEqual(try request("/hkt/windows/focus", method: "POST", origin: "https://evil.example",
                                   json: ["pid": 42, "id": 7]).status, 403)
        // A tailnet page from another host is still not this host's own page.
        XCTAssertEqual(try request("/hkt/windows/focus", method: "POST", origin: "https://win-pc.tailnet-example.ts.net:7443",
                                   serve: true, json: ["pid": 42, "id": 7]).status, 403)
        XCTAssertTrue(platform.focused.isEmpty)
    }

    func testFocusValidatesBody() throws {
        for body: [String: Any] in [[:], ["pid": 0, "id": 7], ["pid": 42, "id": -1], ["pid": 4.5, "id": 7], ["pid": true, "id": 7], ["pid": "42", "id": 7]] {
            XCTAssertEqual(try request("/hkt/windows/focus", method: "POST", origin: localOrigin, json: body).status, 400, "\(body)")
        }
        XCTAssertTrue(platform.focused.isEmpty)
    }

    func testFocusRaisesAndDropsWindowCache() throws {
        _ = try request("/hkt/windows")
        let res = try request("/hkt/windows/focus", method: "POST", origin: serveOrigin, serve: true, json: ["pid": 42, "id": 7])
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.json["result"] as? String, "raised")
        XCTAssertEqual(platform.focused.first?.0, 42)
        XCTAssertEqual(platform.focused.first?.1, 7)
        _ = try request("/hkt/windows")
        XCTAssertEqual(platform.windowCalls, 2)
    }

    // MARK: - Input source

    func testInputSourceGet() throws {
        let res = try request("/hkt/input-source")
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.json["id"] as? String, "com.apple.keylayout.ABC")
        platform.inputSource = ""
        XCTAssertEqual(try request("/hkt/input-source").status, 500)
    }

    func testInputSourceSelectChecksOriginAndID() throws {
        let korean = "com.apple.inputmethod.Korean.2SetKorean"
        XCTAssertEqual(try request("/hkt/input-source", method: "POST", json: ["id": korean]).status, 403)
        XCTAssertEqual(try request("/hkt/input-source", method: "POST", origin: localOrigin, json: ["id": "ab"]).status, 400)
        XCTAssertEqual(try request("/hkt/input-source", method: "POST", origin: localOrigin, json: ["id": "a b c"]).status, 400)
        XCTAssertEqual(try request("/hkt/input-source", method: "POST", origin: localOrigin, raw: Data("not json".utf8)).status, 400)
        XCTAssertTrue(platform.selected.isEmpty)

        let ok = try request("/hkt/input-source", method: "POST", origin: serveOrigin, serve: true, json: ["id": korean])
        XCTAssertEqual(ok.status, 200)
        XCTAssertEqual(ok.json["ok"] as? Bool, true)
        XCTAssertEqual(platform.selected, [korean])

        platform.selectResult = "missing"
        let missing = try request("/hkt/input-source", method: "POST", origin: localOrigin, json: ["id": "com.example.none"])
        XCTAssertEqual(missing.status, 409)
        XCTAssertEqual(missing.json["result"] as? String, "missing")
    }

    func testOversizedBodyIs413() throws {
        let big = Data(repeating: 0x61, count: HKTRoutes.maxBodyBytes + 1)
        XCTAssertEqual(try request("/hkt/input-source", method: "POST", origin: localOrigin, raw: big).status, 413)
    }

    // MARK: - Game layout

    func testLayoutStartsEmpty() throws {
        let res = try request("/hkt/game-layout")
        XCTAssertEqual(res.status, 200)
        XCTAssertEqual(res.json["rev"] as? Int, 0)
        XCTAssertTrue(res.json["keys"] is NSNull)
    }

    func testLayoutPutMergesAndCountsRevisions() throws {
        let first = try request("/hkt/game-layout", method: "PUT", origin: localOrigin,
                                json: ["keys": ["AltLeft", "Space", "AltLeft"]])
        XCTAssertEqual(first.status, 200)
        XCTAssertEqual(first.json["keys"] as? [String], ["AltLeft", "Space"])
        XCTAssertEqual(first.json["rev"] as? Int, 1)
        XCTAssertNotNil(first.json["updatedAt"] as? String)

        let second = try request("/hkt/game-layout", method: "PUT", origin: localOrigin,
                                 json: ["pad": ["b0": "Space", "a1-": "ArrowUp"], "pos": ["AltLeft": [0.25, 1]]])
        XCTAssertEqual(second.status, 200)
        XCTAssertEqual(second.json["keys"] as? [String], ["AltLeft", "Space"], "a missing field keeps the stored one")
        XCTAssertEqual((second.json["pad"] as? [String: String])?["a1-"], "ArrowUp")
        XCTAssertEqual(second.json["rev"] as? Int, 2)

        let stored = try XCTUnwrap(HKTRoutes.object(try Data(contentsOf: base.appendingPathComponent("game-layout.json"))))
        XCTAssertEqual(stored["rev"] as? Int, 2)
        XCTAssertEqual((stored["pos"] as? [String: [Double]])?["AltLeft"], [0.25, 1])
        XCTAssertEqual(try request("/hkt/game-layout").json["rev"] as? Int, 2)
    }

    func testLayoutKeepsExistingFileFromNodeSideDoor() throws {
        try Data(#"{"keys":["KeyZ"],"pad":null,"pos":{"KeyZ":[0.1,0.2]},"rev":41,"updatedAt":"2026-12-17T00:00:00.000Z"}"#.utf8)
            .write(to: base.appendingPathComponent("game-layout.json"))
        XCTAssertEqual(try request("/hkt/game-layout").json["rev"] as? Int, 41)
        let res = try request("/hkt/game-layout", method: "PUT", origin: localOrigin, json: ["keys": ["KeyX"]])
        XCTAssertEqual(res.json["rev"] as? Int, 42)
        XCTAssertEqual((res.json["pos"] as? [String: [Double]])?["KeyZ"], [0.1, 0.2])
        XCTAssertTrue(res.json["pad"] is NSNull)
    }

    func testLayoutRejectsBadBodies() throws {
        let bad: [Any] = [
            [:] as [String: Any],
            ["keys": "AltLeft"],
            ["keys": ["Alt Left"]],
            ["keys": Array(repeating: "KeyA", count: 129)],
            ["pad": ["x0": "Space"]],
            ["pad": ["b0": 5]],
            ["pos": ["AltLeft": [0.5]]],
            ["pos": ["AltLeft": [0.5, 1.5]]],
            ["pos": ["AltLeft": [true, 0.5]]],
            ["keys", "AltLeft"]
        ]
        for body in bad {
            XCTAssertEqual(try request("/hkt/game-layout", method: "PUT", origin: localOrigin, json: body).status, 400, "\(body)")
        }
        XCTAssertFalse(FileManager.default.fileExists(atPath: base.appendingPathComponent("game-layout.json").path))
    }

    func testLayoutWriteNeedsAllowedOrigin() throws {
        XCTAssertEqual(try request("/hkt/game-layout", method: "PUT", json: ["keys": ["Space"]]).status, 403)
        XCTAssertEqual(try request("/hkt/game-layout", method: "PUT", origin: "https://evil.example", serve: true,
                                   json: ["keys": ["Space"]]).status, 403)
        XCTAssertEqual(try request("/hkt/game-layout", method: "PUT", origin: "https://win-pc.other-tailnet.ts.net", serve: true,
                                   json: ["keys": ["Space"]]).status, 403)
        XCTAssertEqual(try request("/hkt/game-layout", method: "PUT", origin: "http://win-pc.tailnet-example.ts.net", serve: true,
                                   json: ["keys": ["Space"]]).status, 403)
    }

    func testLayoutCORSForPagesOnTheSameTailnet() throws {
        let windowsPage = "https://win-pc.tailnet-example.ts.net:7443"
        let preflight = try request("/hkt/game-layout", method: "OPTIONS", origin: windowsPage, serve: true)
        XCTAssertEqual(preflight.status, 204)
        XCTAssertEqual(preflight.headers["access-control-allow-origin"], windowsPage)
        XCTAssertEqual(preflight.headers["access-control-allow-methods"], "GET, PUT, OPTIONS")

        let put = try request("/hkt/game-layout", method: "PUT", origin: windowsPage, serve: true, json: ["keys": ["Space"]])
        XCTAssertEqual(put.status, 200)
        XCTAssertEqual(put.headers["access-control-allow-origin"], windowsPage)

        let get = try request("/hkt/game-layout", origin: "https://host-b.tailnet-example.ts.net", serve: true)
        XCTAssertEqual(get.headers["access-control-allow-origin"], "https://host-b.tailnet-example.ts.net")

        let foreign = try request("/hkt/game-layout", method: "OPTIONS", origin: "https://evil.example", serve: true)
        XCTAssertEqual(foreign.status, 403)
        XCTAssertNil(foreign.headers["access-control-allow-origin"])
    }

    func testTailnetOriginMatching() {
        let suffix = ".tailnet-example.ts.net"
        XCTAssertEqual(HKTRoutes.tailnetSuffix(fromRemoteOrigin: "https://host-a.tailnet-example.ts.net:7443"), suffix)
        XCTAssertNil(HKTRoutes.tailnetSuffix(fromRemoteOrigin: nil))
        XCTAssertTrue(HKTRoutes.isTailnetOrigin("https://win-pc.tailnet-example.ts.net", suffix: suffix))
        XCTAssertTrue(HKTRoutes.isTailnetOrigin("https://WIN-PC.tailnet-example.ts.net:7443", suffix: suffix))
        XCTAssertFalse(HKTRoutes.isTailnetOrigin("https://a.b.tailnet-example.ts.net", suffix: suffix))
        XCTAssertFalse(HKTRoutes.isTailnetOrigin("https://x.tailnet-example.ts.net.evil.com", suffix: suffix))
        XCTAssertFalse(HKTRoutes.isTailnetOrigin("https://x.tailnet-example.ts.net:", suffix: suffix))
        XCTAssertFalse(HKTRoutes.isTailnetOrigin("https://.tailnet-example.ts.net", suffix: suffix))
    }

    // MARK: - Backups

    func testDailyBackupOnlyWhenChangedAndKeeps60() async throws {
        let layout = base.appendingPathComponent("game-layout.json")
        let backups = base.appendingPathComponent("backups")
        let none = await hkt.backupLayout()
        XCTAssertNil(none, "no layout on this Mac: no backup")

        try Data(#"{"keys":["Space"],"rev":1}"#.utf8).write(to: layout)
        try FileManager.default.createDirectory(at: backups, withIntermediateDirectories: true)
        let start = ISO8601DateFormatter().date(from: "2000-01-01T12:00:00Z")!
        for day in 0..<60 {
            let name = "game-layout-\(HKTRoutes.localDate(start.addingTimeInterval(Double(day) * 86_400))).json"
            try Data("old \(day)".utf8).write(to: backups.appendingPathComponent(name))
        }
        try Data("ignore".utf8).write(to: backups.appendingPathComponent("notes.txt"))
        let date = ISO8601DateFormatter().date(from: "2099-03-04T12:00:00Z")!
        let name = await hkt.backupLayout(now: date)
        XCTAssertEqual(name, "game-layout-\(HKTRoutes.localDate(date)).json")
        let files = try FileManager.default.contentsOfDirectory(atPath: backups.path).filter { $0.hasPrefix("game-layout-") }
        XCTAssertEqual(files.count, 60)
        XCTAssertTrue(files.contains(name!))
        XCTAssertTrue(FileManager.default.fileExists(atPath: backups.appendingPathComponent("notes.txt").path))

        let again = await hkt.backupLayout(now: date.addingTimeInterval(86_400 * 3))
        XCTAssertEqual(again, name, "unchanged layout: newest copy reused")
        XCTAssertEqual(try request("/hkt/health").json["layoutBackup"] as? String, name)
    }

    // MARK: - Updates

    func testUpdatesServeFilesReadOnly() throws {
        let updates = base.appendingPathComponent("updates")
        try FileManager.default.createDirectory(at: updates, withIntermediateDirectories: true)
        try Data(#"{"version":"2.2.1"}"#.utf8).write(to: updates.appendingPathComponent("latest.json"))
        try Data([0x50, 0x4b, 0x03, 0x04]).write(to: updates.appendingPathComponent("TailRemote-2.2.1-arm64.zip"))
        try Data("secret".utf8).write(to: base.appendingPathComponent("game-layout.json"))
        try FileManager.default.createDirectory(at: updates.appendingPathComponent("dir"), withIntermediateDirectories: true)

        let manifest = try request("/hkt/updates/latest.json", serve: true)
        XCTAssertEqual(manifest.status, 200)
        XCTAssertEqual(manifest.headers["content-type"], "application/json")
        XCTAssertEqual(manifest.json["version"] as? String, "2.2.1")

        let zip = try request("/hkt/updates/TailRemote-2.2.1-arm64.zip")
        XCTAssertEqual(zip.status, 200)
        XCTAssertEqual(zip.headers["content-type"], "application/octet-stream")
        XCTAssertEqual(zip.body, Data([0x50, 0x4b, 0x03, 0x04]))

        let head = try request("/hkt/updates/latest.json", method: "HEAD")
        XCTAssertEqual(head.status, 200)
        XCTAssertTrue(head.body.isEmpty)

        for path in ["/hkt/updates/missing.json", "/hkt/updates/..%2Fgame-layout.json", "/hkt/updates/../game-layout.json",
                     "/hkt/updates/.hidden", "/hkt/updates/dir", "/hkt/updates/"] {
            XCTAssertEqual(try request(path).status, 404, path)
        }
        XCTAssertEqual(try request("/hkt/updates/latest.json", method: "PUT", origin: localOrigin, json: [:]).status, 404)
    }

    // MARK: - Update manifest address

    func testManifestURLFromInfoPlist() {
        XCTAssertEqual(AppUpdater.manifestURL(infoDictionary: nil), AppUpdater.officialManifestURL)
        XCTAssertEqual(AppUpdater.manifestURL(infoDictionary: ["HKTUpdateManifestURL": ""]), AppUpdater.officialManifestURL)
        XCTAssertEqual(AppUpdater.manifestURL(infoDictionary: ["HKTUpdateManifestURL": "http://example.ts.net/latest.json"]),
                       AppUpdater.officialManifestURL, "plain http is not accepted")
        XCTAssertEqual(AppUpdater.manifestURL(infoDictionary: ["HKTUpdateManifestURL": " https://host.example.ts.net:7443/hkt/updates/latest.json "]),
                       URL(string: "https://host.example.ts.net:7443/hkt/updates/latest.json"))
        XCTAssertEqual(AppUpdater.manifestURL, AppUpdater.officialManifestURL, "the test bundle has no key")
    }
}

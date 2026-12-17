// Window list for the HKT viewer's window mode (macOS side door).
//   windows                -> JSON {displays:[{id,x,y,w,h,main}], windows:[{id,pid,app,title,x,y,w,h}]}
//                             in global display points, front-most window first
//   windows focus <pid> <windowId>
//                          -> brings that app to the front and, when this
//                             process may use Accessibility, raises the window
import AppKit
import ApplicationServices

func displays() -> [[String: Any]] {
    var count: UInt32 = 0
    CGGetActiveDisplayList(0, nil, &count)
    var ids = [CGDirectDisplayID](repeating: 0, count: Int(count))
    CGGetActiveDisplayList(count, &ids, &count)
    return ids.map { id in
        let b = CGDisplayBounds(id)
        let uuid = CGDisplayCreateUUIDFromDisplayID(id).map { CFUUIDCreateString(nil, $0.takeRetainedValue()) as String } ?? ""
        return ["id": uuid.lowercased(), "x": b.origin.x, "y": b.origin.y, "w": b.width, "h": b.height, "main": CGDisplayIsMain(id) != 0]
    }
}

func windows() -> [[String: Any]] {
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

func focus(pid: pid_t, windowId: Int) -> String {
    guard let app = NSRunningApplication(processIdentifier: pid) else { return "missing" }
    var raised = false
    if AXIsProcessTrusted() {
        let axApp = AXUIElementCreateApplication(pid)
        var value: AnyObject?
        if AXUIElementCopyAttributeValue(axApp, kAXWindowsAttribute as CFString, &value) == .success, let wins = value as? [AXUIElement] {
            // Match by frame: AX has no public window number.
            let target = windows().first { ($0["id"] as? Int) == windowId }
            for win in wins {
                var pos: AnyObject?, size: AnyObject?
                AXUIElementCopyAttributeValue(win, kAXPositionAttribute as CFString, &pos)
                AXUIElementCopyAttributeValue(win, kAXSizeAttribute as CFString, &size)
                var p = CGPoint.zero, s = CGSize.zero
                if let pos { AXValueGetValue(pos as! AXValue, .cgPoint, &p) }
                if let size { AXValueGetValue(size as! AXValue, .cgSize, &s) }
                if let t = target, abs(p.x - (t["x"] as! CGFloat)) < 2, abs(p.y - (t["y"] as! CGFloat)) < 2,
                   abs(s.width - (t["w"] as! CGFloat)) < 2, abs(s.height - (t["h"] as! CGFloat)) < 2 {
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

let args = CommandLine.arguments
if args.count >= 4 && args[1] == "focus", let pid = pid_t(args[2]), let wid = Int(args[3]) {
    print(focus(pid: pid, windowId: wid))
    exit(0)
}
let data = try! JSONSerialization.data(withJSONObject: ["displays": displays(), "windows": windows()])
print(String(data: data, encoding: .utf8)!)

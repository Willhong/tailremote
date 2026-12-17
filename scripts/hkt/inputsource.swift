// Read or select the macOS keyboard input source for the HKT viewer proxy.
//   inputsource                 -> prints the current source ID
//   inputsource select <id>     -> selects it (see bounce below), prints ok
//   inputsource serve           -> long-lived: reads "get" / "select <id>"
//                                  lines on stdin, answers one line each
// Apps only pick up a CJK input method change when they are activated, so
// after selecting we focus a tiny transparent window for a moment and hand
// focus straight back to the app in front (same trick as macism).
import AppKit
import Carbon

func sourceID(_ source: TISInputSource) -> String {
    guard let raw = TISGetInputSourceProperty(source, kTISPropertyInputSourceID) else { return "" }
    return Unmanaged<CFString>.fromOpaque(raw).takeUnretainedValue() as String
}
func current() -> String { sourceID(TISCopyCurrentKeyboardInputSource().takeRetainedValue()) }
func spin(_ seconds: Double) { RunLoop.current.run(until: Date().addingTimeInterval(seconds)) }

let app = NSApplication.shared
app.setActivationPolicy(.accessory)
let window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 2, height: 2), styleMask: [.borderless], backing: .buffered, defer: false)
window.isOpaque = false
window.backgroundColor = .clear
window.alphaValue = 0.01
window.level = .floating
window.ignoresMouseEvents = true

func select(_ id: String) -> String {
    let list = TISCreateInputSourceList(nil, false).takeRetainedValue() as! [TISInputSource]
    guard let source = list.first(where: { sourceID($0) == id }) else { return "missing" }
    let status = TISSelectInputSource(source)
    guard status == noErr else { return "error \(status)" }
    let front = NSWorkspace.shared.frontmostApplication
    window.makeKeyAndOrderFront(nil)
    app.activate(ignoringOtherApps: true)
    spin(0.03)
    window.orderOut(nil)
    front?.activate()
    spin(0.03)
    return "ok"
}

let args = CommandLine.arguments
if args.count >= 3 && args[1] == "select" {
    let result = select(args[2])
    print(result)
    exit(result == "ok" ? 0 : 1)
}
if args.count >= 2 && args[1] == "serve" {
    setvbuf(stdout, nil, _IOLBF, 0)
    while let line = readLine() {
        let parts = line.split(separator: " ", maxSplits: 1).map(String.init)
        if parts.first == "select", parts.count == 2 { print(select(parts[1])) }
        else { print(current()) }
    }
    exit(0)
}
print(current())

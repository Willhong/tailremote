// HKT fork: helpers the fork web viewer uses for game Hangul input, the same
// routes the macOS side door answers.
//   GET  /hkt/front         -> {"app": "<process name>", "title": "<window title>"}
//                              of the foreground window, so "Auto" can tell a
//                              game (MapleStory) is in front.
//   GET  /hkt/input-source  -> {"id": "windows.ime.korean" | "windows.ime.latin"}
//                              the Korean IME mode (한/영) of the focused window.
//   POST /hkt/input-source {"id"} -> any id containing "korean" turns Hangul
//                              mode on (한/영 key), anything else turns it off. 200 when the
//                              window is in that mode afterwards, 409 otherwise.
// The viewer then presses Hangul as 2-set keys (한 -> G K S), so the Windows
// IME composes it like a real keyboard; games that read key events (such as
// MapleStory) get Hangul instead of "a" from Unicode text injection.
// POSTs pass the host's same-origin check like every other write.
#include "HostInternal.h"
#include <imm.h>
#include <cctype>

namespace tv::host_detail {
namespace {
constexpr WPARAM kGetConversionMode = 0x0001;  // IMC_GETCONVERSIONMODE
constexpr WPARAM kSetConversionMode = 0x0002;  // IMC_SETCONVERSIONMODE
constexpr char kKoreanId[] = "windows.ime.korean";
constexpr char kLatinId[] = "windows.ime.latin";

std::string narrow(const wchar_t* s, int len) {
    if (len <= 0) return {};
    int size = WideCharToMultiByte(CP_UTF8, 0, s, len, nullptr, 0, nullptr, nullptr);
    std::string out(size > 0 ? size : 0, '\0');
    if (size > 0) WideCharToMultiByte(CP_UTF8, 0, s, len, out.data(), size, nullptr, nullptr);
    return out;
}

// The window that gets keys: the focused child of the foreground window.
HWND focusWindow(DWORD* threadId = nullptr) {
    HWND fg = GetForegroundWindow();
    if (!fg) return nullptr;
    DWORD tid = GetWindowThreadProcessId(fg, nullptr);
    if (threadId) *threadId = tid;
    GUITHREADINFO gti{};
    gti.cbSize = sizeof(gti);
    if (GetGUIThreadInfo(tid, &gti) && gti.hwndFocus) return gti.hwndFocus;
    return fg;
}

// Korean IME conversion mode of the focused window: 1 Hangul, 0 English,
// -1 unknown (no window, no IME, or the window does not answer).
int readMode(HWND w, DWORD_PTR* modeOut = nullptr) {
    if (!w) return -1;
    HWND ime = ImmGetDefaultIMEWnd(w);
    if (!ime) return -1;
    DWORD_PTR mode = 0;
    if (!SendMessageTimeoutW(ime, WM_IME_CONTROL, kGetConversionMode, 0, SMTO_ABORTIFHUNG, 300, &mode)) return -1;
    if (modeOut) *modeOut = mode;
    return (mode & IME_CMODE_HANGUL) ? 1 : 0;
}

void tapHangulKey() {
    INPUT keys[2]{};
    for (auto& k : keys) { k.type = INPUT_KEYBOARD; k.ki.wVk = VK_HANGUL; }
    keys[1].ki.dwFlags = KEYEVENTF_KEYUP;
    SendInput(2, keys, sizeof(INPUT));
}
bool waitMode(int want) {
    for (int i = 0; i < 8; ++i) {
        Sleep(15);
        if (readMode(focusWindow()) == want) return true;
    }
    return false;
}

// Measured on Windows 11 (Microsoft Korean IME): setting the conversion mode
// by message turns Hangul OFF properly (and commits the syllable being
// composed), but turning it ON only changes the reported mode; keys still
// type Latin. So Hangul is turned on with the 한/영 key, like a person would.
// A window whose IME has not seen a key yet may swallow the first one, so the
// key is pressed once more if the mode did not change.
bool setMode(bool hangul) {
    DWORD tid = 0;
    HWND w = focusWindow(&tid);
    DWORD_PTR mode = 0;
    const int want = hangul ? 1 : 0;
    const int now = readMode(w, &mode);
    if (now < 0) return false;
    if (now == want) return true;
    if (hangul) {
        if (LOWORD(reinterpret_cast<UINT_PTR>(GetKeyboardLayout(tid))) != 0x0412) return false;
        for (int attempt = 0; attempt < 2; ++attempt) {
            tapHangulKey();
            if (waitMode(1)) return true;
        }
        return false;
    }
    HWND ime = ImmGetDefaultIMEWnd(w);
    DWORD_PTR ignored = 0;
    SendMessageTimeoutW(ime, WM_IME_CONTROL, kSetConversionMode, mode & ~static_cast<DWORD_PTR>(IME_CMODE_HANGUL), SMTO_ABORTIFHUNG, 300, &ignored);
    if (waitMode(0)) return true;
    tapHangulKey();
    return waitMode(0);
}

bool mentionsKorean(std::string id) {
    for (auto& c : id) c = static_cast<char>(std::tolower(static_cast<unsigned char>(c)));
    return id.find("korean") != std::string::npos;
}
} // namespace

void registerHktRoutes(http::Server& srv, bool isDirect) {
    if (isDirect) return;  // tailnet links only, like the macOS side door
    srv.Get("/hkt/front", [](const Req&, Res& res) {
        std::string app, title;
        if (HWND fg = GetForegroundWindow()) {
            wchar_t buf[512];
            title = narrow(buf, GetWindowTextW(fg, buf, 512));
            DWORD pid = 0;
            GetWindowThreadProcessId(fg, &pid);
            if (HANDLE p = OpenProcess(PROCESS_QUERY_LIMITED_INFORMATION, FALSE, pid)) {
                DWORD len = 512;
                if (QueryFullProcessImageNameW(p, 0, buf, &len)) {
                    std::wstring path(buf, len);
                    auto name = path.substr(path.find_last_of(L"\\/") + 1);
                    if (auto dot = name.find_last_of(L'.'); dot != std::wstring::npos) name.resize(dot);
                    app = narrow(name.data(), static_cast<int>(name.size()));
                }
                CloseHandle(p);
            }
        }
        auto doc = MutJsonDoc::object();
        doc.root().set("app", app).set("title", title);
        reply(res, doc);
    });
    srv.Get("/hkt/input-source", [](const Req&, Res& res) {
        const int mode = readMode(focusWindow());
        auto doc = MutJsonDoc::object();
        doc.root().set("id", mode == 1 ? kKoreanId : kLatinId).set("known", mode >= 0);
        reply(res, doc);
    });
    srv.Post("/hkt/input-source", [](const Req& r, Res& res) {
        auto bodyDoc = parseBody(r.body);
        if (!bodyDoc || !bodyDoc.root().isObject()) return replyError(res, "Invalid JSON body.", 400);
        const std::string id(bodyDoc.root().str("id"));
        if (id.empty() || id.size() > 200) return replyError(res, "id required", 400);
        const bool ok = setMode(mentionsKorean(id));
        auto doc = MutJsonDoc::object();
        doc.root().set("ok", ok);
        reply(res, doc, ok ? 200 : 409);
    });
}
} // namespace tv::host_detail

import CryptoKit
import SwiftUI
import UniformTypeIdentifiers
import WebKit

/// The web view the game runs in.
struct GameView: UIViewRepresentable {

    func makeCoordinator() -> Harbour { Harbour() }

    func makeUIView(context: Context) -> WKWebView {
        let harbour = context.coordinator, setup = WKWebViewConfiguration()
        setup.setURLSchemeHandler(harbour, forURLScheme: Harbour.scheme)
        setup.userContentController.add(harbour, name: "save")
        setup.userContentController.addScriptMessageHandler(harbour, contentWorld: .page, name: "backup")
        setup.mediaTypesRequiringUserActionForPlayback = []
        setup.allowsInlineMediaPlayback = true
        harbour.handOver(to: setup.userContentController)

        let view = WKWebView(frame: .zero, configuration: setup)
        view.navigationDelegate = harbour
        view.isOpaque = false // the launch colour shows through until the first picture is there
        view.backgroundColor = .clear
        view.scrollView.bounces = false
        view.scrollView.contentInsetAdjustmentBehavior = .never // the page keeps clear of the notch itself
        view.allowsLinkPreview = false
        #if DEBUG
        if #available(iOS 16.4, *) { view.isInspectable = true } // lets Safari's developer tools look inside a debug build
        #endif
        view.load(URLRequest(url: Harbour.home))
        return view
    }

    func updateUIView(_ view: WKWebView, context: Context) {}
}

/// Hands the page the files inside the app, keeps a second copy of its save, and sends links to anywhere else to Safari.
final class Harbour: NSObject {
    static let scheme = "game"
    static let home = URL(string: "\(scheme)://app/index.html")!

    private let files = Bundle.main.resourceURL!.appendingPathComponent("web", isDirectory: true)
    private let shelf = UserDefaults.standard
    private let cloud = CloudBackup()
    private var pickerReply: (@MainActor (Any?, String?) -> Void)?
    private var exportURL: URL?

    /// The page asks for its save the moment it starts, so the answer has to be waiting there. Used by web/js/save.js.
    func handOver(to page: WKUserContentController) {
        let save = shelf.string(forKey: "save") ?? ""
        guard let data = try? JSONEncoder().encode(save), let text = String(data: data, encoding: .utf8) else { return }
        page.removeAllUserScripts()
        page.addUserScript(WKUserScript(
            source: """
            window.SSApp = (current => ({
              load: () => current,
              save: text => { webkit.messageHandlers.save.postMessage(text); current = text; },
              canUndo: \(shelf.string(forKey: "beforeRestore") != nil),
              backup: (action, text = '') => webkit.messageHandlers.backup.postMessage({ action, text })
            }))(\(text));
            """,
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}

extension Harbour: WKScriptMessageHandler {
    func userContentController(_ page: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.frameInfo.isMainFrame, message.webView?.url == Self.home, let text = message.body as? String else { return }
        if text.isEmpty { shelf.removeObject(forKey: "beforeRestore") }
        shelf.set(text, forKey: "save")
        cloud.saved(text)
        handOver(to: page)
    }
}

/// Files can save a copy on iCloud Drive without giving the game access to the player's iCloud account.
/// The checksum detects damaged files. The game still validates the shop itself before asking to restore it.
private struct ShopBackup: Codable {
    let format: String
    let shop: String
    let checksum: Data

    init(_ text: String) {
        format = "Salt & Solder 1"
        shop = text
        checksum = Data(SHA256.hash(data: Data(text.utf8)))
    }

    static func read(_ url: URL) throws -> String {
        // The picker supplies a local copy. Only read a bounded amount, even if the player chose a huge JSON file.
        let file = try FileHandle(forReadingFrom: url)
        defer { try? file.close() }
        let limit = 128 * 1024
        guard let bytes = try file.read(upToCount: limit + 1), bytes.count <= limit else { throw CocoaError(.fileReadCorruptFile) }
        let copy = try JSONDecoder().decode(Self.self, from: bytes)
        guard copy.format == "Salt & Solder 1", copy.checksum == Self(copy.shop).checksum else { throw CocoaError(.fileReadCorruptFile) }
        return copy.shop
    }
}

extension Harbour: WKScriptMessageHandlerWithReply, UIDocumentPickerDelegate, UIAdaptivePresentationControllerDelegate {
    func userContentController(_ page: WKUserContentController, didReceive message: WKScriptMessage,
                               replyHandler reply: @escaping @MainActor (Any?, String?) -> Void) {
        guard message.frameInfo.isMainFrame, let view = message.webView, view.url == Self.home,
              let body = message.body as? [String: String], let action = body["action"], let text = body["text"],
              pickerReply == nil else { return reply(nil, "Please return to the shop and try again.") }

        do {
            switch action {
            case "status": return reply(cloud.status(), nil)
            case "cloud": return reply(try cloud.read(), nil)
            case "enable", "disable":
                guard text.isEmpty || Int64(text) != nil else { return reply(nil, "Check the iCloud backup date again.") }
                return reply(try cloud.setAuto(action == "enable", expected: Int64(text)), nil)
            default: break
            }
        } catch {
            return reply(nil, error.localizedDescription)
        }

        // Checkpoint the existing shop before replacing either of its normal saves. Start over clears this copy too.
        if action == "previous" { return reply(shelf.string(forKey: "beforeRestore"), nil) }
        if action == "checkpoint" {
            guard !text.isEmpty else { return reply(nil, "Your current shop could not be kept.") }
            shelf.set(text, forKey: "beforeRestore")
            guard shelf.string(forKey: "beforeRestore") == text else { return reply(nil, "Your current shop could not be kept.") }
            cloud.saved("") // pause automatic backups so trying an old shop leaves the iCloud copy intact
            return reply(true, nil)
        }

        guard let host = view.window?.rootViewController, host.presentedViewController == nil else {
            return reply(nil, "Files is busy. Try again in a moment.")
        }
        let picker: UIDocumentPickerViewController
        switch action {
        case "open":
            picker = UIDocumentPickerViewController(forOpeningContentTypes: [.json], asCopy: true)
        case "export":
            let stamp = DateFormatter()
            stamp.locale = Locale(identifier: "en_US_POSIX")
            stamp.dateFormat = "yyyy-MM-dd HH-mm-ss"
            let name = "Salt and Solder \(stamp.string(from: Date())).json"
            let file = FileManager.default.temporaryDirectory.appendingPathComponent(name)
            do {
                try JSONEncoder().encode(ShopBackup(text)).write(to: file, options: [.atomic, .completeFileProtection])
            } catch {
                return reply(nil, "Could not make a backup. Check the free space on this device.")
            }
            exportURL = file
            picker = UIDocumentPickerViewController(forExporting: [file], asCopy: true)
        default:
            return reply(nil, "Unknown backup action.")
        }
        pickerReply = reply
        picker.delegate = self
        host.present(picker, animated: true)
        picker.presentationController?.delegate = self
    }

    @MainActor private func finishPicker(_ result: Any?, _ error: String? = nil) {
        if let url = exportURL { try? FileManager.default.removeItem(at: url) }
        exportURL = nil
        let reply = pickerReply
        pickerReply = nil
        reply?(result, error)
    }

    func documentPickerWasCancelled(_ controller: UIDocumentPickerViewController) { finishPicker(NSNull()) }
    func presentationControllerDidDismiss(_ presentationController: UIPresentationController) { finishPicker(NSNull()) }

    func documentPicker(_ controller: UIDocumentPickerViewController, didPickDocumentsAt urls: [URL]) {
        guard let url = urls.first else { return finishPicker(nil, "Files could not finish. Try again.") }
        if exportURL != nil { return finishPicker(true) }
        do {
            finishPicker(try ShopBackup.read(url))
        } catch {
            finishPicker(nil, "Choose a complete Salt & Solder backup. Your current shop is safe.")
        }
    }
}

extension Harbour: WKURLSchemeHandler {
    func webView(_ view: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url else { return }
        let file = files.appendingPathComponent(url.path)
        let data = try? Data(contentsOf: file)
        var type = UTType(filenameExtension: file.pathExtension)?.preferredMIMEType ?? "application/octet-stream"
        if type.hasPrefix("text/") { type += "; charset=utf-8" }
        let head = ["Content-Type": type, "Content-Length": "\(data?.count ?? 0)", "Cache-Control": "no-store"]
        guard let answer = HTTPURLResponse(url: url, statusCode: data == nil ? 404 : 200, httpVersion: "HTTP/1.1", headerFields: head) else { return }
        task.didReceive(answer)
        task.didReceive(data ?? Data())
        task.didFinish()
    }

    func webView(_ view: WKWebView, stop task: WKURLSchemeTask) {} // every answer is given at once, so there is nothing to stop
}

extension Harbour: WKNavigationDelegate {
    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url, url.scheme != Self.scheme else { return decisionHandler(.allow) }
        if action.navigationType == .linkActivated, url.scheme == "https" || url.scheme == "mailto" {
            UIApplication.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    /// The system took the page's memory back while the game was away. The shop is saved, so open it again.
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        view.load(URLRequest(url: Self.home))
    }
}

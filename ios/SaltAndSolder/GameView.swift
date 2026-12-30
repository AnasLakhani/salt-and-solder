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

    /// The page asks for its save the moment it starts, so the answer has to be waiting there. Used by web/js/save.js.
    func handOver(to page: WKUserContentController) {
        let save = shelf.string(forKey: "save") ?? ""
        guard let data = try? JSONEncoder().encode(save), let text = String(data: data, encoding: .utf8) else { return }
        page.removeAllUserScripts()
        page.addUserScript(WKUserScript(
            source: "window.SSApp = { load: () => \(text), save: text => webkit.messageHandlers.save.postMessage(text) };",
            injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }
}

extension Harbour: WKScriptMessageHandler {
    func userContentController(_ page: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let text = message.body as? String else { return }
        shelf.set(text, forKey: "save")
        handOver(to: page)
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

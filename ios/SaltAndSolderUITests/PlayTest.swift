import XCTest

/// Plays the finished app with a finger, on a simulated iPhone or iPad. The web tests already play the whole game, so this looks at what only
/// the app does: hand the page its files, fill the screen, keep the shop safe outside the page, and send links to Safari.
/// In Xcode: Product > Test. From a terminal: node tools/iphone-check.mjs
final class PlayTest: XCTestCase {

    private let app = XCUIApplication(), id = "com.salt.solder"
    private var page: XCUIElement { app.webViews.firstMatch }
    /// The big button on the title: Play for a new shop, Carry on for one it knows.
    private var start: XCUIElement { page.buttons.matching(NSPredicate(format: "label IN {'Play', 'Carry on'}")).firstMatch }

    override func setUp() {
        continueAfterFailure = false
    }

    override func tearDown() {
        if let run = testRun, run.totalFailureCount > 0 { keep(XCUIScreen.main.screenshot(), "the last screen") }
    }

    func testTheApp() throws {
        app.launch()
        check("opens and says Play", start.waitForExistence(timeout: 240) && start.label == "Play") // the very first page takes a busy Mac minutes
        let frame = page.frame, glass = XCUIScreen.main.screenshot().image.cgImage! // an app shown in a box with black edges has a window just as small, so the glass has to match too
        check("fills the whole screen", frame == app.windows.firstMatch.frame && abs(frame.width * CGFloat(glass.height) - frame.height * CGFloat(glass.width)) < CGFloat(glass.width), "\(frame)")

        page.buttons["Play"].tap()
        check("a tap on Play starts the game", page.buttons["Pause and settings"].waitForExistence(timeout: 30))
        look("the harbour is drawn")

        XCUIDevice.shared.orientation = .landscapeLeft
        check("turning the phone turns the game", soon { self.page.frame.width > self.page.frame.height } && page.buttons["Pause and settings"].exists)
        look("and it is still drawn")
        XCUIDevice.shared.orientation = .portrait
        check("and turns back", soon { self.page.frame.width < self.page.frame.height })

        page.buttons.matching(NSPredicate(format: "label BEGINSWITH 'Outfits'")).firstMatch.tap()
        XCTAssertTrue(page.buttons["Close"].waitForExistence(timeout: 30))
        look("Pim stands in the wardrobe")
        page.buttons["Close"].tap()

        XCUIDevice.shared.press(.home)
        XCTAssertTrue(app.wait(for: .runningBackground, timeout: 30) || app.wait(for: .runningBackgroundSuspended, timeout: 30))
        app.activate()
        check("back from the home screen, the shop is paused", page.buttons["Resume"].waitForExistence(timeout: 30))
        page.buttons["Resume"].tap()
        check("and Resume carries on", soon { !self.page.buttons["Resume"].exists })

        page.buttons["Pause and settings"].tap()
        check("the app offers backups", page.buttons["Shop backups"].waitForExistence(timeout: 30))
        page.buttons["Shop backups"].tap()
        for action in ["Back up", "Restore"] {
            let button = page.buttons[action]
            XCTAssertTrue(button.waitForExistence(timeout: 30))
            button.tap()
            // Use the real Files sheet, but never save to or open anything from the tester's account.
            let cancel = app.buttons.matching(NSPredicate(format: "label IN {'Cancel', 'Close'}")).firstMatch
            let bar = app.navigationBars.firstMatch
            check("\(action) opens Files", soon {
                (cancel.exists && cancel.isHittable) || self.app.buttons["Save"].exists || self.app.searchFields.firstMatch.exists
            })
            if cancel.exists && cancel.isHittable {
                cancel.tap()
            } else {
                // On recent iPhones the Save sheet can show only Back, More and Save.
                // Dismiss the sheet using the handle, leaving the file untouched.
                let top = bar.exists ? bar.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.4))
                    : app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.11))
                top.press(forDuration: 0.1, thenDragTo: app.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.94)))
            }
            check("cancelling returns to backups", soon { button.exists && button.isHittable && button.isEnabled })
        }
        page.buttons["Back"].tap()
        XCTAssertTrue(page.links["Privacy"].waitForExistence(timeout: 30))
        page.links["Privacy"].tap()
        check("the privacy page opens in the app", page.links["Back to the game"].waitForExistence(timeout: 30))
        page.links["AnasLakhani"].firstMatch.tap()
        check("a link to the web opens Safari", XCUIApplication(bundleIdentifier: "com.apple.mobilesafari").wait(for: .runningForeground, timeout: 60))
        app.activate()
        check("and not the app", page.links["Back to the game"].waitForExistence(timeout: 30))
        page.links["Back to the game"].tap()
        check("the game finds its shop again", page.buttons["Carry on"].waitForExistence(timeout: 60))

        page.links["Help"].tap()
        let email = page.links.matching(NSPredicate(format: "label CONTAINS '@'")).firstMatch
        check("Help shows the support email link", email.waitForExistence(timeout: 30))
        page.links["Back to the game"].tap()
        check("back from Help keeps the shop", page.buttons["Carry on"].waitForExistence(timeout: 60))

        // The system may tidy away what a web page has stored. The app's own copy has to bring the shop back.
        app.terminate()
        let stored = try folder().appendingPathComponent("Library/WebKit")
        XCTAssertTrue(FileManager.default.fileExists(atPath: stored.path), "the web view stored nothing, so there is nothing to lose")
        try FileManager.default.removeItem(at: stored)
        app.launch()
        check("the shop survives when the web view forgets it", start.waitForExistence(timeout: 240) && start.label == "Carry on")
    }

    // MARK: - Helpers

    private func check(_ what: String, _ good: Bool, _ more: String = "") {
        print("\(good ? "PASS" : "FAIL") \(what)  \(more)")
        XCTAssertTrue(good, what)
    }

    private func soon(_ test: @escaping () -> Bool) -> Bool {
        XCTWaiter().wait(for: [XCTNSPredicateExpectation(predicate: NSPredicate { _, _ in test() }, object: nil)], timeout: 30) == .completed
    }

    /// The harbour must really be painted: plenty of colours and no big black hole. Only the middle counts, where there is no menu.
    private func look(_ what: String) {
        let picture = XCUIScreen.main.screenshot(), whole = picture.image.cgImage!, side = 96
        let middle = whole.cropping(to: CGRect(x: whole.width / 4, y: whole.height / 4, width: whole.width / 2, height: whole.height / 2))!
        var dots = [UInt8](repeating: 0, count: side * side * 4)
        CGContext(data: &dots, width: side, height: side, bitsPerComponent: 8, bytesPerRow: side * 4, space: CGColorSpaceCreateDeviceRGB(),
                  bitmapInfo: CGImageAlphaInfo.premultipliedLast.rawValue)!.draw(middle, in: CGRect(x: 0, y: 0, width: side, height: side))
        var colours = Set<Int>(), dark = 0
        for i in stride(from: 0, to: dots.count, by: 4) {
            let (r, g, b) = (Int(dots[i]), Int(dots[i + 1]), Int(dots[i + 2]))
            colours.insert(r / 16 * 256 + g / 16 * 16 + b / 16)
            if r + g + b < 24 { dark += 1 }
        }
        keep(picture, what)
        check(what, colours.count > 60 && dark * 5 < side * side, "\(colours.count) colours, \(dark * 100 / side / side)% black")
    }

    /// Pictures stay in the result only when the test fails.
    private func keep(_ picture: XCUIScreenshot, _ name: String) {
        let note = XCTAttachment(screenshot: picture)
        note.name = name
        add(note)
    }

    /// On a simulated phone every app's files lie next to each other on the Mac, so the test can reach those of the game.
    private func folder() throws -> URL {
        let all = URL(fileURLWithPath: NSHomeDirectory()).deletingLastPathComponent()
        let found = try FileManager.default.contentsOfDirectory(at: all, includingPropertiesForKeys: nil).first {
            NSDictionary(contentsOf: $0.appendingPathComponent(".com.apple.mobile_container_manager.metadata.plist"))?["MCMMetadataIdentifier"] as? String == id
        }
        return try XCTUnwrap(found, "The app's files are out of reach. This test needs a simulated phone.")
    }
}

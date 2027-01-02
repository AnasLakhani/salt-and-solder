import CryptoKit
import Foundation
#if canImport(UIKit)
import UIKit
#endif

// A small interface so the conflict and opt-in rules can be tested without an iCloud account.
protocol ShopCloudStore {
    func synchronize() -> Bool
    func object(forKey key: String) -> Any?
    func set(_ value: String?, forKey key: String)
}
extension NSUbiquitousKeyValueStore: ShopCloudStore {}

/// iCloud has one optional snapshot. It never loads a shop into play by itself.
/// The local permission is tied to both the account and the exact snapshot we wrote.
final class CloudBackup {
    private let key = "shop.v1", permission = "autoBackup"
    private let local: UserDefaults
    private let account: () -> Data?
    private lazy var store: ShopCloudStore = NSUbiquitousKeyValueStore.default
    private var ready = false, message = ""
    private var presented: Data?
    private var observers: [NSObjectProtocol] = []
    private let changed = "The iCloud backup changed. Check it before turning backups on again."
    private let unavailable = "Check that you’re signed in to iCloud and iCloud Drive is on."
    private struct Problem: LocalizedError {
        let errorDescription: String?
        init(_ text: String) { errorDescription = text }
    }
    private struct Header: Decodable {
        let v: Int
        let at: Int64
        let sim: Shop
        struct Shop: Decodable { let v: Int, money: Int64, served: Int64 }
    }

    init(local: UserDefaults = .standard, store: ShopCloudStore? = nil, account: @escaping () -> Data? = {
        guard let token = FileManager.default.ubiquityIdentityToken else { return nil }
        return try? NSKeyedArchiver.archivedData(withRootObject: token, requiringSecureCoding: false)
    }) {
        self.local = local
        self.account = account
        if let store { self.store = store }
        observe(.NSUbiquityIdentityDidChange) { cloud, _ in cloud.accountChanged() }
        observe(NSUbiquitousKeyValueStore.didChangeExternallyNotification) { cloud, note in
            switch note.userInfo?[NSUbiquitousKeyValueStoreChangeReasonKey] as? Int {
            case NSUbiquitousKeyValueStoreAccountChange: cloud.accountChanged()
            case NSUbiquitousKeyValueStoreQuotaViolationChange:
                cloud.stop("iCloud storage is full. Your shop is still saved on this device.")
            default:
                // Never count an unsolicited iCloud update as a snapshot the player has seen.
                if cloud.ready && cloud.enabled {
                    do { _ = try cloud.current() }
                    catch { cloud.stop(error.localizedDescription) }
                }
            }
        }
        #if canImport(UIKit)
        observe(UIApplication.didEnterBackgroundNotification) { cloud, _ in
            if cloud.enabled, let text = cloud.local.string(forKey: "save") { cloud.update(text, force: true) }
        }
        observe(UIApplication.willEnterForegroundNotification) { cloud, _ in cloud.ready = false }
        #endif
    }

    private func observe(_ name: Notification.Name, _ action: @escaping (CloudBackup, Notification) -> Void) {
        observers.append(NotificationCenter.default.addObserver(forName: name, object: nil, queue: .main) {
            [weak self] note in if let self { action(self, note) }
        })
    }

    deinit { for token in observers { NotificationCenter.default.removeObserver(token) } }

    private var enabled: Bool { local.data(forKey: permission) != nil }

    private func stop(_ reason: String = "") {
        local.removeObject(forKey: permission)
        message = reason
    }

    private func accountChanged() {
        ready = false
        presented = nil
        stop("iCloud account changed. Automatic backup is off.")
    }

    private func timestamp(_ text: String) throws -> Int64 {
        guard text.utf8.count <= 128 * 1024,
              let header = try? JSONDecoder().decode(Header.self, from: Data(text.utf8)),
              header.v == 1, header.sim.v == 1, header.at > 0, header.at < 8_640_000_000_000_000,
              header.sim.money >= 0, header.sim.served >= 0 else {
            throw Problem("Couldn’t read this backup. Your shop is still saved on this device.")
        }
        return header.at
    }

    // Keep this comparison on the device. Only the game save goes to iCloud.
    private func revision(_ account: Data, _ shop: String?) -> Data {
        Data(SHA256.hash(data: account + Data((shop ?? "").utf8)))
    }

    private func current() throws -> (account: Data, text: String?, at: Int64?, revision: Data) {
        guard let id = account(), ready || store.synchronize() else { throw Problem(unavailable) }
        ready = true
        let value = store.object(forKey: key)
        guard value == nil || value is String else { throw Problem("Couldn’t read the iCloud backup.") }
        let text = value as? String, stamp = try text.map(timestamp)
        let tag = revision(id, text)
        if let known = local.data(forKey: permission), known != tag { stop(changed) }
        return (id, text, stamp, tag)
    }

    func status() -> [String: Any] {
        do {
            let copy = try current()
            presented = copy.revision
            return ["available": true, "enabled": enabled, "at": (copy.at as Any?) ?? NSNull(), "message": message]
        } catch {
            presented = nil
            stop(error.localizedDescription)
            return ["available": false, "enabled": false, "at": NSNull(), "message": message]
        }
    }

    func read() throws -> String {
        guard let text = try current().text else { throw Problem("No iCloud backup found yet.") }
        return text
    }

    func setAuto(_ on: Bool, expected: Int64?) throws -> [String: Any] {
        if !on { stop(); return status() }
        let copy = try current()
        guard copy.at == expected, copy.revision == presented else { throw Problem(changed) }
        guard let text = local.string(forKey: "save") else { throw Problem("Save your shop first.") }
        _ = try timestamp(text)
        try write(text, account: copy.account)
        return status()
    }

    func saved(_ text: String) {
        if text.isEmpty { stop(); return } // Start over or restore preserves the last cloud copy.
        if enabled { update(text, force: false) }
    }

    private func update(_ text: String, force: Bool) {
        do {
            let copy = try current()
            guard enabled, let previous = copy.at else { return }
            let at = try timestamp(text)
            guard at > previous, force || at - previous >= 60_000 else { return }
            try write(text, account: copy.account)
        } catch { stop(error.localizedDescription) }
    }

    private func write(_ text: String, account id: Data) throws {
        // iOS handles delivery, including after an offline session. This only confirms local staging.
        store.set(text, forKey: key)
        guard store.object(forKey: key) as? String == text else { throw Problem("Couldn’t save to iCloud.") }
        local.set(revision(id, text), forKey: permission)
        message = ""
    }
}

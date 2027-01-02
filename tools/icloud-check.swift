// On macOS: swiftc ios/SaltAndSolder/CloudBackup.swift tools/icloud-check.swift -o dev/icloud-check && dev/icloud-check
// No real game saves or iCloud connections. Simulate two shops with access to the same store.
import Foundation

private final class TestStore: ShopCloudStore {
    var value: String?
    var available = true
    func synchronize() -> Bool { available }
    func object(forKey key: String) -> Any? { value }
    func set(_ value: String?, forKey key: String) { self.value = value }
}

@main private enum CloudCheck {
    static func main() throws {
        let name = "shop-test-" + UUID().uuidString
        let local = UserDefaults(suiteName: name)!
        defer { local.removePersistentDomain(forName: name) }
        var account: Data? = Data([1])
        let store = TestStore()
        func boot() -> CloudBackup { CloudBackup(local: local, store: store, account: { account }) }
        func shop(_ at: Int, coins: Int = 20) -> String {
            #"{"v":1,"at":\#(at),"sim":{"v":1,"money":\#(coins),"served":3}}"#
        }
        let app = boot()
        let first = shop(1000)
        local.set(first, forKey: "save")
        app.saved(first)
        precondition(store.value == nil)
        let off = app.status()
        precondition(off["enabled"] as? Bool == false && off["at"] is NSNull)
        let on = try app.setAuto(true, expected: nil)
        precondition(on["enabled"] as? Bool == true && store.value == first)
        app.saved(shop(3000))
        precondition(store.value == first)
        let restarted = boot()
        restarted.saved(shop(61000))
        precondition(store.value == shop(61000))
        restarted.saved(shop(2000))
        precondition(store.value == shop(61000))
        let otherShop = shop(61000, coins: 90)
        store.value = otherShop // A different device can even send the same timestamp.
        restarted.saved(shop(130000))
        precondition(store.value == otherShop && restarted.status()["enabled"] as? Bool == false)
        let fromCloud = try restarted.read()
        precondition(fromCloud == otherShop && local.string(forKey: "save") == first)
        store.value = shop(90000)
        let stale = try? restarted.setAuto(true, expected: 61000)
        precondition(stale == nil && store.value == shop(90000))
        _ = restarted.status()
        _ = try restarted.setAuto(true, expected: 90000)
        restarted.saved("") // Start over or restore
        restarted.saved(shop(170000))
        precondition(store.value == first && restarted.status()["enabled"] as? Bool == false)
        _ = try restarted.setAuto(true, expected: 1000)
        account = Data([2])
        restarted.saved(shop(190000))
        precondition(store.value == first && restarted.status()["enabled"] as? Bool == false)
        account = nil
        precondition(restarted.status()["available"] as? Bool == false)
        account = Data([1])
        store.available = false
        precondition(boot().status()["available"] as? Bool == false)
        store.available = true
        store.value = "damaged"
        precondition(boot().status()["available"] as? Bool == false)
        precondition(local.string(forKey: "save") == first)
        print("PASS iCloud opt-in, timing, restart, conflicts, restore, reset, account changes and missing or damaged storage")
    }
}

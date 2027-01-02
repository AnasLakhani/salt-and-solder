import SwiftUI

/// Salt & Solder for iPhone and iPad: the game's own files, shown full screen in the system's web view.
/// The game works offline. Players can opt into iCloud backups.
@main
struct SaltAndSolderApp: App {
    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .background(Color("Launch").ignoresSafeArea())
                .statusBarHidden()
                .persistentSystemOverlays(.hidden)
                .defersSystemGestures(on: .all) // a drag that starts at the edge walks Pim, a second one is for the phone
        }
    }
}

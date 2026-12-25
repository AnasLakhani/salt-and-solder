import SwiftUI

/// Salt & Solder for iPhone and iPad: the game's own files, shown full screen in the system's web view.
/// Nothing here goes online.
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

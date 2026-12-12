import SwiftUI

@main
struct EnglishShelfApp: App {
    @StateObject private var library = Library()
    var body: some Scene {
        WindowGroup { ShelfView().environmentObject(library) }
    }
}

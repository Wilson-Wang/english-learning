import SwiftUI
import PDFKit
import AVFoundation

// 准备和取消可能发生在不同线程，翻页后不能再启动旧页面的音频。
private final class AudioPreparation: @unchecked Sendable {
    private let lock = NSLock()
    private var cancelled = false
    private var player: AVAudioPlayer?

    func start(_ player: AVAudioPlayer) throws -> Bool {
        lock.lock()
        defer { lock.unlock() }
        guard !cancelled else { return false }
        guard player.play() else { throw BookPackageError(message: "音频无法播放。") }
        self.player = player
        return true
    }

    func cancel() {
        lock.lock()
        defer { lock.unlock() }
        cancelled = true
        player?.stop()
        player = nil
    }
}

private struct PreparedPlayer: @unchecked Sendable {
    let player: AVAudioPlayer
}

@MainActor
final class PageAudio: NSObject, ObservableObject, AVAudioPlayerDelegate {
    @Published var playing = false
    @Published var paused = false
    @Published var preparing = false
    @Published var error: String?
    private var player: AVAudioPlayer?
    private var preparation: Task<Void, Never>?
    private var pendingAudio: AudioPreparation?
    private var requestID = UUID()
    private var interruptionObserver: NSObjectProtocol?

    override init() {
        super.init()
        interruptionObserver = NotificationCenter.default.addObserver(
            forName: AVAudioSession.interruptionNotification, object: AVAudioSession.sharedInstance(), queue: .main
        ) { [weak self] notification in
            guard let value = notification.userInfo?[AVAudioSessionInterruptionTypeKey] as? UInt,
                  AVAudioSession.InterruptionType(rawValue: value) == .began else { return }
            Task { @MainActor [weak self] in self?.stop() }
        }
    }

    deinit {
        if let interruptionObserver { NotificationCenter.default.removeObserver(interruptionObserver) }
    }

    func toggle(_ url: URL) {
        if let player {
            if player.isPlaying { player.pause(); playing = false; paused = true }
            else if player.play() { playing = true; paused = false }
            else { error = "音频无法播放。" }
            return
        }
        guard !preparing else { return }
        let id = UUID()
        requestID = id
        let request = AudioPreparation()
        pendingAudio = request
        preparing = true
        preparation = Task {
            do {
                let preparedPlayer = try await Task.detached(priority: .userInitiated) {
                    let session = AVAudioSession.sharedInstance()
                    try session.setCategory(.playback, mode: .default)
                    try session.setActive(true)
                    let player = try AVAudioPlayer(contentsOf: url)
                    guard try request.start(player) else { throw CancellationError() }
                    return PreparedPlayer(player: player)
                }.value
                guard !Task.isCancelled, requestID == id else { request.cancel(); return }
                let newPlayer = preparedPlayer.player
                newPlayer.delegate = self
                player = newPlayer
                playing = true
                paused = false
                preparing = false
            } catch {
                guard !Task.isCancelled, requestID == id else { return }
                preparing = false
                self.error = "音频无法播放：\(error.localizedDescription)"
            }
        }
    }

    func stop() {
        preparation?.cancel()
        preparation = nil
        pendingAudio?.cancel()
        pendingAudio = nil
        requestID = UUID()
        preparing = false
        player?.stop()
        player = nil
        playing = false
        paused = false
    }

    nonisolated func audioPlayerDidFinishPlaying(_ player: AVAudioPlayer, successfully flag: Bool) {
        Task { @MainActor in
            if self.player === player { self.stop() }
        }
    }
}

struct ReaderView: View {
    @EnvironmentObject private var library: Library
    let series: Series
    let episode: Episode
    @StateObject private var audio = PageAudio()
    @State private var currentPage = 1
    @State private var pageCount = 0
    @State private var document: PDFDocument?

    private var audioURL: URL? {
        guard let path = episode.pageAudio[String(currentPage)] else { return nil }
        return library.directory(for: series.id).appendingPathComponent(path)
    }

    var body: some View {
        Group {
            if let document {
                PDFReader(document: document, page: $currentPage)
                    .ignoresSafeArea(edges: .bottom)
            } else { ProgressView() }
        }
        .navigationTitle(episode.title)
        .navigationBarTitleDisplayMode(.inline)
        .toolbar {
            ToolbarItemGroup(placement: .topBarTrailing) {
                Text("第 \(currentPage) / \(pageCount) 页").monospacedDigit().foregroundStyle(.secondary)
                Button {
                    if let url = audioURL { audio.toggle(url) }
                } label: {
                    Image(systemName: audio.playing ? "pause.fill" : audio.paused ? "play.fill" : "music.note")
                        .frame(minWidth: 44, minHeight: 44)
                }
                .disabled(audioURL == nil || audio.preparing)
                .accessibilityLabel(audioURL == nil ? "本页无音频" : audio.playing ? "暂停" : audio.paused ? "继续播放" : "播放本页音频")
            }
        }
        .onAppear {
            guard document == nil else { return }
            let pdf = PDFDocument(url: library.directory(for: series.id).appendingPathComponent(episode.pdf))
            document = pdf
            pageCount = pdf?.pageCount ?? 0
            currentPage = min(max(1, library.page(for: series, episode: episode) ?? 1), max(1, pageCount))
            library.savePage(currentPage, series: series, episode: episode)
        }
        .onChange(of: currentPage) { _, page in
            audio.stop()
            library.savePage(page, series: series, episode: episode)
        }
        .onDisappear { audio.stop() }
        .alert("播放失败", isPresented: Binding(get: { audio.error != nil }, set: { if !$0 { audio.error = nil } })) {
            Button("好") { audio.error = nil }
        } message: { Text(audio.error ?? "") }
    }
}

struct PDFReader: UIViewRepresentable {
    let document: PDFDocument
    @Binding var page: Int

    func makeCoordinator() -> Coordinator { Coordinator(self) }
    func makeUIView(context: Context) -> PDFView {
        let view = PDFView()
        view.autoScales = true
        view.displayMode = .singlePage
        view.displayDirection = .horizontal
        view.usePageViewController(true, withViewOptions: nil)
        view.document = document
        if let target = document.page(at: max(0, page - 1)) { view.go(to: target) }
        context.coordinator.observer = NotificationCenter.default.addObserver(forName: .PDFViewPageChanged, object: view, queue: .main) { [weak view, weak coordinator = context.coordinator] _ in
            guard let view, let current = view.currentPage, let doc = view.document else { return }
            let page = doc.index(for: current) + 1
            Task { @MainActor in coordinator?.parent.page = page }
        }
        return view
    }
    func updateUIView(_ view: PDFView, context: Context) { context.coordinator.parent = self }
    static func dismantleUIView(_ view: PDFView, coordinator: Coordinator) {
        if let observer = coordinator.observer { NotificationCenter.default.removeObserver(observer) }
    }
    final class Coordinator {
        var parent: PDFReader
        var observer: NSObjectProtocol?
        init(_ parent: PDFReader) { self.parent = parent }
    }
}

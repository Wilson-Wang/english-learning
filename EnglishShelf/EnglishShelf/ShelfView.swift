import SwiftUI
import UniformTypeIdentifiers
import PDFKit

struct ShelfView: View {
    @EnvironmentObject private var library: Library
    @State private var importing = false
    @State private var busy = false
    @State private var prepared: PreparedPackage?
    @State private var deleting: Series?
    @State private var error: String?
    private let columns = [GridItem(.adaptive(minimum: 180, maximum: 235), spacing: 24)]

    var body: some View {
        NavigationStack {
            Group {
                if library.series.isEmpty {
                    ContentUnavailableView {
                        Label("还没有导入剧集", systemImage: "books.vertical")
                    } description: {
                        Text("选择一个教材 ZIP 包开始阅读")
                    } actions: {
                        Button("导入剧集") { importing = true }.buttonStyle(.borderedProminent)
                    }
                } else {
                    ScrollView {
                        LazyVGrid(columns: columns, alignment: .leading, spacing: 28) {
                            ForEach(library.series) { item in
                                NavigationLink(value: item) {
                                    VStack(alignment: .leading, spacing: 8) {
                                        CoverView(series: item, directory: library.directory(for: item.id))
                                            .aspectRatio(0.75, contentMode: .fit)
                                        Text(item.title).font(.headline).lineLimit(2)
                                        Text("\(item.episodes.count) 集").font(.subheadline).foregroundStyle(.secondary)
                                    }
                                }.buttonStyle(.plain)
                                .contextMenu { Button("删除剧集", role: .destructive) { deleting = item } }
                            }
                        }.padding(28)
                    }
                }
            }
            .navigationTitle("我的书架")
            .toolbar { Button { importing = true } label: { Label("导入剧集", systemImage: "plus") } }
            .navigationDestination(for: Series.self) { EpisodeListView(series: $0) }
            .overlay { if busy { ProgressView("正在导入…").padding(28).background(.regularMaterial, in: RoundedRectangle(cornerRadius: 18)) } }
            .disabled(busy)
            .fileImporter(isPresented: $importing, allowedContentTypes: [.zip]) { result in
                switch result {
                case .success(let url): importPackage(url)
                case .failure(let failure): error = failure.localizedDescription
                }
            }
            .alert("替换已有剧集？", isPresented: Binding(get: { prepared != nil }, set: { if !$0 { discardPrepared() } })) {
                Button("取消", role: .cancel) { discardPrepared() }
                Button("替换") { if let item = prepared { install(item) }; prepared = nil }
            } message: { Text("将替换本机教材，并保留仍存在的集的阅读进度。") }
            .alert("删除剧集？", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } })) {
                Button("取消", role: .cancel) { deleting = nil }
                Button("删除", role: .destructive) {
                    if let item = deleting { do { try library.remove(item) } catch { self.error = error.localizedDescription } }
                    deleting = nil
                }
            } message: { Text("教材和阅读进度将从这台 iPad 删除。") }
            .alert("操作未完成", isPresented: Binding(get: { error != nil || library.loadError != nil }, set: { if !$0 { error = nil; library.loadError = nil } })) {
                Button("好") { error = nil; library.loadError = nil }
            } message: { Text(error ?? library.loadError ?? "") }
        }
    }

    private func importPackage(_ url: URL) {
        busy = true
        Task {
            do {
                let package = try await Task.detached(priority: .userInitiated) {
                    let accessed = url.startAccessingSecurityScopedResource()
                    defer { if accessed { url.stopAccessingSecurityScopedResource() } }
                    return try PackageImporter.prepare(from: url)
                }.value
                busy = false
                if library.series.contains(where: { $0.id == package.series.id }) { prepared = package }
                else { install(package) }
            } catch { busy = false; self.error = error.localizedDescription }
        }
    }

    private func install(_ package: PreparedPackage) {
        do { try library.install(package) }
        catch { try? FileManager.default.removeItem(at: package.directory); self.error = error.localizedDescription }
    }

    private func discardPrepared() {
        if let package = prepared { try? FileManager.default.removeItem(at: package.directory) }
        prepared = nil
    }
}

struct CoverView: View {
    let series: Series
    let directory: URL
    var body: some View {
        ZStack {
            RoundedRectangle(cornerRadius: 14).fill(Color(red: 0.20, green: 0.31, blue: 0.29))
            if let cover = series.cover, let image = UIImage(contentsOfFile: directory.appendingPathComponent(cover).path) {
                Image(uiImage: image).resizable().scaledToFill().clipped()
            } else {
                VStack(spacing: 12) {
                    Image(systemName: "book.closed.fill").font(.largeTitle)
                    Text(series.title).font(.title3.bold()).multilineTextAlignment(.center)
                }.foregroundStyle(.white).padding()
            }
        }.clipShape(RoundedRectangle(cornerRadius: 14))
    }
}

struct EpisodeListView: View {
    @EnvironmentObject private var library: Library
    let series: Series
    var body: some View {
        List {
            HStack(spacing: 24) {
                CoverView(series: series, directory: library.directory(for: series.id)).frame(width: 105, height: 140)
                VStack(alignment: .leading, spacing: 8) {
                    Text(series.title).font(.title.bold())
                    Text("\(series.episodes.count) 集").foregroundStyle(.secondary)
                }
            }.padding(.vertical, 12)
            ForEach(Array(series.episodes.enumerated()), id: \.element.id) { index, episode in
                NavigationLink {
                    ReaderView(series: series, episode: episode)
                } label: {
                    HStack {
                        VStack(alignment: .leading, spacing: 5) {
                            Text("第 \(index + 1) 集").font(.caption).foregroundStyle(.secondary)
                            Text(episode.title).font(.headline)
                        }
                        Spacer()
                        if let page = library.page(for: series, episode: episode),
                           let doc = PDFDocument(url: library.directory(for: series.id).appendingPathComponent(episode.pdf)) {
                            Text("第 \(page) / \(doc.pageCount) 页").foregroundStyle(.secondary)
                        } else { Text("尚未阅读").foregroundStyle(.secondary) }
                    }.padding(.vertical, 5)
                }
            }
        }.navigationTitle(series.title).navigationBarTitleDisplayMode(.inline)
    }
}

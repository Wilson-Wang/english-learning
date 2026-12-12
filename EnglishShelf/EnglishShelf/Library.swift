import Foundation
import Combine
import CryptoKit
import PDFKit
import AVFoundation
import UIKit
import ZIPFoundation

struct Episode: Codable, Identifiable, Hashable {
    let id: String
    let title: String
    let pdf: String
    let pageAudio: [String: String]
}

struct Series: Codable, Identifiable, Hashable {
    let formatVersion: Int
    let seriesId: String
    let title: String
    let cover: String?
    let episodes: [Episode]
    var id: String { seriesId }
}

struct BookPackageError: LocalizedError {
    let message: String
    var errorDescription: String? { message }
}

struct PreparedPackage {
    let series: Series
    let directory: URL
}

@MainActor
final class Library: ObservableObject {
    @Published var series: [Series] = []
    let root: URL
    private let fm = FileManager.default
    private let defaults = UserDefaults.standard

    init() {
        root = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0]
            .appendingPathComponent("Library", isDirectory: true)
        do {
            try fm.createDirectory(at: root, withIntermediateDirectories: true)
            try recoverInterruptedUpdates()
            try migrateDirectories()
            migrateProgress()
            try reload()
        } catch {
            loadError = "无法读取书架：\(error.localizedDescription)"
        }
    }
    @Published var loadError: String?

    // 小写十六进制在不区分大小写的文件系统中也能区分不同的 ID。
    func directory(for id: String) -> URL {
        let digest = SHA256.hash(data: Data(id.precomposedStringWithCanonicalMapping.utf8))
        return root.appendingPathComponent("v2-" + digest.map { String(format: "%02x", $0) }.joined(), isDirectory: true)
    }

    private func migrateDirectories() throws {
        let folders = try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
        var migrations: [(URL, URL)] = []
        var identifiers = Set<String>()
        for folder in folders where !folder.lastPathComponent.hasPrefix(".") {
            let item = try JSONDecoder().decode(Series.self, from: Data(contentsOf: folder.appendingPathComponent("manifest.json")))
            guard identifiers.insert(item.id).inserted else {
                throw BookPackageError(message: "发现 ID 等价的多个剧集：\(item.title)，请检查本地教材。")
            }
            let destination = directory(for: item.id)
            if folder.lastPathComponent == destination.lastPathComponent { continue }
            guard !fm.fileExists(atPath: destination.path) else {
                throw BookPackageError(message: "剧集目录冲突：\(item.title)，请检查本地教材。")
            }
            migrations.append((folder, destination))
        }
        for (folder, destination) in migrations {
            try fm.moveItem(at: folder, to: destination)
        }
    }

    func reload() throws {
        let folders = try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: [.isDirectoryKey])
        series = try folders.filter { !$0.lastPathComponent.hasPrefix(".") }.map { folder in
            try JSONDecoder().decode(Series.self, from: Data(contentsOf: folder.appendingPathComponent("manifest.json")))
        }.sorted { $0.title.localizedStandardCompare($1.title) == .orderedAscending }
    }

    private func progressKey(seriesID: String, episodeID: String) -> String {
        Data(seriesID.precomposedStringWithCanonicalMapping.utf8).base64EncodedString() + "." +
            Data(episodeID.precomposedStringWithCanonicalMapping.utf8).base64EncodedString()
    }

    private func migrateProgress() {
        let existing = defaults.dictionary(forKey: "readingProgress") ?? [:]
        var migrated = existing
        for (key, value) in existing {
            let parts = key.split(separator: ".", omittingEmptySubsequences: false)
            guard parts.count == 2, let seriesData = Data(base64Encoded: String(parts[0])),
                  let episodeData = Data(base64Encoded: String(parts[1])),
                  let seriesID = String(data: seriesData, encoding: .utf8),
                  let episodeID = String(data: episodeData, encoding: .utf8),
                  let page = value as? Int else { continue }
            let normalized = progressKey(seriesID: seriesID, episodeID: episodeID)
            if key == normalized { continue }
            // 旧版本可能为等价 ID 保存了两个进度，保留较靠后的页码。
            migrated[normalized] = max(page, migrated[normalized] as? Int ?? page)
            migrated.removeValue(forKey: key)
        }
        defaults.set(migrated, forKey: "readingProgress")
    }

    func page(for series: Series, episode: Episode) -> Int? {
        defaults.dictionary(forKey: "readingProgress")?[progressKey(seriesID: series.id, episodeID: episode.id)] as? Int
    }

    func savePage(_ page: Int, series: Series, episode: Episode) {
        var progress = defaults.dictionary(forKey: "readingProgress") ?? [:]
        progress[progressKey(seriesID: series.id, episodeID: episode.id)] = page
        defaults.set(progress, forKey: "readingProgress")
    }

    func remove(_ item: Series) throws {
        try fm.removeItem(at: directory(for: item.id))
        var progress = defaults.dictionary(forKey: "readingProgress") ?? [:]
        for episode in item.episodes { progress.removeValue(forKey: progressKey(seriesID: item.id, episodeID: episode.id)) }
        defaults.set(progress, forKey: "readingProgress")
        try reload()
    }

    func install(_ package: PreparedPackage) throws {
        let destination = directory(for: package.series.id)
        let backup = root.appendingPathComponent(".backup-" + destination.lastPathComponent)
        if fm.fileExists(atPath: destination.path) {
            try fm.moveItem(at: destination, to: backup)
        }
        do {
            try fm.moveItem(at: package.directory, to: destination)
        } catch {
            if fm.fileExists(atPath: backup.path) { try fm.moveItem(at: backup, to: destination) }
            throw error
        }
        if fm.fileExists(atPath: backup.path) { try fm.removeItem(at: backup) }
        try reload()
        // 更新后夹紧已有进度，并清理已删除集的进度。
        var progress = defaults.dictionary(forKey: "readingProgress") ?? [:]
        let prefix = Data(package.series.id.precomposedStringWithCanonicalMapping.utf8).base64EncodedString() + "."
        let episodes = Dictionary(uniqueKeysWithValues: package.series.episodes.map { (progressKey(seriesID: package.series.id, episodeID: $0.id), $0) })
        for key in Array(progress.keys) where key.hasPrefix(prefix) {
            guard let episode = episodes[key], let old = progress[key] as? Int else {
                progress.removeValue(forKey: key)
                continue
            }
            let doc = PDFDocument(url: destination.appendingPathComponent(episode.pdf))!
            progress[key] = min(max(1, old), doc.pageCount)
        }
        defaults.set(progress, forKey: "readingProgress")
    }

    private func recoverInterruptedUpdates() throws {
        let files = try fm.contentsOfDirectory(at: root, includingPropertiesForKeys: nil)
        for backup in files where backup.lastPathComponent.hasPrefix(".backup-") {
            let name = String(backup.lastPathComponent.dropFirst(".backup-".count))
            let destination = root.appendingPathComponent(name)
            if fm.fileExists(atPath: destination.path) { try fm.removeItem(at: backup) }
            else { try fm.moveItem(at: backup, to: destination) }
        }
    }
}

enum PackageImporter {
    static func prepare(from archiveURL: URL) throws -> PreparedPackage {
        let fm = FileManager.default
        let temp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        try fm.createDirectory(at: temp, withIntermediateDirectories: true)
        do {
            let archive = try Archive(url: archiveURL, accessMode: .read)
            for entry in archive {
                let components = entry.path.split(separator: "/", omittingEmptySubsequences: false)
                guard !entry.path.hasPrefix("/"), !entry.path.contains("\\"),
                      !components.contains(".."), !components.contains("."), entry.type != .symlink else {
                    throw BookPackageError(message: "ZIP 包含无效路径：\(entry.path)")
                }
            }
            try fm.unzipItem(at: archiveURL, to: temp)
            let manifestURL = temp.appendingPathComponent("manifest.json")
            guard fm.fileExists(atPath: manifestURL.path) else { throw BookPackageError(message: "ZIP 根目录缺少 manifest.json。") }
            let series: Series
            do { series = try JSONDecoder().decode(Series.self, from: Data(contentsOf: manifestURL)) }
            catch { throw BookPackageError(message: "manifest.json 格式不正确：\(error.localizedDescription)") }
            try validate(series, in: temp)
            return PreparedPackage(series: series, directory: temp)
        } catch {
            try? fm.removeItem(at: temp)
            throw error
        }
    }

    static func validate(_ series: Series, in directory: URL) throws {
        guard series.formatVersion == 1 else { throw BookPackageError(message: "不支持教材包版本 \(series.formatVersion)。") }
        guard !series.id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              !series.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
              !series.episodes.isEmpty else { throw BookPackageError(message: "剧集 ID、名称和分集不能为空。") }
        var ids = Set<String>()
        if let cover = series.cover {
            let url = try resource(cover, in: directory)
            guard ["jpg", "jpeg", "png"].contains(url.pathExtension.lowercased()), UIImage(contentsOfFile: url.path) != nil else {
                throw BookPackageError(message: "封面无法读取，请使用 JPG 或 PNG。")
            }
        }
        for (index, episode) in series.episodes.enumerated() {
            guard !episode.id.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  !episode.title.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty,
                  ids.insert(episode.id).inserted else { throw BookPackageError(message: "第 \(index + 1) 集的 ID 或名称无效，或 ID 重复。") }
            let pdfURL = try resource(episode.pdf, in: directory)
            guard pdfURL.pathExtension.lowercased() == "pdf", let document = PDFDocument(url: pdfURL),
                  !document.isLocked, document.pageCount > 0 else { throw BookPackageError(message: "第 \(index + 1) 集的 PDF 无法打开。") }
            for (page, path) in episode.pageAudio {
                guard let number = Int(page), number > 0, String(number) == page, number <= document.pageCount else {
                    throw BookPackageError(message: "第 \(index + 1) 集的页码 \(page) 无效。")
                }
                let audioURL = try resource(path, in: directory)
                guard audioURL.pathExtension.lowercased() == "mp3", (try? AVAudioPlayer(contentsOf: audioURL)) != nil else {
                    throw BookPackageError(message: "第 \(index + 1) 集第 \(page) 页音频无法读取。")
                }
            }
        }
    }

    private static func resource(_ path: String, in root: URL) throws -> URL {
        let parts = path.split(separator: "/", omittingEmptySubsequences: false)
        guard !path.isEmpty, !path.hasPrefix("/"), !path.contains("\\"),
              !parts.contains(".."), !parts.contains("."), !parts.contains("") else {
            throw BookPackageError(message: "无效的文件路径：\(path)")
        }
        var url = root
        for part in parts {
            let names = try FileManager.default.contentsOfDirectory(atPath: url.path)
            guard names.contains(String(part)) else { throw BookPackageError(message: "教材包缺少文件：\(path)") }
            url.appendPathComponent(String(part))
        }
        return url
    }
}

import Foundation
import PDFKit
import Vision
import CoreGraphics

let document = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1]))!
let indexes = CommandLine.arguments.dropFirst(2).map { Int($0)! - 1 }
var result = [String: [[String: Any]]]()
for index in indexes {
    let ref = document.page(at: index)!.pageRef!
    let box = ref.getBoxRect(.mediaBox)
    let scale: CGFloat = 4
    let width = Int(box.width * scale), height = Int(box.height * scale)
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.scaleBy(x: scale, y: scale)
    context.concatenate(ref.getDrawingTransform(.mediaBox, rect: CGRect(x: 0, y: 0, width: box.width, height: box.height), rotate: 0, preserveAspectRatio: true))
    context.drawPDFPage(ref)
    let image = context.makeImage()!
    var lines = [[String: Any]]()
    for (top, fraction) in [(0.0, 0.25), (0.55, 0.45)] {
        let region = image.cropping(to: CGRect(x: 0, y: Double(height) * top, width: Double(width), height: Double(height) * fraction))!
        let request = VNRecognizeTextRequest()
        request.recognitionLevel = .accurate
        request.recognitionLanguages = ["en-US"]
        request.usesLanguageCorrection = true
        request.minimumTextHeight = 0.02
        try VNImageRequestHandler(cgImage: region).perform([request])
        for observation in request.results ?? [] {
            guard let candidate = observation.topCandidates(1).first else { continue }
            let b = observation.boundingBox
            lines.append(["text": candidate.string, "x": b.minX, "y": 1 - top - fraction + b.midY * fraction, "h": b.height * fraction, "confidence": candidate.confidence])
        }
    }
    result[String(index + 1)] = lines.sorted { ($0["y"] as! NSNumber).doubleValue > ($1["y"] as! NSNumber).doubleValue }
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject: result))

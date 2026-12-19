import Foundation
import PDFKit
import Vision
import CoreGraphics

let url = URL(fileURLWithPath: CommandLine.arguments[1])
let document = PDFDocument(url: url)!
var result = [[[String: Any]]]()
for index in 0..<document.pageCount {
    let page = document.page(at: index)!
    let ref = page.pageRef!
    let box = ref.getBoxRect(.mediaBox)
    let scale: CGFloat = ProcessInfo.processInfo.environment["OX_CROP"] == "1" ? 4.0 : 2.5
    let width = Int(box.width * scale), height = Int(box.height * scale)
    let context = CGContext(data: nil, width: width, height: height, bitsPerComponent: 8, bytesPerRow: width, space: CGColorSpaceCreateDeviceGray(), bitmapInfo: CGImageAlphaInfo.none.rawValue)!
    context.setFillColor(gray: 1, alpha: 1)
    context.fill(CGRect(x: 0, y: 0, width: width, height: height))
    context.scaleBy(x: scale, y: scale)
    context.concatenate(ref.getDrawingTransform(.mediaBox, rect: CGRect(x: 0, y: 0, width: box.width, height: box.height), rotate: 0, preserveAspectRatio: true))
    context.drawPDFPage(ref)
    let fullImage = context.makeImage()!
    let crop = ProcessInfo.processInfo.environment["OX_CROP"] == "1"
    let image = crop ? fullImage.cropping(to: CGRect(x: 0, y: height / 2, width: width, height: height / 2))! : fullImage
    let request = VNRecognizeTextRequest()
    request.recognitionLevel = ProcessInfo.processInfo.environment["OX_FAST"] == "1" ? .fast : .accurate
    request.recognitionLanguages = ["en-US"]
    request.usesLanguageCorrection = true
    request.minimumTextHeight = 0.012
    try VNImageRequestHandler(cgImage: image).perform([request])
    let lines: [[String: Any]] = (request.results ?? []).compactMap { observation in
        guard let candidate = observation.topCandidates(1).first else { return nil }
        let b = observation.boundingBox
        return ["text": candidate.string, "x": b.minX, "y": crop ? b.midY / 2 : b.midY, "h": crop ? b.height / 2 : b.height, "confidence": candidate.confidence]
    }.sorted { ($0["y"] as! CGFloat) > ($1["y"] as! CGFloat) }
    result.append(lines)
}
let data = try JSONSerialization.data(withJSONObject: result)
FileHandle.standardOutput.write(data)

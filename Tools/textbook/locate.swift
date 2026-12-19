import Foundation
import PDFKit
import Vision

let document = PDFDocument(url: URL(fileURLWithPath:CommandLine.arguments[1]))!
let regex = try NSRegularExpression(pattern:"[A-Za-z0-9]+(?:['’][A-Za-z0-9]+)*")
var result = [[ [String:Any] ]]()
for n in 0..<document.pageCount {
 try autoreleasepool {
  let page=document.page(at:n)!
  let bounds=page.bounds(for:.cropBox)
  let rotated=page.rotation % 180 != 0
  let width=rotated ? bounds.height : bounds.width
  let height=rotated ? bounds.width : bounds.height
  let target=CGRect(x:0,y:0,width:width,height:height)
  let transform=page.pageRef!.getDrawingTransform(.cropBox, rect:target,rotate:0,preserveAspectRatio:true)
  var words=[[String:Any]]()
  func append(_ word:String,_ rect:CGRect){
    let r=rect.intersection(target)
    if r.isEmpty {return}
    words.append(["text":word,"rect":[r.minX/width,1-r.maxY/height,r.width/width,r.height/height]])
  }
  if let text=page.string, !CommandLine.arguments.contains("--ocr") {
   for match in regex.matches(in:text,range:NSRange(text.startIndex...,in:text)){
    if let selection=page.selection(for:match.range){
      append((text as NSString).substring(with:match.range),selection.bounds(for:page).applying(transform))
    }
   }
  }
  if words.count<3 || CommandLine.arguments.contains("--ocr") {
    let scale=2200/max(width,height)
    let ctx=CGContext(data:nil,width:Int(width*scale),height:Int(height*scale),bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
    ctx.scaleBy(x:scale,y:scale)
    ctx.setFillColor(gray:1,alpha:1); ctx.fill(target)
    ctx.concatenate(transform); ctx.drawPDFPage(page.pageRef!)
    let req=VNRecognizeTextRequest()
    req.recognitionLanguages=["en-US"];req.recognitionLevel = .accurate
    try VNImageRequestHandler(cgImage:ctx.makeImage()!).perform([req])
    if !(req.results ?? []).isEmpty {words.removeAll()}
    for obs in req.results ?? [] {
     guard let line=obs.topCandidates(1).first else {continue}
     let text=line.string
     for match in regex.matches(in:text,range:NSRange(text.startIndex...,in:text)){
      let range=Range(match.range,in:text)!
      if let b=try line.boundingBox(for:range)?.boundingBox {
       append(String(text[range]),CGRect(x:b.minX*width,y:b.minY*height,width:b.width*width,height:b.height*height))
      }
     }
    }
  }
  result.append(words)
 }
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject:result))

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
      let box=selection.bounds(for:page).applying(transform)
      if box.minX < 0 || box.maxX > width || box.width > width*0.45 {
        var txt=""
        var r=CGRect.null
        for i in match.range.location..<NSMaxRange(match.range) {
          guard let sel=page.selection(for:NSRange(location:i,length:1)) else {continue}; let c=sel.bounds(for:page).applying(transform)
          if target.contains(CGPoint(x:c.midX,y:c.midY)) {
           txt += (text as NSString).substring(with:NSRange(location:i,length:1))
           r=r.union(c)
          }
        }
        if !txt.isEmpty {append(txt,r)}
      } else {append((text as NSString).substring(with:match.range),box)}
    }
   }
  }
  if n == 0 {
   let scale=1050/max(width,height)
   let ctx=CGContext(data:nil,width:Int(width*scale),height:Int(height*scale),bitsPerComponent:8,bytesPerRow:0,space:CGColorSpaceCreateDeviceRGB(),bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
   ctx.scaleBy(x:scale,y:scale);ctx.setFillColor(gray:1,alpha:1);ctx.fill(target)
   ctx.concatenate(transform);ctx.drawPDFPage(page.pageRef!)
   try NSBitmapImageRep(cgImage:ctx.makeImage()!).representation(using:.jpeg,properties:[.compressionFactor:0.9])!.write(to:URL(fileURLWithPath:CommandLine.arguments[2]))
  }
  words.append(["orientation":width>height ? "landscape":"portrait"])
  result.append(words)
 }
}
FileHandle.standardOutput.write(try JSONSerialization.data(withJSONObject:result))

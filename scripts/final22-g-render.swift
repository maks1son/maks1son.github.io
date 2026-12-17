// Read-only PDFKit pass; rendered pages and bounding/text statistics are local synthetic QA outputs only.
import Foundation
import AppKit
import PDFKit
let args=CommandLine.arguments
guard args.count==3,let doc=PDFDocument(url:URL(fileURLWithPath:args[1])) else { fatalError("input.pdf out-dir") }
let out=URL(fileURLWithPath:args[2]), fm=FileManager.default
try fm.createDirectory(at:out,withIntermediateDirectories:true)
var report:[[String:Any]]=[]
for i in 0..<doc.pageCount {
 guard let p=doc.page(at:i) else {fatalError("missing page")}
 let box=p.bounds(for:.cropBox);let text=p.string ?? ""
 let image=p.thumbnail(of:NSSize(width:790,height:1060),for:.cropBox)
 guard let tiff=image.tiffRepresentation,let rep=NSBitmapImageRep(data:tiff),let data=rep.representation(using:.jpeg,properties:[.compressionFactor:0.86]) else {fatalError("page render")}
 try data.write(to:out.appendingPathComponent(String(format:"p%03d.jpg",i+1)))
 try text.write(to:out.appendingPathComponent(String(format:"p%03d.txt",i+1)),atomically:true,encoding:.utf8)
 let outside=(0..<p.numberOfCharacters).filter{n in let b=p.characterBounds(at:n);return b.width>0 && b.height>0 && !box.insetBy(dx:-2,dy:-2).contains(b)}.count
 report.append(["page":i+1,"width_pt":box.width,"height_pt":box.height,"characters":text.count,"outside_crop_box":outside])
}
let data=try JSONSerialization.data(withJSONObject:report,options:[.prettyPrinted,.sortedKeys])
try data.write(to:out.appendingPathComponent("pages.json"))
print(doc.pageCount,"pages",out.lastPathComponent)

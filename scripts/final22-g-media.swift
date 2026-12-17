// On-device OCR, count markers only. No image, recognized text or identities leave this machine.
import Foundation
import Vision
import AppKit
let args=CommandLine.arguments,out=URL(fileURLWithPath:args[2]);var rows:[[String:Any]]=[]
let files=try FileManager.default.contentsOfDirectory(at: URL(fileURLWithPath:args[1]),includingPropertiesForKeys:nil)
for f in files.sorted(by:{$0.lastPathComponent<$1.lastPathComponent}){
 let req=VNRecognizeTextRequest();req.recognitionLevel = .accurate;req.recognitionLanguages=["ru-RU","en-US"];req.usesLanguageCorrection=false
 do{try VNImageRequestHandler(url:f).perform([req]);let s=(req.results ?? []).compactMap{$0.topCandidates(1).first?.string}.joined(separator:" ")
 let rules=["email":"[a-z0-9._%+-]+@[a-z0-9.-]+\\.[a-z]{2,}","phone":"(?:\\+?7|8)\\s*[(-]?\\d{3,4}[)-]?[ -]*\\d[\\d() -]{5,}","person":"паспорт|страховой номер","document":"свидетельств|выписк|диплом|аттестат","address":"ул[.]|квартира|кадастров","brand":"РусОценк"]
 var n:[String:Int]=[:];for (k,pattern) in rules{n[k]=(try! NSRegularExpression(pattern:pattern,options:[.caseInsensitive])).numberOfMatches(in:s,range:NSRange(s.startIndex...,in:s))}
 rows.append(["file":f.lastPathComponent,"detected_length":s.count,"classes":n])}catch{rows.append(["file":f.lastPathComponent,"ocr_error":true])}
}
try JSONSerialization.data(withJSONObject:rows,options:[.prettyPrinted,.sortedKeys]).write(to:out);

import Foundation
import Vision
import CoreImage
import ImageIO
import UniformTypeIdentifiers
let input = CommandLine.arguments[1]
let output = CommandLine.arguments[2]
try FileManager.default.createDirectory(atPath: output, withIntermediateDirectories: true)
let context = CIContext(options: [.useSoftwareRenderer: false])
let files = try FileManager.default.contentsOfDirectory(atPath: input).filter{$0.hasSuffix(".png")}.sorted()
let request = VNGeneratePersonSegmentationRequest()
request.qualityLevel = .accurate
request.outputPixelFormat = kCVPixelFormatType_OneComponent8
for (i, file) in files.enumerated() {
 try autoreleasepool {
  let url = URL(fileURLWithPath: input + "/" + file)
  let source = CGImageSourceCreateWithURL(url as CFURL, nil)!
  let cg = CGImageSourceCreateImageAtIndex(source, 0, nil)!
  let handler = VNImageRequestHandler(cgImage: cg, options: [:])
  try handler.perform([request])
  guard let buffer = request.results?.first?.pixelBuffer else { fatalError("No mask") }
  let mask = CIImage(cvPixelBuffer: buffer)
  let scaled = mask.transformed(by: CGAffineTransform(scaleX: CGFloat(cg.width)/mask.extent.width, y: CGFloat(cg.height)/mask.extent.height))
  let out = context.createCGImage(scaled, from: CGRect(x:0,y:0,width:cg.width,height:cg.height))!
  let dest = CGImageDestinationCreateWithURL(URL(fileURLWithPath: output + "/" + file) as CFURL, UTType.png.identifier as CFString, 1,nil)!
  CGImageDestinationAddImage(dest,out,nil)
  CGImageDestinationFinalize(dest)
 }
 if i % 15 == 0 { print("Masks \(i+1)/\(files.count)") }
}

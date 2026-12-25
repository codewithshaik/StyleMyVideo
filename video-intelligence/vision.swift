import Foundation
import Vision
import ImageIO
import CoreImage
import CoreVideo

let context = CIContext(options: [.useSoftwareRenderer: true])
func saveMask(_ pixel: CVPixelBuffer, to path: URL) throws {
    let ci = CIImage(cvPixelBuffer: pixel)
    guard let cg = context.createCGImage(ci, from: ci.extent),
          let out = CGImageDestinationCreateWithURL(path as CFURL, "public.png" as CFString, 1, nil)
          else { throw NSError(domain:"VisionMask",code:1) }
    CGImageDestinationAddImage(out,cg,nil)
    if !CGImageDestinationFinalize(out) { throw NSError(domain:"VisionMask",code:2) }
}
func run(_ source: URL, _ directory: URL) -> [String:Any] {
    var result: [String:Any] = ["source":source.lastPathComponent]
    let handler = VNImageRequestHandler(url: source, options: [:])
    let ocr = VNRecognizeTextRequest(); ocr.usesCPUOnly = true; ocr.recognitionLevel = .accurate; ocr.usesLanguageCorrection = true
    do {
        try handler.perform([ocr])
        result["ocr"] = (ocr.results ?? []).compactMap { line -> [String:Any]? in
            guard let candidate = line.topCandidates(1).first else { return nil }
            let b = line.boundingBox
            return ["text":candidate.string,"confidence":candidate.confidence,"bbox":[b.minX,1-b.maxY,b.width,b.height]]
        }
        result["ocr_status"] = "complete"
    } catch { result["ocr_status"] = "failed"; result["ocr_error"] = String(describing:error) }
    let person = VNGeneratePersonSegmentationRequest(); person.usesCPUOnly = true; person.qualityLevel = .balanced; person.outputPixelFormat = kCVPixelFormatType_OneComponent8
    do {
        try handler.perform([person])
        if let mask = person.results?.first {
            let dest = directory.appendingPathComponent("person-mask.png"); try saveMask(mask.pixelBuffer,to:dest)
            result["person_mask"] = dest.lastPathComponent; result["person_status"] = "complete"
        } else { result["person_status"] = "no_result" }
    } catch { result["person_status"] = "failed"; result["person_error"] = String(describing:error) }
    if #available(macOS 14.0, *) {
        let request = VNGenerateForegroundInstanceMaskRequest(); request.usesCPUOnly = true
        do {
            try handler.perform([request]); var masks = [[String:Any]]()
            if let observation = request.results?.first {
                for index in observation.allInstances {
                    let mask = try observation.generateScaledMaskForImage(forInstances: IndexSet(integer:index),from:handler)
                    let dest = directory.appendingPathComponent("instance-\(index).png"); try saveMask(mask,to:dest)
                    masks.append(["instance":index,"mask":dest.lastPathComponent])
                }
            }
            result["instances"] = masks; result["instance_status"] = "complete"
        } catch { result["instance_status"] = "failed"; result["instance_error"] = String(describing:error) }
    }
    return result
}
let args = Array(CommandLine.arguments.dropFirst())
if args.count != 2 { fputs("Usage: vision <frame.png> <output-directory>\n",stderr); exit(2) }
let directory = URL(fileURLWithPath:args[1]); try FileManager.default.createDirectory(at:directory,withIntermediateDirectories:true)
let result = run(URL(fileURLWithPath:args[0]),directory)
let bytes = try JSONSerialization.data(withJSONObject:result,options:[.prettyPrinted,.sortedKeys]); try bytes.write(to:directory.appendingPathComponent("vision.json")); print(String(decoding:bytes,as:UTF8.self))

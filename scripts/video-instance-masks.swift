import Foundation
import Vision
import CoreImage
import CoreGraphics
import ImageIO

// Local source pixels only. Each Vision instance is an unlabeled proposal.
struct Job: Decodable { let id: String; let path: String; let output: String }
struct Result: Encodable { let id: String; let masks: [String]; let error: String? }
let context = CIContext(options: [.useSoftwareRenderer: true])
let jobs = try JSONDecoder().decode([Job].self, from: Data(contentsOf: URL(fileURLWithPath: CommandLine.arguments[1])))
for job in jobs {
    var paths: [String] = []
    var error: String?
    do {
        let request = VNGenerateForegroundInstanceMaskRequest()
        request.usesCPUOnly = true
        let handler = VNImageRequestHandler(url: URL(fileURLWithPath: job.path), options: [:])
        try handler.perform([request])
        if let observation = request.results?.first {
            let folder = URL(fileURLWithPath: job.output, isDirectory: true)
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            for i in observation.allInstances {
                let buffer = try observation.generateScaledMaskForImage(forInstances: IndexSet(integer: i), from: handler)
                let mask = CIImage(cvPixelBuffer: buffer)
                let dest = folder.appendingPathComponent("instance-\(i).png")
                try context.writePNGRepresentation(of: mask, to: dest, format: .L8, colorSpace: CGColorSpaceCreateDeviceGray())
                paths.append(dest.path)
            }
        }
    } catch let err { error = err.localizedDescription }
    let result = Result(id: job.id, masks: paths, error: error)
    print(String(data: try JSONEncoder().encode(result), encoding: .utf8)!)
    fflush(stdout)
}

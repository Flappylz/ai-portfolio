// Render the share card from the same four original covers as the home page.
// Run via npm run generate:share on macOS. The published JPEG is checked in.
import AppKit

let ids = Array(CommandLine.arguments.dropFirst())
precondition(ids.count == 4 && Set(ids).count == ids.count)
let width = 1200, height = 630
let bitmap = NSBitmapImageRep(bitmapDataPlanes: nil, pixelsWide: width, pixelsHigh: height,
    bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false, colorSpaceName: .deviceRGB,
    bytesPerRow: 0, bitsPerPixel: 0)!
let ctx = NSGraphicsContext(bitmapImageRep: bitmap)!
NSGraphicsContext.current = ctx
ctx.imageInterpolation = .high
ctx.shouldAntialias = true
NSColor.white.setFill()
NSRect(x: 0, y: 0, width: width, height: height).fill()

func label(_ value: String, x: CGFloat, y: CGFloat, size: CGFloat, color: NSColor, bold: Bool = false) {
    let font = NSFont(name: bold ? "PingFangSC-Semibold" : "PingFangSC-Medium", size: size)!
    let attributes: [NSAttributedString.Key: Any] = [.font: font, .foregroundColor: color]
    (value as NSString).draw(at: NSPoint(x: x, y: y), withAttributes: attributes)
}
let ink = NSColor(srgbRed: 0.065, green: 0.085, blue: 0.12, alpha: 1)
let muted = NSColor(srgbRed: 0.26, green: 0.3, blue: 0.36, alpha: 1)
let brand = NSColor(srgbRed: 0.12, green: 0.29, blue: 0.92, alpha: 1)
NSImage(contentsOfFile: "public/favicon.svg")!.draw(in: NSRect(x: 59, y: 516, width: 56, height: 56))
label("冯良泽", x: 128, y: 522, size: 32, color: ink, bold: true)
label("AI 产品经理", x: 268, y: 524, size: 27, color: muted)
muted.setFill()
NSRect(x: 246, y: 530, width: 1, height: 28).fill()
label("AI 应用", x: 55, y: 302, size: 116, color: ink, bold: true)
label("作品集", x: 52, y: 172, size: 116, color: ink, bold: true)
brand.setFill()
NSBezierPath(ovalIn: NSRect(x: 419, y: 204, width: 24, height: 24)).fill()
label("\(ids.count) 个应用，\(ids.count) 份验证记录", x: 61, y: 64, size: 30, color: muted, bold: true)

func tile(_ id: String, at box: NSRect, radius: CGFloat, focus: CGFloat = 0.5) {
    let image = NSImage(contentsOfFile: "public/assets/gallery/\(id).webp")!
    let scale = max(box.width / image.size.width, box.height / image.size.height)
    let w = image.size.width * scale, h = image.size.height * scale
    ctx.saveGraphicsState()
    NSBezierPath(roundedRect: box, xRadius: radius, yRadius: radius).addClip()
    image.draw(in: NSRect(x: box.minX - (w - box.width) * focus, y: box.midY - h / 2, width: w, height: h))
    ctx.restoreGraphicsState()
}
tile(ids[0], at: NSRect(x: 526, y: 228, width: 630, height: 356), radius: 8)
for (index, id) in ids.dropFirst().enumerated() {
    tile(id, at: NSRect(x: 526 + 214 * index, y: 46, width: 202, height: 168),
         radius: 8, focus: 0.5)
}
ctx.flushGraphics()
let jpeg = bitmap.representation(using: .jpeg, properties: [.compressionFactor: 0.9])!
try jpeg.write(to: URL(fileURLWithPath: "public/assets/portfolio-share.jpg"), options: .atomic)

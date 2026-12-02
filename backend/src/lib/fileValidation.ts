export function sniffFileType(data: Buffer) {
  if (data.length < 12) return null;
  if (data[0] === 255 && data[1] === 216 && data[2] === 255) return "jpg";
  if (
    data.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
  )
    return "png";
  if (
    data.subarray(0, 4).toString() === "RIFF" &&
    data.subarray(8, 12).toString() === "WEBP"
  )
    return "webp";
  if (data.subarray(0, 4).toString() === "%PDF") return "pdf";
  return null;
}

export const FILE_MIME_TYPES: Record<string, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  pdf: "application/pdf",
};

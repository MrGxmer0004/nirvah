// Runs in the browser. Phone photos are often 5 to 12 MB, and our server takes at most 4.

const LONG_SIDE = 2000;
const MAX_BYTES = 4 * 1024 * 1024;
const QUALITIES = [0.9, 0.75, 0.5];

/** A smaller JPG of the photo, the right way up. Drawing it again also leaves out where and when it was taken. */
export async function shrinkPhoto(photo: File): Promise<File> {
  if (photo.type !== "image/jpeg" && photo.type !== "image/png") throw new Error("Use a JPG or PNG photo.");
  const url = URL.createObjectURL(photo);
  try {
    const image = new Image();
    image.src = url;
    await image.decode().catch(() => {
      throw new Error("This photo could not be opened. Try another one.");
    });
    const scale = Math.min(1, LONG_SIDE / Math.max(image.naturalWidth, image.naturalHeight));
    const canvas = document.createElement("canvas");
    canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
    const paper = canvas.getContext("2d")!;
    paper.fillStyle = "white"; // a see-through PNG would turn black
    paper.fillRect(0, 0, canvas.width, canvas.height);
    paper.drawImage(image, 0, 0, canvas.width, canvas.height);
    for (const quality of QUALITIES) {
      const small = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", quality));
      if (small && small.size < MAX_BYTES) return new File([small], "photo.jpg", { type: "image/jpeg" });
    }
    throw new Error("That photo is too big. Try another one.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
